import { execFile } from "node:child_process";
import { promisify } from "node:util";

const executer = promisify(execFile);

/** Exécute une commande git dans un dossier et renvoie sa sortie standard. */
export async function git(dossier: string, ...args: string[]): Promise<string> {
  const { stdout } = await executer("git", args, { cwd: dossier });
  return stdout.trim();
}

export async function initialiserDepot(dossier: string): Promise<void> {
  await git(dossier, "init", "-q");
}

/** Vrai si le dossier est dans un dépôt git (lui-même ou un parent). */
export async function estDansDepotGit(dossier: string): Promise<boolean> {
  try {
    return (await git(dossier, "rev-parse", "--is-inside-work-tree")) === "true";
  } catch {
    return false;
  }
}

/**
 * Identité à utiliser pour commiter : celle configurée dans git, sinon une identité
 * générique pour que la plateforme fonctionne même sans configuration git.
 */
async function optionsIdentite(dossier: string): Promise<string[]> {
  try {
    await git(dossier, "config", "user.email");
    await git(dossier, "config", "user.name");
    return [];
  } catch {
    return ["-c", "user.name=monEquipe", "-c", "user.email=monequipe@localhost"];
  }
}

/**
 * Ajoute tous les changements du dossier et les commite.
 * Renvoie `false` s'il n'y avait rien à commiter.
 */
export async function commiterTout(dossier: string, message: string): Promise<boolean> {
  await git(dossier, "add", "-A");
  if (!(await git(dossier, "status", "--porcelain"))) return false;
  await git(dossier, ...(await optionsIdentite(dossier)), "commit", "-q", "-m", message);
  return true;
}

export async function poserTag(dossier: string, tag: string, message: string): Promise<void> {
  await git(dossier, ...(await optionsIdentite(dossier)), "tag", "-a", tag, "-m", message);
}

export async function cloner(
  url: string,
  destination: string,
  dossierParent: string,
): Promise<void> {
  await git(dossierParent, "clone", "-q", "--", url, destination);
}

export interface Commit {
  hash: string;
  date: string;
  message: string;
}

export async function historique(dossier: string, limite = 50): Promise<Commit[]> {
  const sortie = await git(dossier, "log", `-n${limite}`, "--format=%H%x1f%aI%x1f%s");
  return sortie
    .split("\n")
    .filter(Boolean)
    .map((ligne) => {
      const [hash = "", date = "", message = ""] = ligne.split("\x1f");
      return { hash, date, message };
    });
}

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

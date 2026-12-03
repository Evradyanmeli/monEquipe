import { randomBytes } from "node:crypto";
import { appendFile, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, normalize } from "node:path";

/**
 * Écrit un fichier de façon atomique : on écrit un fichier temporaire à côté, puis on le
 * renomme. Un plantage pendant l'écriture ne laisse jamais un fichier à moitié écrit.
 */
export async function ecrireAtomique(chemin: string, contenu: string): Promise<void> {
  await mkdir(dirname(chemin), { recursive: true });
  const temporaire = `${chemin}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(temporaire, contenu, "utf8");
  await rename(temporaire, chemin);
}

export async function ecrireJson(chemin: string, valeur: unknown): Promise<void> {
  await ecrireAtomique(chemin, `${JSON.stringify(valeur, null, 2)}\n`);
}

/** Lit un fichier JSON ; renvoie `undefined` s'il n'existe pas. */
export async function lireJsonSiExiste(chemin: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(chemin, "utf8"));
  } catch (e) {
    if (estAbsent(e)) return undefined;
    throw e;
  }
}

/** Ajoute une ligne JSON à la fin d'un fichier JSONL. */
export async function ajouterLigneJsonl(chemin: string, valeur: unknown): Promise<void> {
  await mkdir(dirname(chemin), { recursive: true });
  await appendFile(chemin, `${JSON.stringify(valeur)}\n`, "utf8");
}

/** Écrit le fichier seulement s'il n'existe pas déjà. Renvoie `true` s'il a été créé. */
export async function creerSiAbsent(chemin: string, contenu: string): Promise<boolean> {
  await mkdir(dirname(chemin), { recursive: true });
  try {
    await writeFile(chemin, contenu, { encoding: "utf8", flag: "wx" });
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw e;
  }
}

export async function existe(chemin: string): Promise<boolean> {
  try {
    await stat(chemin);
    return true;
  } catch (e) {
    if (estAbsent(e)) return false;
    throw e;
  }
}

export async function estDossier(chemin: string): Promise<boolean> {
  try {
    return (await stat(chemin)).isDirectory();
  } catch (e) {
    if (estAbsent(e)) return false;
    throw e;
  }
}

/** Remplace un `~` initial par le dossier personnel et normalise le chemin. */
export function developperChemin(chemin: string): string {
  const developpe =
    chemin === "~" || chemin.startsWith("~/") ? join(homedir(), chemin.slice(1)) : chemin;
  return normalize(developpe);
}

/** Chemin absolu obligatoire (après développement de `~`). */
export function cheminAbsolu(chemin: string): string | undefined {
  const developpe = developperChemin(chemin.trim());
  return isAbsolute(developpe) ? developpe : undefined;
}

function estAbsent(e: unknown): boolean {
  const code = (e as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "ENOTDIR";
}

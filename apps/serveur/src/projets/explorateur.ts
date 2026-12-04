/**
 * Explorateur de fichiers côté serveur (S1-12, conception §14).
 *
 * Sécurité : tout chemin reçu est relatif au projet, et **ne peut pas en sortir**,
 * ni par `../`, ni par un chemin absolu, ni par un lien symbolique qui pointe ailleurs
 * (vérifié sur le chemin réel, après résolution des liens).
 */
import type { Dirent, Stats } from "node:fs";
import { lstat, open, readdir, realpath, stat } from "node:fs/promises";
import { basename, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { ApercuFichier, ContenuDossier, EntreeArbre, NatureFichier } from "@monequipe/commun";
import { ErreurMetier } from "../erreurs";
import { DOSSIER_MONEQUIPE } from "./structure";

/** Masqués de l'arborescence : volumineux ou sans intérêt pour moi. */
export const NOMS_MASQUES = new Set([
  ".git",
  "node_modules",
  ".DS_Store",
  "Thumbs.db",
  "__pycache__",
  ".venv",
  ".pytest_cache",
  ".mypy_cache",
  ".next",
  ".nuxt",
  ".turbo",
  ".cache",
]);
/** Chemins masqués (relatifs au projet) : les données propres à la machine. */
const CHEMINS_MASQUES = new Set([`${DOSSIER_MONEQUIPE}/local`]);

export const ENTREES_MAX = 2_000;
/** Au-delà, l'aperçu d'un fichier texte est coupé. */
export const TEXTE_MAX = 1024 * 1024;
/** Taille maximale servie brute (images, HTML…). */
export const BRUT_MAX = 50 * 1024 * 1024;

const IMAGES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".bmp": "image/bmp",
};

/** Extension → [langage pour la coloration, type MIME]. */
const TEXTES: Record<string, [string, string]> = {
  ".ts": ["typescript", "text/plain"],
  ".tsx": ["tsx", "text/plain"],
  ".mts": ["typescript", "text/plain"],
  ".cts": ["typescript", "text/plain"],
  ".js": ["javascript", "text/javascript"],
  ".mjs": ["javascript", "text/javascript"],
  ".cjs": ["javascript", "text/javascript"],
  ".jsx": ["jsx", "text/javascript"],
  ".json": ["json", "application/json"],
  ".jsonl": ["json", "text/plain"],
  ".md": ["markdown", "text/markdown"],
  ".html": ["html", "text/html"],
  ".htm": ["html", "text/html"],
  ".css": ["css", "text/css"],
  ".scss": ["scss", "text/plain"],
  ".vue": ["vue", "text/plain"],
  ".svelte": ["svelte", "text/plain"],
  ".py": ["python", "text/plain"],
  ".rs": ["rust", "text/plain"],
  ".go": ["go", "text/plain"],
  ".java": ["java", "text/plain"],
  ".kt": ["kotlin", "text/plain"],
  ".rb": ["ruby", "text/plain"],
  ".php": ["php", "text/plain"],
  ".c": ["c", "text/plain"],
  ".h": ["c", "text/plain"],
  ".cpp": ["cpp", "text/plain"],
  ".cs": ["csharp", "text/plain"],
  ".swift": ["swift", "text/plain"],
  ".sh": ["shell", "text/plain"],
  ".bash": ["shell", "text/plain"],
  ".zsh": ["shell", "text/plain"],
  ".yml": ["yaml", "text/plain"],
  ".yaml": ["yaml", "text/plain"],
  ".toml": ["toml", "text/plain"],
  ".ini": ["ini", "text/plain"],
  ".sql": ["sql", "text/plain"],
  ".xml": ["xml", "application/xml"],
  ".csv": ["csv", "text/csv"],
  ".txt": ["texte", "text/plain"],
};
const NOMS_TEXTES: Record<string, string> = {
  Dockerfile: "dockerfile",
  Makefile: "makefile",
  ".gitignore": "texte",
  ".env": "shell",
};

/** Type MIME à servir pour un fichier brut. */
export function typeMime(chemin: string): string {
  const ext = extname(chemin).toLowerCase();
  return (
    IMAGES[ext] ??
    TEXTES[ext]?.[1] ??
    (ext === ".pdf" ? "application/pdf" : "application/octet-stream")
  );
}

const versSlash = (chemin: string) => chemin.split(sep).join("/");
const sortDe = (rel: string) => rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel);

/** Erreurs du système de fichiers traduites en messages clairs. */
function erreurFs(e: unknown, chemin: string): never {
  const code = (e as NodeJS.ErrnoException).code;
  if (code === "ENOENT" || code === "ENOTDIR") {
    throw new ErreurMetier("chemin_introuvable", `Introuvable : ${chemin || "/"}.`, 404);
  }
  if (code === "EACCES" || code === "EPERM") {
    throw new ErreurMetier("acces_refuse", `Accès refusé par le système : ${chemin}.`, 403);
  }
  throw e;
}

/**
 * Résout un chemin relatif au projet et vérifie qu'il y reste, liens compris.
 * Renvoie le chemin réel (liens résolus) et le chemin relatif normalisé.
 */
export async function resoudreDansProjet(
  racine: string,
  cheminBrut = "",
): Promise<{ reel: string; relatif: string }> {
  const demande = cheminBrut.replace(/\\/g, "/");
  if (demande.includes("\0")) {
    throw new ErreurMetier("chemin_invalide", "Chemin invalide.", 422);
  }
  const horsProjet = () =>
    new ErreurMetier("chemin_hors_projet", `Ce chemin sort du projet : ${cheminBrut}.`, 403);
  if (isAbsolute(demande)) throw horsProjet();

  const absolu = resolve(racine, demande);
  const relatif = relative(racine, absolu);
  if (sortDe(relatif)) throw horsProjet();

  let reel: string;
  try {
    reel = await realpath(absolu);
  } catch (e) {
    erreurFs(e, versSlash(relatif));
  }
  if (sortDe(relative(await realpath(racine), reel))) throw horsProjet();
  return { reel, relatif: versSlash(relatif) };
}

async function decrireEntree(
  racineReelle: string,
  dossier: string,
  relatifDossier: string,
  e: Dirent,
): Promise<EntreeArbre | undefined> {
  const absolu = join(dossier, e.name);
  const chemin = relatifDossier ? `${relatifDossier}/${e.name}` : e.name;
  try {
    const infosLien = await lstat(absolu);
    if (!infosLien.isSymbolicLink()) {
      return {
        nom: e.name,
        chemin,
        type: infosLien.isDirectory() ? "dossier" : "fichier",
        ...(infosLien.isDirectory() ? {} : { taille: infosLien.size }),
        modifieLe: infosLien.mtime.toISOString(),
      };
    }
    // Lien symbolique : on décrit sa cible, et on signale s'il sort du projet.
    let cible: Stats | undefined;
    let horsProjet = false;
    try {
      cible = await stat(absolu);
      horsProjet = sortDe(relative(racineReelle, await realpath(absolu)));
    } catch {
      // Lien cassé : affiché comme un fichier vide.
    }
    const estDossier = cible?.isDirectory() ?? false;
    return {
      nom: e.name,
      chemin,
      type: estDossier ? "dossier" : "fichier",
      ...(estDossier ? {} : { taille: cible?.size ?? 0 }),
      modifieLe: (cible ?? infosLien).mtime.toISOString(),
      lien: true,
      ...(horsProjet ? { horsProjet: true } : {}),
    };
  } catch {
    return undefined; // supprimé entre-temps
  }
}

/** Contenu d'un dossier du projet (un niveau : l'arbre se déplie à la demande). */
export async function listerDossier(racine: string, cheminBrut = ""): Promise<ContenuDossier> {
  const { reel, relatif } = await resoudreDansProjet(racine, cheminBrut);
  let dirents: Dirent[];
  try {
    dirents = await readdir(reel, { withFileTypes: true });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOTDIR") {
      throw new ErreurMetier("pas_un_dossier", `Ce n'est pas un dossier : ${relatif}.`, 422);
    }
    erreurFs(e, relatif);
  }

  const visibles = dirents.filter((d) => {
    const chemin = relatif ? `${relatif}/${d.name}` : d.name;
    return !NOMS_MASQUES.has(d.name) && !CHEMINS_MASQUES.has(chemin);
  });
  const racineReelle = await realpath(racine);
  const entrees = (
    await Promise.all(
      visibles.slice(0, ENTREES_MAX).map((d) => decrireEntree(racineReelle, reel, relatif, d)),
    )
  )
    .filter((e): e is EntreeArbre => e !== undefined)
    .sort(
      (a, b) =>
        Number(b.type === "dossier") - Number(a.type === "dossier") ||
        a.nom.localeCompare(b.nom, "fr", { numeric: true, sensitivity: "base" }),
    );

  return {
    chemin: relatif,
    entrees,
    masquees: dirents.length - visibles.length,
    tronque: visibles.length > ENTREES_MAX,
  };
}

/** Un fichier est binaire s'il contient un octet nul ou trop de caractères invalides. */
function estBinaire(octets: Buffer): boolean {
  const debut = octets.subarray(0, 8000);
  if (debut.includes(0)) return true;
  const texte = debut.toString("utf8");
  const invalides = texte.split("�").length - 1;
  return texte.length > 0 && invalides / texte.length > 0.05;
}

/** Fichier ouvrable (dans le projet, et bien un fichier). */
export async function fichierDuProjet(racine: string, cheminBrut: string) {
  if (!cheminBrut) throw new ErreurMetier("chemin_manquant", "Indique un chemin de fichier.", 422);
  const { reel, relatif } = await resoudreDansProjet(racine, cheminBrut);
  const infos = await stat(reel).catch((e) => erreurFs(e, relatif));
  if (!infos.isFile()) {
    throw new ErreurMetier("pas_un_fichier", `Ce n'est pas un fichier : ${relatif}.`, 422);
  }
  return { reel, relatif, infos };
}

/** Aperçu d'un fichier : contenu pour du texte, simple description sinon. */
export async function lireFichier(racine: string, cheminBrut: string): Promise<ApercuFichier> {
  const { reel, relatif, infos } = await fichierDuProjet(racine, cheminBrut);
  const nom = basename(relatif);
  const ext = extname(nom).toLowerCase();
  const base = {
    chemin: relatif,
    nom,
    taille: infos.size,
    modifieLe: infos.mtime.toISOString(),
    mime: typeMime(nom),
  };
  if (IMAGES[ext]) return { ...base, nature: "image", tronque: false };

  const lu = Math.min(infos.size, TEXTE_MAX);
  const octets = Buffer.alloc(lu);
  const f = await open(reel, "r").catch((e) => erreurFs(e, relatif));
  try {
    await f.read(octets, 0, lu, 0);
  } finally {
    await f.close();
  }
  if (estBinaire(octets)) return { ...base, nature: "binaire", tronque: false };

  const langage = TEXTES[ext]?.[0] ?? NOMS_TEXTES[nom];
  const nature: NatureFichier = "texte";
  return {
    ...base,
    mime: base.mime === "application/octet-stream" ? "text/plain" : base.mime,
    nature,
    ...(langage ? { langage } : {}),
    contenu: octets.toString("utf8"),
    tronque: infos.size > TEXTE_MAX,
  };
}

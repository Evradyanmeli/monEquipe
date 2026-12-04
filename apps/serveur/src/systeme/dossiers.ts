/**
 * Sélecteur de dossiers du PC (S1-12, conception §14.3). Le navigateur ne peut pas ouvrir
 * la boîte de dialogue du système : le serveur, qui n'écoute que sur 127.0.0.1, liste
 * les dossiers à la demande. Seuls les dossiers sont listés, jamais les fichiers.
 */
import type { Dirent } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { ContenuDossierSysteme, DossierSysteme } from "@monequipe/commun";
import { ErreurMetier } from "../erreurs";
import { cheminAbsolu, existe } from "../fs/fichiers";
import { cheminsProjet } from "../projets/structure";

export const DOSSIERS_MAX = 1_000;

async function estUnDossier(d: Dirent, chemin: string): Promise<boolean> {
  if (d.isDirectory()) return true;
  if (!d.isSymbolicLink()) return false;
  try {
    return (await stat(chemin)).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Sous-dossiers de `cheminBrut` (le dossier personnel par défaut).
 * Les dossiers cachés (`.config`…) ne sont listés que si `caches` est vrai.
 */
export async function listerDossiersSysteme(
  cheminBrut?: string,
  caches = false,
): Promise<ContenuDossierSysteme> {
  const chemin = cheminBrut?.trim() ? cheminAbsolu(cheminBrut) : homedir();
  if (!chemin) {
    throw new ErreurMetier("chemin_relatif", `Indique un chemin absolu : ${cheminBrut}.`, 422);
  }

  let dirents: Dirent[];
  try {
    dirents = await readdir(chemin, { withFileTypes: true });
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      throw new ErreurMetier("dossier_introuvable", `Le dossier n'existe pas : ${chemin}.`, 404);
    }
    if (code === "EACCES" || code === "EPERM") {
      throw new ErreurMetier("acces_refuse", `Accès refusé par le système : ${chemin}.`, 403);
    }
    throw e;
  }

  const candidats = dirents.filter((d) => caches || !d.name.startsWith("."));
  const dossiers = (
    await Promise.all(
      candidats.map(async (d): Promise<DossierSysteme | undefined> => {
        const complet = join(chemin, d.name);
        if (!(await estUnDossier(d, complet))) return undefined;
        return {
          nom: d.name,
          chemin: complet,
          // Un sous-dossier illisible (ex. /lost+found) reste listé, sans planter la liste.
          estProjet: await existe(cheminsProjet(complet).projet).catch(() => false),
        };
      }),
    )
  )
    .filter((d): d is DossierSysteme => d !== undefined)
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr", { numeric: true, sensitivity: "base" }));

  const parent = dirname(chemin);
  return {
    chemin,
    parent: parent === chemin ? null : parent,
    dossiers: dossiers.slice(0, DOSSIERS_MAX),
    tronque: dossiers.length > DOSSIERS_MAX,
  };
}

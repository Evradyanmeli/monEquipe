/** Projets : un projet est un dossier du PC (voir conception §3.2). */

export type EtatProjet = "actif" | "cloture";

/** Contenu de `<projet>/.monequipe/projet.json`. */
export interface FichierProjet {
  version: 1;
  id: string;
  nom: string;
  etat: EtatProjet;
  creeLe: string;
  /** Identifiants des agents affectés au projet. */
  agents: string[];
}

/** Projet tel que l'interface le voit. */
export interface Projet {
  id: string;
  nom: string;
  /** Chemin absolu sur cette machine. */
  chemin: string;
  /** `introuvable` : le dossier n'existe plus à cet emplacement. */
  etat: EtatProjet | "introuvable";
  creeLe: string;
  agents: string[];
  estDepotGit: boolean;
}

/** Corps de `POST /api/projets`. */
export type DemandeAjoutProjet =
  | { mode: "nouveau"; parent: string; nom: string; initGit: boolean }
  | { mode: "existant"; chemin: string; initGit: boolean };

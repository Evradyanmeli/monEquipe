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

// ── Explorateur (S1-12) ──────────────────────────────────────────────────────

/** Une entrée de l'arborescence d'un projet. Les chemins sont relatifs au projet, avec `/`. */
export interface EntreeArbre {
  nom: string;
  chemin: string;
  type: "dossier" | "fichier";
  /** Taille en octets (fichiers). */
  taille?: number;
  modifieLe: string;
  /** Lien symbolique. */
  lien?: boolean;
  /** Lien qui pointe hors du projet : affiché, mais pas ouvert. */
  horsProjet?: boolean;
}

/** Contenu d'un dossier du projet (`GET /api/projets/:id/arbre?chemin=`). */
export interface ContenuDossier {
  /** `""` pour la racine du projet. */
  chemin: string;
  entrees: EntreeArbre[];
  /** Entrées masquées (`.git`, `node_modules`…). */
  masquees: number;
  /** Vrai si le dossier contient plus d'entrées que la limite affichée. */
  tronque: boolean;
}

/** Façon d'afficher un fichier. */
export type NatureFichier = "texte" | "image" | "binaire";

/** Aperçu d'un fichier (`GET /api/projets/:id/fichier?chemin=`). */
export interface ApercuFichier {
  chemin: string;
  nom: string;
  taille: number;
  modifieLe: string;
  nature: NatureFichier;
  mime: string;
  /** Langage pour la coloration (`typescript`, `markdown`, `html`…). */
  langage?: string;
  /** Contenu (fichiers texte uniquement). */
  contenu?: string;
  /** Vrai si le contenu a été coupé (fichier trop gros). */
  tronque: boolean;
}

/** Un dossier du PC, pour le sélecteur (`GET /api/systeme/dossiers?chemin=`). */
export interface DossierSysteme {
  nom: string;
  chemin: string;
  /** Contient déjà un `.monequipe/` : un projet mené avec l'équipe. */
  estProjet: boolean;
}

export interface ContenuDossierSysteme {
  chemin: string;
  /** `null` à la racine du disque. */
  parent: string | null;
  dossiers: DossierSysteme[];
  tronque: boolean;
}

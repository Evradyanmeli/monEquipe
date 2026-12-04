/**
 * Classes (métiers) et agents. Les noms de champs reprennent ceux des fichiers
 * `classe.json` et `agents/<id>.json` (voir conception §4).
 */

/** Gamme de modèle, traduite en modèle réel dans `equipe.json`. */
export type Gamme = "puissant" | "moyen" | "leger";

export const GAMMES: readonly Gamme[] = ["puissant", "moyen", "leger"];

/**
 * Modèle d'un agent : une gamme, ou un identifiant précis « fournisseur/modèle »
 * (ex. `openai/gpt-5.6-luna`).
 */
export type ChoixModele = Gamme | `${string}/${string}`;

/** Modèle réel, tel qu'attendu par l'outil d'IA. */
export interface RefModele {
  fournisseur: string;
  modele: string;
}

/** Outils neutres, traduits par l'adaptateur vers ceux de l'outil d'IA. */
export type Outil = "lire" | "lister" | "chercher" | "ecrire" | "modifier" | "shell" | "web";

export const OUTILS: readonly Outil[] = [
  "lire",
  "lister",
  "chercher",
  "ecrire",
  "modifier",
  "shell",
  "web",
];

export type DecisionPermission = "autoriser" | "demander" | "refuser";

export interface Permissions {
  /** Accès à des fichiers hors du dossier du projet. */
  hors_projet: DecisionPermission;
}

export interface Limites {
  etapes_max_par_tache: number;
  ajustements_max: number;
  budget_tokens_par_tache: number;
}

export type Phase =
  | "pilotage"
  | "cadrage"
  | "conception"
  | "realisation"
  | "qualite"
  | "securite"
  | "livraison"
  | "exploitation"
  | "documentation";

/** Contenu de `classes/<id>/classe.json`. */
export interface ConfigClasse {
  id: string;
  nom: string;
  phase: Phase;
  description: string;
  modele: ChoixModele;
  temperature: number;
  outils: Outil[];
  /** Si présent, l'agent n'écrit que dans ces chemins (relatifs au projet). */
  ecriture_limitee_a?: string[];
  permissions: Permissions;
  limites: Limites;
  livrables_types: string[];
  couleur: string;
}

/** Une classe avec ses textes. */
export interface Classe extends ConfigClasse {
  /** Contenu de `ame.md`. */
  ame: string;
  /** Contenu de `lecons.md` (vide s'il n'y en a pas). */
  lecons: string;
}

/** Réglages qu'un agent peut redéfinir par rapport à sa classe. */
export interface Surcharges {
  modele?: ChoixModele;
  temperature?: number;
  outils?: Outil[];
  permissions?: Partial<Permissions>;
  limites?: Partial<Limites>;
}

/** Contenu de `equipe.json` à la racine du dépôt d'expérience. */
export interface ConfigEquipe {
  version: 1;
  /** Modèle réel de chaque gamme (« fournisseur/modèle ») ; `null` tant qu'il n'est pas choisi. */
  gammes: Record<Gamme, string | null>;
  /** Commandes shell qui demandent toujours une confirmation. */
  commandes_a_confirmer: string[];
}

/** Contenu de `agents/<id>.json`. */
export interface ConfigAgent {
  id: string;
  nom: string;
  classe: string;
  specialisation?: string;
  surcharges?: Surcharges;
  actif: boolean;
}

/** Un agent avec tout ce qu'il hérite de sa classe, prêt à être exécuté. */
export interface AgentResolu {
  id: string;
  nom: string;
  classe: Classe;
  specialisation?: string;
  /** Leçons propres à cet agent. */
  lecons: string;
  actif: boolean;
  /** Choix exprimé (gamme ou modèle précis), après héritage. */
  choixModele: ChoixModele;
  /** Modèle réel ; `null` si la gamme n'est pas encore associée à un modèle. */
  modele: RefModele | null;
  temperature: number;
  outils: Outil[];
  ecriture_limitee_a?: string[];
  permissions: Permissions;
  limites: Limites;
  /** Réglages redéfinis par l'agent (pour l'affichage hérité / surchargé). */
  surcharges: (keyof Surcharges)[];
}

/** État du dépôt d'expérience (`GET /api/equipe`). */
export interface EtatEquipe {
  configuree: boolean;
  chemin: string | null;
  /** Si le dépôt existe mais ne peut pas être chargé. */
  probleme?: string;
  classes: number;
  agents: number;
  gammes: ConfigEquipe["gammes"] | null;
}

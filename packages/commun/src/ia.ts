/**
 * Échanges avec l'outil d'IA (conception §5 et §12) : contexte composé d'un agent
 * et événements normalisés, indépendants de l'outil utilisé (opencode aujourd'hui).
 */
import type { ConsommationTokens } from "./chats";
import type { RefModele } from "./equipe";

/** Une session de chat avec moi, ou une session dédiée à une tâche. */
export type ModeSession = "chat" | "tache";

/** Parties du contexte, dans l'ordre où l'agent les reçoit (conception §5). */
export type IdPartieContexte =
  | "ame"
  | "lecons_classe"
  | "agent"
  | "protocole"
  | "vision"
  | "memoire"
  | "session";

export interface PartieContexte {
  id: IdPartieContexte;
  titre: string;
  texte: string;
  caracteres: number;
  /** Estimation (≈ 3,5 caractères par token pour du français). */
  tokensEstimes: number;
}

/** Prompt système d'un agent, assemblé par l'orchestrateur. */
export interface ContexteCompose {
  texte: string;
  /** Parties présentes ; une partie sans contenu utile est omise. */
  parties: PartieContexte[];
  tokensEstimes: number;
}

/** Session ouverte dans l'outil d'IA. Une session travaille dans un dossier de projet. */
export interface RefSession {
  id: string;
  dossier: string;
}

export type EtatOutil = "en_cours" | "termine" | "erreur";

/** Événements de l'outil d'IA, traduits dans notre vocabulaire. */
export type EvenementIA =
  /** Morceau de réponse de l'agent, diffusé en direct. */
  | { type: "texte"; session: string; messageId: string; partieId: string; delta: string }
  /** L'agent utilise un outil (lire, modifier un fichier, lancer une commande…). */
  | {
      type: "outil";
      session: string;
      messageId: string;
      appelId: string;
      outil: string;
      etat: EtatOutil;
      /** Résumé court fourni par l'outil d'IA (ex. le chemin lu). */
      titre?: string;
      /** Fichiers créés ou modifiés par cet appel. */
      fichiers?: string[];
      erreur?: string;
    }
  /**
   * État de la session. `reessai` : le fournisseur refuse (quota, surcharge) et l'outil
   * d'IA réessaie de lui-même.
   */
  | {
      type: "statut";
      session: string;
      etat: "occupe" | "inactif" | "reessai";
      tentative?: number;
      motif?: string;
    }
  /** Un message de l'agent est terminé. Un tour avec outils en compte plusieurs. */
  | {
      type: "message_termine";
      session: string;
      messageId: string;
      modele: RefModele;
      tokens: ConsommationTokens;
      cout: number;
      erreur?: { nom: string; message: string };
    }
  /** L'agent demande une autorisation (commande à confirmer, accès hors du projet…). */
  | {
      type: "permission";
      session: string;
      demandeId: string;
      permission: string;
      motifs: string[];
    }
  | { type: "erreur"; session?: string; nom: string; message: string }
  /** L'agent a fini son tour et attend. */
  | { type: "fin"; session: string };

export type EtatFournisseurIA =
  | { etat: "arrete" }
  | { etat: "demarrage" }
  | { etat: "pret"; url: string }
  | { etat: "erreur"; message: string };

// ── Fournisseurs et modèles (S1-09) ──────────────────────────────────────────

/** Comment un fournisseur est connecté. */
export type ModeConnexion = "cle" | "environnement" | "configuration";

/** Un fournisseur de modèles, tel que la vue « Fournisseurs » le liste. */
export interface ResumeFournisseur {
  id: string;
  nom: string;
  connecte: boolean;
  connexion?: ModeConnexion;
  /** Variables d'environnement qui suffisent aussi à le connecter (ex. `OPENAI_API_KEY`). */
  variablesEnv: string[];
  /** Faux si le fournisseur ne se connecte que par un compte (OAuth), pas par une clé. */
  accepteCle: boolean;
  /** Nombre de modèles utilisables par un agent (outils + texte). */
  modeles: number;
}

/** Prix en dollars par million de tokens. */
export interface PrixModele {
  entree: number;
  sortie: number;
  cacheLu: number;
  cacheEcrit: number;
}

/** Un modèle utilisable par un agent : il sait appeler des outils et produire du texte. */
export interface ModeleIA {
  id: string;
  fournisseur: string;
  nom: string;
  famille?: string;
  raisonnement: boolean;
  images: boolean;
  /** Faux pour les modèles qui imposent leur température (ex. certains modèles de raisonnement). */
  temperature: boolean;
  prix: PrixModele;
  /** Taille maximale du contexte, en tokens. */
  contexte: number;
  sortieMax: number;
  statut: "alpha" | "beta" | "deprecie" | "actif";
  sortiLe: string;
}

/** Résultat de « Tester ce modèle » (`POST /api/modeles/tester`). */
export interface ResultatTestModele {
  ok: boolean;
  modele: string;
  /** Réponse du modèle (normalement « OK »). */
  reponse?: string;
  erreur?: string;
  dureeMs: number;
  tokens?: ConsommationTokens;
  cout?: number;
}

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

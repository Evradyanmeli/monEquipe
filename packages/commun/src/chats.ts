/** Messages des chats, enregistrés dans `.monequipe/chats/<agent>.jsonl`. */

export interface ConsommationTokens {
  entree: number;
  sortie: number;
  raisonnement: number;
  cacheLu: number;
  cacheEcrit: number;
}

/** Un outil utilisé pendant une réponse, résumé pour un affichage compact. */
export interface OutilUtilise {
  outil: string;
  titre?: string;
  /** `erreur` : l'outil a échoué ou a été refusé. */
  ok: boolean;
}

export interface MessageChat {
  id: string;
  ts: string;
  agent: string;
  role: "utilisateur" | "agent";
  texte: string;
  /**
   * Pour mes messages : la session de l'agent avait été perdue, ce message lui a été
   * envoyé précédé d'un résumé de notre conversation (S1-14).
   */
  reprise?: boolean;
  // Les champs suivants ne concernent que les réponses d'agent.
  /** `fournisseur/modèle` effectivement utilisé. */
  modele?: string;
  outils?: OutilUtilise[];
  /** Fichiers créés ou modifiés, relatifs au dossier du projet quand ils y sont. */
  fichiers?: string[];
  /** Total de la réponse (une réponse peut compter plusieurs appels au modèle). */
  tokens?: ConsommationTokens;
  cout?: number;
  /** Durée de la réponse, en millisecondes. */
  dureeMs?: number;
  interrompu?: boolean;
  erreur?: string;
}

/** État d'un chat, renvoyé par `GET /api/projets/:id/chats/:agent`. */
export interface EtatChat {
  agent: string;
  /** Vrai pendant qu'une réponse de l'agent est en cours. */
  enCours: boolean;
  messages: MessageChat[];
}

/** Corps de `POST /api/projets/:id/chats/:agent`. */
export interface DemandeMessageChat {
  message: string;
}

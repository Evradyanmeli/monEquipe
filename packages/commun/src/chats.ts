/** Messages des chats, enregistrés dans `.monequipe/chats/<agent>.jsonl`. */

export interface ConsommationTokens {
  entree: number;
  sortie: number;
  raisonnement: number;
  cacheLu: number;
  cacheEcrit: number;
}

export interface MessageChat {
  id: string;
  ts: string;
  agent: string;
  role: "utilisateur" | "agent";
  texte: string;
  /** Pour les réponses d'agent. */
  modele?: string;
  tokens?: ConsommationTokens;
  cout?: number;
  erreur?: string;
}

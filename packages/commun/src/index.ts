export * from "./chats";
export * from "./equipe";
export * from "./evenements";
export * from "./ia";
export * from "./projets";

import type { EtatFournisseurIA } from "./ia";

/** Port HTTP par défaut de l'orchestrateur. */
export const PORT_SERVEUR_DEFAUT = 4310;

/** Réponse de la route de santé du serveur. */
export interface EtatSante {
  ok: boolean;
  version: string;
  demarreLe: string;
  /** État de l'outil d'IA (opencode). */
  ia: EtatFournisseurIA;
}

/** Corps des réponses d'erreur de l'API. */
export interface ErreurApi {
  erreur: { code: string; message: string };
}

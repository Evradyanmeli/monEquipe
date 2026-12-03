export * from "./chats";
export * from "./equipe";
export * from "./evenements";
export * from "./projets";

/** Port HTTP par défaut de l'orchestrateur. */
export const PORT_SERVEUR_DEFAUT = 4310;

/** Réponse de la route de santé du serveur. */
export interface EtatSante {
  ok: boolean;
  version: string;
  demarreLe: string;
}

/** Corps des réponses d'erreur de l'API. */
export interface ErreurApi {
  erreur: { code: string; message: string };
}

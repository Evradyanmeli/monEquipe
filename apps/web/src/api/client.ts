/** Appels à l'API de l'orchestrateur. */
import type { ErreurApi } from "@monequipe/commun";

/** Erreur renvoyée par l'API, avec son code stable et un message lisible. */
export class ErreurClient extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly statut: number,
  ) {
    super(message);
    this.name = "ErreurClient";
  }
}

export async function api<T>(chemin: string, init?: RequestInit): Promise<T> {
  let reponse: Response;
  try {
    reponse = await fetch(chemin, {
      ...init,
      headers: { ...(init?.body ? { "content-type": "application/json" } : {}), ...init?.headers },
    });
  } catch {
    throw new ErreurClient("injoignable", "L'orchestrateur ne répond pas.", 0);
  }
  if (reponse.status === 204) return undefined as T;
  const corps = (await reponse.json().catch(() => null)) as unknown;
  if (!reponse.ok) {
    const erreur = (corps as ErreurApi | null)?.erreur;
    throw new ErreurClient(
      erreur?.code ?? "erreur_http",
      erreur?.message ?? `Erreur ${reponse.status}`,
      reponse.status,
    );
  }
  return corps as T;
}

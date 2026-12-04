/** Erreur prévue, avec un code stable et le statut HTTP à renvoyer. */
export class ErreurMetier extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly statut: 400 | 403 | 404 | 409 | 413 | 422 | 502 | 503 = 400,
  ) {
    super(message);
    this.name = "ErreurMetier";
  }
}

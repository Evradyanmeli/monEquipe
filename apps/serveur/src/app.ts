import type { EtatSante } from "@monequipe/commun";
import { Hono } from "hono";

/** Construit l'application HTTP (séparée du démarrage pour être testable). */
export function creerApp(): Hono {
  const demarreLe = new Date().toISOString();
  const app = new Hono();

  app.get("/api/sante", (c) => {
    const etat: EtatSante = { ok: true, version: "0.0.0", demarreLe };
    return c.json(etat);
  });

  return app;
}

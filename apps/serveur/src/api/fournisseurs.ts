import { Hono } from "hono";
import { z } from "zod";
import type { BusEvenements } from "../evenements/bus";
import type { FournisseurIA } from "../ia/fournisseur";
import { lireCorps } from "./validation";

const schemaConnexion = z.object({ cle: z.string().trim().min(1, "La clé d'API est vide.") });

/** `/api/fournisseurs` : fournisseurs de modèles, leurs modèles, connexion par clé d'API. */
export function routesFournisseurs(ia: FournisseurIA, bus: BusEvenements) {
  return new Hono()
    .get("/", async (c) => c.json(await ia.fournisseurs()))
    .get("/:id/modeles", async (c) => c.json(await ia.modeles(c.req.param("id"))))
    .post("/:id/connexion", async (c) => {
      const { cle } = await lireCorps(c, schemaConnexion);
      const fournisseur = await ia.connecter(c.req.param("id"), cle);
      bus.emettre({ type: "fournisseur.modifie", fournisseur });
      return c.json(fournisseur);
    })
    .delete("/:id/connexion", async (c) => {
      const fournisseur = await ia.deconnecter(c.req.param("id"));
      bus.emettre({ type: "fournisseur.modifie", fournisseur });
      return c.json(fournisseur);
    });
}

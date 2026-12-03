import { Hono } from "hono";
import { z } from "zod";
import type { ServiceProjets } from "../projets/serviceProjets";
import { lireCorps } from "./validation";

const schemaAjout = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("nouveau"),
    parent: z.string().min(1),
    nom: z.string().min(1),
    initGit: z.boolean().default(true),
  }),
  z.object({
    mode: z.literal("existant"),
    chemin: z.string().min(1),
    initGit: z.boolean().default(false),
  }),
]);

export function routesProjets(projets: ServiceProjets) {
  return new Hono()
    .get("/", async (c) => c.json(await projets.lister()))
    .get("/:id", async (c) => c.json(await projets.obtenir(c.req.param("id"))))
    .post("/", async (c) => {
      const demande = await lireCorps(c, schemaAjout);
      const projet =
        demande.mode === "nouveau"
          ? await projets.creer(demande.parent, demande.nom, demande.initGit)
          : await projets.ajouterExistant(demande.chemin, demande.initGit);
      return c.json(projet, 201);
    })
    .delete("/:id", async (c) => {
      await projets.retirer(c.req.param("id"));
      return c.body(null, 204);
    });
}

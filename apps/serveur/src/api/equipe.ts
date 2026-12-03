import { Hono } from "hono";
import { z } from "zod";
import { schemaConfigClasse, schemaModelePrecis, schemaSurcharges } from "../equipe/schemas";
import type { ServiceEquipe } from "../equipe/serviceEquipe";
import { lireCorps } from "./validation";

const schemaInitialisation = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("creer"), chemin: z.string().min(1).optional() }),
  z.object({
    mode: z.literal("cloner"),
    url: z.string().min(1),
    chemin: z.string().min(1).optional(),
  }),
]);

const schemaGammes = z
  .object({
    puissant: schemaModelePrecis.nullable(),
    moyen: schemaModelePrecis.nullable(),
    leger: schemaModelePrecis.nullable(),
  })
  .partial();

const schemaCreationAgent = z.object({
  classe: z.string().min(1),
  nom: z.string().trim().min(1),
  specialisation: z.string().optional(),
  surcharges: schemaSurcharges.optional(),
});

const schemaModificationAgent = z.object({
  nom: z.string().trim().min(1).optional(),
  specialisation: z.string().nullable().optional(),
  surcharges: schemaSurcharges.optional(),
  actif: z.boolean().optional(),
  lecons: z.string().optional(),
});

const schemaCreationClasse = z.object({
  id: z.string().min(1),
  nom: z.string().trim().min(1),
  baseeSur: z.string().optional(),
});

const schemaModificationClasse = z.object({
  config: schemaConfigClasse.omit({ id: true }).partial().optional(),
  ame: z.string().optional(),
  lecons: z.string().optional(),
});

/** `/api/equipe` : le dépôt d'équipe et les gammes de modèles. */
export function routesEquipe(equipe: ServiceEquipe) {
  return new Hono()
    .get("/", (c) => c.json(equipe.etat()))
    .post("/", async (c) => {
      const d = await lireCorps(c, schemaInitialisation);
      const etat =
        d.mode === "creer"
          ? await equipe.creerEquipe(d.chemin)
          : await equipe.clonerEquipe(d.url, d.chemin);
      return c.json(etat, 201);
    })
    .get("/historique", async (c) => c.json(await equipe.historique()))
    .get("/gammes", (c) => c.json(equipe.registre.equipe.gammes))
    .put("/gammes", async (c) => {
      const gammes = await lireCorps(c, schemaGammes);
      return c.json((await equipe.modifierGammes(gammes)).gammes);
    });
}

/** `/api/agents` */
export function routesAgents(equipe: ServiceEquipe) {
  return new Hono()
    .get("/", (c) => c.json(equipe.listerAgents()))
    .post("/", async (c) =>
      c.json(await equipe.creerAgent(await lireCorps(c, schemaCreationAgent)), 201),
    )
    .get("/:id", (c) => c.json(equipe.agent(c.req.param("id"))))
    .patch("/:id", async (c) =>
      c.json(
        await equipe.modifierAgent(c.req.param("id"), await lireCorps(c, schemaModificationAgent)),
      ),
    )
    .delete("/:id", async (c) => {
      await equipe.supprimerAgent(c.req.param("id"));
      return c.body(null, 204);
    });
}

/** `/api/classes` */
export function routesClasses(equipe: ServiceEquipe) {
  return new Hono()
    .get("/", (c) => c.json(equipe.listerClasses()))
    .post("/", async (c) =>
      c.json(await equipe.creerClasse(await lireCorps(c, schemaCreationClasse)), 201),
    )
    .get("/:id", (c) => c.json(equipe.classe(c.req.param("id"))))
    .put("/:id", async (c) =>
      c.json(
        await equipe.modifierClasse(
          c.req.param("id"),
          await lireCorps(c, schemaModificationClasse),
        ),
      ),
    )
    .delete("/:id", async (c) => {
      await equipe.supprimerClasse(c.req.param("id"));
      return c.body(null, 204);
    });
}

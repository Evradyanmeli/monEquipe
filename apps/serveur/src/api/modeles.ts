import { Hono } from "hono";
import { z } from "zod";
import { schemaModelePrecis } from "../equipe/schemas";
import type { ServiceEquipe } from "../equipe/serviceEquipe";
import { ErreurMetier } from "../erreurs";
import type { FournisseurIA } from "../ia/fournisseur";
import { testerModele } from "../ia/testModele";
import { lireCorps } from "./validation";

const schemaTest = z.object({ modele: schemaModelePrecis });

/** `/api/modeles/tester` : vérifier qu'un modèle répond, avant de le confier à un agent. */
export function routesModeles(ia: FournisseurIA, equipe: ServiceEquipe) {
  return new Hono().post("/tester", async (c) => {
    const { modele } = await lireCorps(c, schemaTest);
    // Le test passe par un agent de l'équipe (opencode n'exécute que des agents connus) ;
    // le modèle, le contexte et le message sont ceux du test.
    const support = equipe.listerAgents().find((a) => a.actif);
    if (!support) {
      throw new ErreurMetier(
        "equipe_vide",
        "Il faut au moins un agent actif pour tester un modèle.",
        409,
      );
    }
    const i = modele.indexOf("/");
    return c.json(
      await testerModele(ia, support, {
        fournisseur: modele.slice(0, i),
        modele: modele.slice(i + 1),
      }),
    );
  });
}

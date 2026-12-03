import type { Context } from "hono";
import { z } from "zod";
import { ErreurMetier } from "../erreurs";

/** Lit et valide le corps JSON d'une requête ; lève une erreur 422 lisible sinon. */
export async function lireCorps<S extends z.ZodType>(c: Context, schema: S): Promise<z.infer<S>> {
  let brut: unknown;
  try {
    brut = await c.req.json();
  } catch {
    throw new ErreurMetier(
      "json_invalide",
      "Le corps de la requête n'est pas du JSON valide.",
      422,
    );
  }
  const resultat = schema.safeParse(brut);
  if (!resultat.success) {
    throw new ErreurMetier("requete_invalide", z.prettifyError(resultat.error), 422);
  }
  return resultat.data;
}

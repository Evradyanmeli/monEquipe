import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { Hono } from "hono";
import { ErreurMetier } from "../erreurs";
import {
  BRUT_MAX,
  fichierDuProjet,
  lireFichier,
  listerDossier,
  typeMime,
} from "../projets/explorateur";
import type { ServiceProjets } from "../projets/serviceProjets";
import { listerDossiersSysteme } from "../systeme/dossiers";

/**
 * En-têtes des fichiers servis bruts. `sandbox` donne à la page une origine opaque :
 * une page HTML écrite par un agent s'affiche et exécute ses scripts, mais ne peut pas
 * appeler l'API de la plateforme avec mes droits.
 */
const ENTETES_BRUT = {
  "content-security-policy": "sandbox allow-scripts allow-forms allow-popups",
  "x-content-type-options": "nosniff",
  "cache-control": "no-store",
};

/** `/api/projets/:id/arbre|fichier|brut` : parcourir les fichiers d'un projet. */
export function routesExplorateur(projets: ServiceProjets) {
  return (
    new Hono()
      .get("/:id/arbre", async (c) => {
        const projet = await projets.ouvert(c.req.param("id"));
        return c.json(await listerDossier(projet.chemin, c.req.query("chemin") ?? ""));
      })
      .get("/:id/fichier", async (c) => {
        const projet = await projets.ouvert(c.req.param("id"));
        return c.json(await lireFichier(projet.chemin, c.req.query("chemin") ?? ""));
      })
      // Le chemin est dans l'URL (et non en paramètre) pour qu'une page HTML retrouve
      // ses feuilles de style, scripts et images par des liens relatifs.
      .get("/:id/brut/*", async (c) => {
        const projet = await projets.ouvert(c.req.param("id"));
        const marque = `/${encodeURIComponent(projet.id)}/brut/`;
        const suite = c.req.path.slice(c.req.path.indexOf(marque) + marque.length);
        let chemin: string;
        try {
          chemin = suite.split("/").map(decodeURIComponent).join("/");
        } catch {
          throw new ErreurMetier("chemin_invalide", "Chemin invalide.", 422);
        }
        const { reel, infos } = await fichierDuProjet(projet.chemin, chemin);
        if (infos.size > BRUT_MAX) {
          throw new ErreurMetier("fichier_trop_gros", "Fichier trop gros pour l'aperçu.", 413);
        }
        const flux = Readable.toWeb(createReadStream(reel)) as ReadableStream;
        return new Response(flux, {
          headers: {
            ...ENTETES_BRUT,
            "content-type": typeMime(reel).startsWith("text/")
              ? `${typeMime(reel)}; charset=utf-8`
              : typeMime(reel),
            "content-length": String(infos.size),
          },
        });
      })
  );
}

/** `/api/systeme/dossiers` : sélecteur de dossiers du PC. */
export function routesSysteme() {
  return new Hono().get("/dossiers", async (c) =>
    c.json(await listerDossiersSysteme(c.req.query("chemin"), c.req.query("caches") === "1")),
  );
}

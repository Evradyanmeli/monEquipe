import type { ErreurApi, EtatSante } from "@monequipe/commun";
import { Hono } from "hono";
import { routesEvenements } from "./api/evenements";
import { routesProjets } from "./api/projets";
import type { ConfigLocale } from "./config/configLocale";
import { ErreurMetier } from "./erreurs";
import { BusEvenements } from "./evenements/bus";
import { ServiceProjets } from "./projets/serviceProjets";

export interface Dependances {
  config: ConfigLocale;
  bus: BusEvenements;
  projets: ServiceProjets;
}

/** Assemble les services à partir de la configuration locale. */
export function creerDependances(config: ConfigLocale): Dependances {
  const bus = new BusEvenements();
  return { config, bus, projets: new ServiceProjets(config, bus) };
}

/** Construit l'application HTTP (séparée du démarrage pour être testable). */
export function creerApp(deps: Dependances): Hono {
  const demarreLe = new Date().toISOString();
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof ErreurMetier) {
      const corps: ErreurApi = { erreur: { code: err.code, message: err.message } };
      return c.json(corps, err.statut);
    }
    console.error(err);
    const corps: ErreurApi = { erreur: { code: "erreur_interne", message: err.message } };
    return c.json(corps, 500);
  });

  app.get("/api/sante", (c) => {
    const etat: EtatSante = { ok: true, version: "0.0.0", demarreLe };
    return c.json(etat);
  });
  app.route("/api/evenements", routesEvenements(deps.bus));
  app.route("/api/projets", routesProjets(deps.projets));

  return app;
}

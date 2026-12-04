import type { ErreurApi, EtatSante } from "@monequipe/commun";
import { Hono } from "hono";
import { z } from "zod";
import { routesChats } from "./api/chats";
import { routesAgents, routesClasses, routesEquipe } from "./api/equipe";
import { routesEvenements } from "./api/evenements";
import { routesExplorateur, routesSysteme } from "./api/explorateur";
import { routesFournisseurs } from "./api/fournisseurs";
import { routesModeles } from "./api/modeles";
import { routesProjets } from "./api/projets";
import { ServiceChats } from "./chats/serviceChats";
import type { ConfigLocale } from "./config/configLocale";
import { cheminCatalogueParDefaut } from "./equipe/depot";
import { ServiceEquipe } from "./equipe/serviceEquipe";
import { ErreurMetier } from "./erreurs";
import { BusEvenements } from "./evenements/bus";
import type { FournisseurIA } from "./ia/fournisseur";
import { FournisseurOpencode } from "./ia/opencode/adaptateur";
import { ServiceProjets } from "./projets/serviceProjets";

export interface Dependances {
  config: ConfigLocale;
  bus: BusEvenements;
  projets: ServiceProjets;
  equipe: ServiceEquipe;
  /** Outil d'IA ; créé arrêté, démarré par `piloterIA` au lancement du serveur. */
  ia: FournisseurIA;
  chats: ServiceChats;
}

/** Assemble les services à partir de la configuration locale. */
export async function creerDependances(
  config: ConfigLocale,
  catalogue = cheminCatalogueParDefaut(),
  ia: FournisseurIA = new FournisseurOpencode({
    ...(process.env.MONEQUIPE_PORT_OPENCODE
      ? { port: Number(process.env.MONEQUIPE_PORT_OPENCODE) }
      : {}),
  }),
): Promise<Dependances> {
  const bus = new BusEvenements();
  const equipe = new ServiceEquipe(config, bus, catalogue);
  await equipe.initialiser();
  const projets = new ServiceProjets(config, bus);
  const chats = new ServiceChats(projets, equipe, ia, bus);
  return { config, bus, projets, equipe, ia, chats };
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
    if (err instanceof z.ZodError) {
      const corps: ErreurApi = {
        erreur: { code: "donnees_invalides", message: z.prettifyError(err) },
      };
      return c.json(corps, 422);
    }
    console.error(err);
    const corps: ErreurApi = { erreur: { code: "erreur_interne", message: err.message } };
    return c.json(corps, 500);
  });

  app.get("/api/sante", (c) => {
    const etat: EtatSante = { ok: true, version: "0.0.0", demarreLe, ia: deps.ia.etat() };
    return c.json(etat);
  });
  app.route("/api/evenements", routesEvenements(deps.bus));
  app.route("/api/projets", routesProjets(deps.projets));
  app.route("/api/projets", routesChats(deps.chats));
  app.route("/api/projets", routesExplorateur(deps.projets));
  app.route("/api/systeme", routesSysteme());
  app.route("/api/equipe", routesEquipe(deps.equipe));
  app.route("/api/agents", routesAgents(deps.equipe));
  app.route("/api/classes", routesClasses(deps.equipe));
  app.route("/api/fournisseurs", routesFournisseurs(deps.ia, deps.bus));
  app.route("/api/modeles", routesModeles(deps.ia, deps.equipe));

  return app;
}

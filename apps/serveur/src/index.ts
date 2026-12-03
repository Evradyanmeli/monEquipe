import { serve } from "@hono/node-server";
import { PORT_SERVEUR_DEFAUT } from "@monequipe/commun";
import { creerApp, creerDependances } from "./app";
import { ConfigLocale } from "./config/configLocale";
import { piloterIA } from "./ia/pilotage";

const port = Number(process.env.MONEQUIPE_PORT ?? PORT_SERVEUR_DEFAUT);
const config = await ConfigLocale.charger();
const deps = await creerDependances(config);
const app = creerApp(deps);

// N'écoute que sur la machine locale (voir conception §13).
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, (info) => {
  console.log(`monEquipe : orchestrateur sur http://127.0.0.1:${info.port}`);
  console.log(`Configuration locale : ${config.fichier}`);
  const equipe = deps.equipe.etat();
  if (equipe.probleme) console.warn(`⚠ Équipe : ${equipe.probleme}`);
  else if (equipe.configuree) console.log(`Équipe : ${equipe.chemin} (${equipe.agents} agents)`);
  else console.log("Équipe : aucune pour l'instant (à créer ou cloner)");
});

// opencode démarre avec l'équipe, puis suit ses modifications.
await piloterIA(deps.ia, deps.equipe, deps.bus);
const ia = deps.ia.etat();
if (ia.etat === "pret") console.log(`opencode : ${ia.url}`);

// Arrêter opencode avec l'orchestrateur, pour ne pas laisser de processus orphelin.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void deps.ia.arreter().finally(() => process.exit(0));
  });
}

import { serve } from "@hono/node-server";
import { PORT_SERVEUR_DEFAUT } from "@monequipe/commun";
import { creerApp, creerDependances } from "./app";
import { ConfigLocale } from "./config/configLocale";

const port = Number(process.env.MONEQUIPE_PORT ?? PORT_SERVEUR_DEFAUT);
const config = await ConfigLocale.charger();
const app = creerApp(creerDependances(config));

// N'écoute que sur la machine locale (voir conception §13).
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, (info) => {
  console.log(`monEquipe : orchestrateur sur http://127.0.0.1:${info.port}`);
  console.log(`Configuration locale : ${config.fichier}`);
});

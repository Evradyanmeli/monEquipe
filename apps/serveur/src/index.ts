import { serve } from "@hono/node-server";
import { PORT_SERVEUR_DEFAUT } from "@monequipe/commun";
import { creerApp } from "./app";

const port = Number(process.env.MONEQUIPE_PORT ?? PORT_SERVEUR_DEFAUT);

// N'écoute que sur la machine locale (voir conception §13).
serve({ fetch: creerApp().fetch, port, hostname: "127.0.0.1" }, (info) => {
  console.log(`monEquipe : orchestrateur sur http://127.0.0.1:${info.port}`);
});

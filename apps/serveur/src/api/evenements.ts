import { type Evenement, NOM_EVENEMENT_SSE } from "@monequipe/commun";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { BusEvenements } from "../evenements/bus";

/** Intervalle des messages de maintien de connexion. */
const INTERVALLE_PING_MS = 15_000;

/** Flux SSE : relaie au navigateur tous les événements du bus. */
export function routesEvenements(bus: BusEvenements, intervallePingMs = INTERVALLE_PING_MS) {
  const routes = new Hono();

  routes.get("/", (c) =>
    streamSSE(c, async (flux) => {
      const enAttente: Evenement[] = [];
      let reveiller: (() => void) | undefined;
      const desabonner = bus.abonner((e) => {
        enAttente.push(e);
        reveiller?.();
      });
      flux.onAbort(() => {
        desabonner();
        reveiller?.();
      });

      await flux.writeSSE({ event: "connecte", data: "{}" });
      while (!flux.aborted) {
        const evenement = enAttente.shift();
        if (evenement) {
          await flux.writeSSE({
            event: NOM_EVENEMENT_SSE,
            id: evenement.id,
            data: JSON.stringify(evenement),
          });
          continue;
        }
        // Attend un événement ou l'échéance du ping.
        const delai = new Promise<"ping">((ok) => {
          const minuteur = setTimeout(() => ok("ping"), intervallePingMs);
          reveiller = () => {
            clearTimeout(minuteur);
            ok("ping");
          };
        });
        await delai;
        reveiller = undefined;
        if (!flux.aborted && enAttente.length === 0) {
          await flux.writeSSE({ event: "ping", data: "{}" });
        }
      }
      desabonner();
    }),
  );

  return routes;
}

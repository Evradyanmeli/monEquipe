import { Hono } from "hono";
import { z } from "zod";
import type { ServiceChats } from "../chats/serviceChats";
import { lireCorps } from "./validation";

const schemaMessage = z.object({ message: z.string() });

/** `/api/projets/:id/chats/:agent` : mon chat avec un agent dans un projet. */
export function routesChats(chats: ServiceChats) {
  return new Hono()
    .get("/:id/chats/:agent", async (c) =>
      c.json(await chats.etat(c.req.param("id"), c.req.param("agent"))),
    )
    .post("/:id/chats/:agent", async (c) => {
      const { message } = await lireCorps(c, schemaMessage);
      // 202 : le message est reçu, la réponse arrive par le flux d'événements.
      return c.json(await chats.envoyer(c.req.param("id"), c.req.param("agent"), message), 202);
    })
    .post("/:id/chats/:agent/interrompre", async (c) =>
      c.json({
        interrompu: await chats.interrompre(c.req.param("id"), c.req.param("agent")),
      }),
    );
}

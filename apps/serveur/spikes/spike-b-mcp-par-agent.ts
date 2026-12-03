/**
 * Spike B (P0-04) : un serveur MCP par agent.
 *
 * Un serveur MCP HTTP local expose `/mcp/<agent>`. opencode est configuré avec deux agents
 * (alice, bob), chacun relié à SA propre adresse MCP, et privé des outils de l'autre.
 * Vérifie : l'appel arrive bien avec la bonne identité, et un agent ne voit pas les outils de l'autre.
 *
 * Lancement : npx tsx apps/serveur/spikes/spike-b-mcp-par-agent.ts
 */

import { mkdtempSync } from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createOpencodeClient, createOpencodeServer } from "@opencode-ai/sdk";
import { z } from "zod";

const [providerID, ...reste] = (
  process.env.SPIKE_MODELE ?? "opencode/deepseek-v4.1-flash-free"
).split("/");
const modele = { providerID: providerID as string, modelID: reste.join("/") };
const PORT_MCP = 4321;

// ── Serveur MCP « équipe » : l'identité de l'appelant vient de l'URL, pas du modèle.
const appels: { agent: string; message: string }[] = [];

function lireCorps(req: IncomingMessage): Promise<unknown> {
  return new Promise((ok, ko) => {
    let brut = "";
    req.on("data", (c) => {
      brut += c;
    });
    req.on("end", () => ok(brut ? JSON.parse(brut) : undefined));
    req.on("error", ko);
  });
}

const serveurMcp = createServer(async (req, res) => {
  const correspondance = req.url?.match(/^\/mcp\/([\w-]+)$/);
  if (!correspondance) {
    res.writeHead(404).end();
    return;
  }
  const agent = correspondance[1] as string;
  const mcp = new McpServer({ name: "equipe", version: "0.0.0" });
  mcp.registerTool(
    "ping",
    {
      description: "Envoie un ping à l'orchestrateur de l'équipe.",
      inputSchema: { message: z.string().describe("Message libre") },
    },
    async ({ message }) => {
      appels.push({ agent, message });
      return { content: [{ type: "text", text: `pong, ${agent}` }] };
    },
  );
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    void transport.close();
    void mcp.close();
  });
  await mcp.connect(transport);
  await transport.handleRequest(req, res, req.method === "POST" ? await lireCorps(req) : undefined);
});
await new Promise<void>((ok) => serveurMcp.listen(PORT_MCP, "127.0.0.1", ok));
console.log(`Serveur MCP équipe sur http://127.0.0.1:${PORT_MCP}/mcp/<agent>`);

// ── opencode avec une configuration générée : un serveur MCP et un agent par membre.
const membres = ["alice", "bob"];
const config = {
  mcp: Object.fromEntries(
    membres.map((m) => [
      `equipe_${m}`,
      { type: "remote" as const, url: `http://127.0.0.1:${PORT_MCP}/mcp/${m}`, enabled: true },
    ]),
  ),
  agent: Object.fromEntries(
    membres.map((m) => [
      m,
      {
        mode: "primary" as const,
        description: `Agent de test ${m}`,
        // Désactive les outils MCP des autres membres.
        tools: Object.fromEntries(
          membres.filter((x) => x !== m).map((x) => [`equipe_${x}_*`, false]),
        ),
      },
    ]),
  ),
};

const dossier = mkdtempSync(join(tmpdir(), "monequipe-spike-b-"));
const serveur = await createOpencodeServer({
  port: 4322,
  timeout: 30_000,
  config: config as never,
});
const client = createOpencodeClient({ baseUrl: serveur.url });

try {
  const statut = await client.mcp.status({ query: { directory: dossier } });
  console.log(`\nStatut MCP vu par opencode : ${JSON.stringify(statut.data)}`);

  for (const m of membres) {
    const s = await client.session.create({ query: { directory: dossier }, body: { title: m } });
    const id = s.data?.id as string;
    const r = await client.session.prompt({
      path: { id },
      query: { directory: dossier },
      body: {
        agent: m,
        model: modele,
        parts: [
          {
            type: "text",
            text:
              "Liste les noms exacts de tous les outils dont le nom contient « ping ». " +
              "Puis appelle CHACUN de ces outils avec le message « test ». " +
              "Réponds ensuite par la liste des outils appelés et leurs réponses.",
          },
        ],
      },
    });
    const outils = (
      await client.session.messages({ path: { id }, query: { directory: dossier } })
    ).data
      ?.flatMap((msg) => msg.parts)
      .filter((p) => p.type === "tool")
      .map((p) => (p as { tool: string }).tool);
    const texte = (r.data?.parts ?? [])
      .filter((p) => p.type === "text")
      .map((p) => (p as { text: string }).text)
      .join("")
      .trim();
    console.log(`\n── Agent ${m}`);
    console.log(`  outils appelés (vu par opencode) : ${JSON.stringify(outils)}`);
    console.log(`  réponse : ${texte.slice(0, 300)}`);
  }

  console.log(`\n── Appels reçus par le serveur MCP : ${JSON.stringify(appels)}`);
  const ok =
    appels.some((a) => a.agent === "alice") &&
    appels.some((a) => a.agent === "bob") &&
    appels.length === 2;
  console.log(
    `\nRÉSULTAT : ${ok ? "✅ chaque agent n'atteint que son adresse MCP" : "⚠ à analyser"}`,
  );
} finally {
  serveur.close();
  serveurMcp.close();
  process.exit(0);
}

/**
 * Spike C (P0-05) : changements de configuration.
 *
 * 1. Changement de modèle d'un message à l'autre, sans redémarrage.
 * 2. Redémarrage d'opencode avec une configuration régénérée : durée, reprise des sessions.
 * 3. Poids du contexte fixe : prompt par défaut d'opencode vs prompt d'agent personnalisé,
 *    avec et sans outils.
 *
 * Lancement : npx tsx apps/serveur/spikes/spike-c-configuration.ts
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createOpencodeClient, createOpencodeServer } from "@opencode-ai/sdk";

type Modele = { providerID: string; modelID: string };
function lireModele(variable: string, defaut: string): Modele {
  const [providerID, ...reste] = (process.env[variable] ?? defaut).split("/");
  return { providerID: providerID as string, modelID: reste.join("/") };
}
// Variables : SPIKE_MODELE_A, SPIKE_MODELE_B (fournisseur/modèle)
const modeleA = lireModele("SPIKE_MODELE_A", "opencode/deepseek-v4.1-flash-free");
const modeleB = lireModele("SPIKE_MODELE_B", "opencode/mimo-v2.6-flash-free");
const PORT = 4323;
const dossier = mkdtempSync(join(tmpdir(), "monequipe-spike-c-"));

const agentsV1 = {
  alice: { mode: "primary" },
  minimal: {
    mode: "primary",
    prompt: "Tu es un agent minimal. Réponds brièvement.",
  },
  minimal_sans_outils: {
    mode: "primary",
    prompt: "Tu es un agent minimal. Réponds brièvement.",
    tools: { "*": false },
  },
};
const agentsV2 = { ...agentsV1, carol: { mode: "primary" } };

async function demarrer(agent: object) {
  const t0 = Date.now();
  const serveur = await createOpencodeServer({
    port: PORT,
    timeout: 30_000,
    config: { agent } as never,
  });
  return { serveur, client: createOpencodeClient({ baseUrl: serveur.url }), ms: Date.now() - t0 };
}

type Client = ReturnType<typeof createOpencodeClient>;

async function envoyer(client: Client, id: string, texte: string, modele: Modele, agent?: string) {
  await client.session.prompt({
    path: { id },
    query: { directory: dossier },
    body: { model: modele, ...(agent ? { agent } : {}), parts: [{ type: "text", text: texte }] },
  });
  // La réponse ne contient que le dernier message : on relit tout le tour pour sommer les tokens.
  const msgs =
    (await client.session.messages({ path: { id }, query: { directory: dossier } })).data ?? [];
  const dernierUser = msgs.map((m) => m.info.role).lastIndexOf("user");
  const tour = msgs.slice(dernierUser + 1).map(
    (m) =>
      m.info as {
        modelID: string;
        tokens: { input: number; output: number; cache: { read: number; write: number } };
      },
  );
  const texteReponse = msgs
    .slice(dernierUser + 1)
    .flatMap((m) => m.parts)
    .filter((p) => p.type === "text")
    .map((p) => (p as { text: string }).text)
    .join("")
    .trim();
  const contexte = tour.reduce(
    (s, i) => Math.max(s, i.tokens.input + i.tokens.cache.read + i.tokens.cache.write),
    0,
  );
  return { modele: tour.at(-1)?.modelID, contexte, texte: texteReponse };
}

async function nouvelleSession(client: Client, titre: string) {
  const s = await client.session.create({ query: { directory: dossier }, body: { title: titre } });
  return s.data?.id as string;
}

// ── 1. Changement de modèle par message
let { serveur, client, ms } = await demarrer(agentsV1);
console.log(`Démarrage initial : ${ms} ms`);
try {
  const id = await nouvelleSession(client, "continuite");
  const r1 = await envoyer(
    client,
    id,
    "Retiens le mot secret : GRENADINE. Réponds juste OK.",
    modeleA,
    "alice",
  );
  const r2 = await envoyer(client, id, "Réponds juste OK.", modeleB, "alice");
  console.log("\n━━ 1. Changement de modèle par message");
  console.log(`  message 1 → ${r1.modele}`);
  console.log(
    `  message 2 → ${r2.modele}  (${r1.modele !== r2.modele ? "✅ changé sans redémarrage" : "⚠ inchangé"})`,
  );

  // ── 3. Poids du contexte fixe
  console.log("\n━━ 3. Contexte fixe pour « Réponds OK » (entrée + cache)");
  for (const agent of ["alice", "minimal", "minimal_sans_outils"]) {
    const s = await nouvelleSession(client, `poids-${agent}`);
    const r = await envoyer(client, s, "Réponds OK.", modeleA, agent);
    console.log(`  ${agent.padEnd(20)} ${String(r.contexte).padStart(6)} tokens`);
  }

  // ── 2. Redémarrage avec configuration régénérée
  console.log("\n━━ 2. Redémarrage avec une configuration régénérée (ajout de carol)");
  serveur.close();
  await new Promise((r) => setTimeout(r, 300));
  ({ serveur, client, ms } = await demarrer(agentsV2));
  console.log(`  redémarrage : ${ms} ms`);
  const agents = (await client.app.agents({ query: { directory: dossier } })).data ?? [];
  console.log(`  carol présente : ${agents.some((a) => a.name === "carol")}`);
  const existe = await client.session.get({ path: { id }, query: { directory: dossier } });
  console.log(`  session d'avant retrouvée : ${Boolean(existe.data?.id)}`);
  const r3 = await envoyer(
    client,
    id,
    "Quel était le mot secret ? Réponds par ce mot seul.",
    modeleA,
    "carol",
  );
  console.log(
    `  mémoire de la conversation après redémarrage : « ${r3.texte} » ${r3.texte.includes("GRENADINE") ? "✅" : "⚠"}`,
  );
} finally {
  serveur.close();
  process.exit(0);
}

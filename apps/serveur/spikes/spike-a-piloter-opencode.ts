/**
 * Spike A (P0-03) : piloter opencode depuis Node.
 *
 * Vérifie : démarrage de `opencode serve` depuis le code, session dans un dossier donné,
 * message avec `system` et `model` imposés, flux d'événements, tokens et coût, interruption.
 *
 * Lancement : npx tsx apps/serveur/spikes/spike-a-piloter-opencode.ts
 * Variables : SPIKE_MODELE (défaut opencode/deepseek-v4.1-flash-free)
 */
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createOpencodeClient, createOpencodeServer } from "@opencode-ai/sdk";

const [providerID, ...reste] = (
  process.env.SPIKE_MODELE ?? "opencode/deepseek-v4.1-flash-free"
).split("/");
const modele = { providerID: providerID as string, modelID: reste.join("/") };

function etape(titre: string) {
  console.log(`\n━━ ${titre}`);
}

const dossier = mkdtempSync(join(tmpdir(), "monequipe-spike-a-"));
etape(`Dossier de projet temporaire : ${dossier}`);

const debut = Date.now();
const serveur = await createOpencodeServer({ port: 4320, timeout: 30_000 });
console.log(`opencode serve démarré sur ${serveur.url} en ${Date.now() - debut} ms`);

const client = createOpencodeClient({ baseUrl: serveur.url });

try {
  etape("Fournisseurs connectés");
  const fournisseurs = await client.provider.list();
  const donnees = fournisseurs.data as {
    all: { id: string; models: object }[];
    connected: string[];
  };
  for (const id of donnees.connected) {
    const f = donnees.all.find((x) => x.id === id);
    console.log(`  ${id} : ${f ? Object.keys(f.models).length : "?"} modèles`);
  }

  etape("Abonnement au flux d'événements");
  const flux = await client.event.subscribe({ query: { directory: dossier } });
  const typesVus = new Map<string, number>();
  const ecoute = (async () => {
    for await (const evt of flux.stream) {
      const type = (evt as { type: string }).type;
      typesVus.set(type, (typesVus.get(type) ?? 0) + 1);
    }
  })();

  etape("Création d'une session dans le dossier");
  const session = await client.session.create({
    query: { directory: dossier },
    body: { title: "spike-a" },
  });
  const sessionId = session.data?.id;
  if (!sessionId) throw new Error(`Session non créée : ${JSON.stringify(session.error)}`);
  console.log(`  session ${sessionId}, directory=${session.data?.directory}`);

  etape(`Message avec system + model imposés (${modele.providerID}/${modele.modelID})`);
  const t0 = Date.now();
  const reponse = await client.session.prompt({
    path: { id: sessionId },
    query: { directory: dossier },
    body: {
      model: modele,
      system:
        "Tu es Zorglub, un agent de test. Tu termines toujours ta réponse par le mot ZORGLUB.",
      parts: [
        {
          type: "text",
          text: "Crée dans le dossier courant un fichier bonjour.txt contenant exactement le texte salut. Puis réponds en une phrase.",
        },
      ],
    },
  });
  if (reponse.error) throw new Error(`Erreur prompt : ${JSON.stringify(reponse.error)}`);
  const info = reponse.data?.info as {
    tokens?: unknown;
    cost?: number;
    modelID?: string;
    providerID?: string;
  };
  const texte = (reponse.data?.parts ?? [])
    .filter((p) => p.type === "text")
    .map((p) => (p as { text: string }).text)
    .join("");
  console.log(`  durée : ${Date.now() - t0} ms`);
  console.log(`  modèle utilisé : ${info.providerID}/${info.modelID}`);
  console.log(`  tokens : ${JSON.stringify(info.tokens)}  coût : ${info.cost}`);
  console.log(`  types de parts : ${(reponse.data?.parts ?? []).map((p) => p.type).join(", ")}`);
  console.log(`  texte : ${texte.trim()}`);
  console.log(`  prompt système respecté (ZORGLUB) : ${texte.includes("ZORGLUB")}`);
  const fichier = join(dossier, "bonjour.txt");
  console.log(
    `  fichier créé dans le bon dossier : ${existsSync(fichier)}${existsSync(fichier) ? ` (« ${readFileSync(fichier, "utf8").trim()} »)` : ""}`,
  );

  etape("Interruption d'une génération longue");
  await client.session.promptAsync({
    path: { id: sessionId },
    query: { directory: dossier },
    body: {
      model: modele,
      parts: [{ type: "text", text: "Écris un poème de 400 vers sur la mer." }],
    },
  });
  await new Promise((r) => setTimeout(r, 4000));
  const arret = await client.session.abort({
    path: { id: sessionId },
    query: { directory: dossier },
  });
  console.log(`  abort → ${JSON.stringify(arret.data)}`);

  etape("Historique de la session");
  const messages = await client.session.messages({
    path: { id: sessionId },
    query: { directory: dossier },
  });
  for (const m of messages.data ?? []) {
    const i = m.info as { role: string; tokens?: { output?: number }; error?: { name: string } };
    console.log(
      `  ${i.role.padEnd(9)} parts=${m.parts.length} sortie=${i.tokens?.output ?? "-"} ${i.error ? `erreur=${i.error.name}` : ""}`,
    );
  }

  await new Promise((r) => setTimeout(r, 500));
  etape("Événements reçus (type : nombre)");
  for (const [type, n] of [...typesVus].sort()) console.log(`  ${type} : ${n}`);
  void ecoute;
} finally {
  serveur.close();
  console.log("\nServeur opencode arrêté.");
  process.exit(0);
}

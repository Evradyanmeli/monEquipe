# Spikes de l'étape 0

> Expériences courtes pour vérifier les hypothèses techniques de la [conception](conception.md) avant de construire dessus.
> Environnement : opencode 1.19.6, SDK `@opencode-ai/sdk` 1.19.6, Node 22, le 2026-12-03.
> Scripts : [apps/serveur/spikes/](../apps/serveur/spikes/), à relancer avec `npx tsx <script>`.

## Résumé

| Spike | Hypothèse | Résultat |
|---|---|---|
| A · Piloter opencode depuis Node | On peut démarrer opencode, travailler dans un dossier donné, imposer `system` et `model`, suivre en direct, lire tokens et coût, interrompre | ✅ Tout fonctionne |
| B · Un serveur MCP par agent | Chaque agent n'atteint que sa propre adresse MCP, et l'orchestrateur sait qui appelle | ✅ Confirmé, aucune solution de repli nécessaire |
| C · Changement de configuration | Changer de modèle sans redémarrer ; redémarrer vite en gardant les sessions | ✅ Confirmé ; redémarrage en ~0,75 s, conversations conservées |

Les trois hypothèses marquées ⚠ dans la conception sont levées. Les spikes ont aussi révélé **cinq points** qui modifient la conception (voir plus bas).

---

## Spike A : piloter opencode depuis Node

Script : [spike-a-piloter-opencode.ts](../apps/serveur/spikes/spike-a-piloter-opencode.ts) · modèle : `opencode/deepseek-v4.1-flash-free`

| Vérification | Résultat |
|---|---|
| `createOpencodeServer()` démarre `opencode serve` | ✅ en ~700 ms |
| `provider.list()` | ✅ fournisseurs connectés + modèles (ici opencode : 10, openai : 49) |
| `session.create({ query: { directory } })` | ✅ la session travaille dans ce dossier |
| `system` imposé à chaque message | ✅ respecté |
| `model` imposé à chaque message | ✅ |
| Écriture de fichier par l'agent | ✅ dans le bon dossier |
| Tokens et coût dans la réponse | ✅ `tokens.{input, output, reasoning, cache.read, cache.write}` et `cost` |
| `promptAsync` + `abort` | ✅ le message interrompu porte l'erreur `MessageAbortedError` |
| `event.subscribe()` | ✅ flux continu ; texte en direct via `message.part.delta` ; aussi `file.edited`, `session.status`, `session.idle`, `session.error`, `session.diff`… |

**Constats**
- `session.prompt` ne renvoie que le **dernier** message de l'assistant. Quand l'agent utilise des outils, un tour comprend **plusieurs** messages d'assistant : il faut relire le tour (`session.messages`) pour additionner tokens et coût.
- Le flux contient beaucoup d'événements sans intérêt pour nous (`plugin.added`, `catalog.updated`…) : l'adaptateur doit filtrer.

## Spike B : un serveur MCP par agent

Script : [spike-b-mcp-par-agent.ts](../apps/serveur/spikes/spike-b-mcp-par-agent.ts)

Configuration générée : un serveur MCP `equipe_<agent>` → `http://127.0.0.1:<port>/mcp/<agent>`, et pour chaque agent `tools: { "equipe_<autre>_*": false }`.

| Vérification | Résultat |
|---|---|
| opencode se connecte aux serveurs MCP distants | ✅ `mcp.status()` → `connected` |
| Nom des outils vus par l'agent | `equipe_<agent>_<outil>` (ex. `equipe_alice_ping`) |
| Un agent ne voit pas les outils des autres | ✅ alice ne voit que `equipe_alice_ping`, bob que `equipe_bob_ping` |
| Identité de l'appelant côté serveur | ✅ déduite de l'URL ; aucun appel croisé |

Le serveur MCP fonctionne en mode **sans état** (`StreamableHTTPServerTransport` avec `sessionIdGenerator: undefined`), une instance par requête. C'est simple et suffisant.

## Spike C : changements de configuration

Script : [spike-c-configuration.ts](../apps/serveur/spikes/spike-c-configuration.ts) · modèles : `openai/gpt-5.6-luna` et `openai/gpt-5.6-luna-fast`

| Vérification | Résultat |
|---|---|
| Changement de modèle d'un message à l'autre dans la même session | ✅ sans redémarrage |
| Redémarrage avec une configuration régénérée (nouvel agent) | ✅ ~750 ms |
| Session retrouvée après redémarrage | ✅ |
| Mémoire de la conversation après redémarrage | ✅ (« GRENADINE » retrouvé) |

**Poids du contexte fixe** pour un simple « Réponds OK » :

| Agent | Contexte | Commentaire |
|---|---|---|
| Agent par défaut d'opencode | **~10 100 tokens** | prompt d'opencode + définitions de tous les outils |
| Prompt personnalisé (`prompt` de l'agent), tous les outils | ~8 300 tokens | notre prompt **remplace** celui d'opencode (~1 800 tokens économisés) |
| Prompt personnalisé, aucun outil | **~130 tokens** | les **définitions d'outils pèsent ~8 000 tokens** |

---

## Ce que ça change dans la conception

1. **Les outils sont le premier poste de tokens.** Chaque outil activé ajoute sa définition à chaque message. La configuration d'une classe doit lister **précisément** les outils utiles, outil par outil. Un master sans shell ni édition de code coûte nettement moins cher par message.
   → conception §4.2, §5, §12.2.
2. **L'âme remplace le prompt d'opencode** via le champ `prompt` de l'agent. Le prompt d'opencode contient des consignes utiles pour coder : pour les classes de développement, on en reprendra l'essentiel dans `protocole.md` ou dans l'âme.
   → conception §5, §12.2.
3. **Quotas et modèles refusés.** Deux cas rencontrés :
   - quota gratuit d'opencode épuisé : opencode **réessaie en boucle** (`session.status` de type `retry`, avec un motif `free_tier_limit`) au lieu de renvoyer une erreur ;
   - compte ChatGPT (connexion OAuth) : certains modèles listés par `provider.list()` sont **refusés** (`The 'gpt-5.4-mini' model is not supported when using Codex with a ChatGPT account`).

   L'orchestrateur doit surveiller `session.status` et les erreurs de message, interrompre une tâche bloquée en `retry` au-delà d'un délai, et **me notifier**. L'écran de paramétrage doit permettre de **tester un modèle** avant de l'affecter à un agent.
   → conception §12.2, §14.4, §18.
4. **Comptage des tokens par tour** : relire les messages du tour (point du spike A).
   → conception §6.4.
5. **Redémarrer opencode est bon marché** (< 1 s, sessions conservées). On peut régénérer la configuration plus librement que prévu, en attendant seulement qu'aucune tâche ne tourne.
   → conception §12.2, §18.

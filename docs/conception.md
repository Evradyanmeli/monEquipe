# monEquipe : conception

> Ce document décrit **comment** la plateforme est construite.
> Le **quoi** et le **pourquoi** sont dans [objectif-enrichi.md](objectif-enrichi.md), qui fait référence en cas de doute.
> Les hypothèses techniques de départ ont été vérifiées à l'étape 0 : voir [spikes.md](spikes.md).

---

## Sommaire

1. [Vue d'ensemble](#1-vue-densemble)
2. [Stack technique](#2-stack-technique)
3. [Où vivent les données](#3-où-vivent-les-données)
4. [Classes et agents](#4-classes-et-agents)
5. [Ce que reçoit un agent : composition du contexte](#5-ce-que-reçoit-un-agent--composition-du-contexte)
6. [Sessions et exécution](#6-sessions-et-exécution)
7. [Collaboration : tâches, file d'attente, audit](#7-collaboration--tâches-file-dattente-audit)
8. [Journal d'équipe temps réel](#8-journal-déquipe-temps-réel)
9. [Mémoire et leçons](#9-mémoire-et-leçons)
10. [Cycle de vie d'un projet](#10-cycle-de-vie-dun-projet)
11. [Dépôt d'expérience de l'équipe](#11-dépôt-dexpérience-de-léquipe)
12. [Adaptateur vers l'outil d'IA](#12-adaptateur-vers-loutil-dia)
13. [Sécurité et permissions](#13-sécurité-et-permissions)
14. [Interface](#14-interface)
15. [API du serveur](#15-api-du-serveur)
16. [Organisation du code](#16-organisation-du-code)
17. [Feuille de route](#17-feuille-de-route)
18. [Risques et points ouverts](#18-risques-et-points-ouverts)
19. [Annexes : exemples de classes](#annexe-a--classe-master)

---

## 1. Vue d'ensemble

```
┌──────────────────────────── Navigateur ────────────────────────────┐
│  Interface web : projets + explorateur · chats · journal d'équipe  │
└──────────────┬──────────────────────────────────▲──────────────────┘
               │ HTTP (actions)                   │ SSE (temps réel)
┌──────────────▼──────────────────────────────────┴──────────────────┐
│                   ORCHESTRATEUR (serveur Node)                     │
│                                                                    │
│  Registre      Projets      Tâches &       Journal      Mémoire    │
│  classes/      dossiers,    file d'attente (bus         (composi-  │
│  agents        explorateur  priorités,     d'événe-     tion du    │
│                             audit          ments)       contexte)  │
│                                                                    │
│  Serveur MCP « équipe »          Git (projets + dépôt d'expérience)│
│  demander, livrer, valider...                                      │
│                                                                    │
│  ─────────────── Adaptateur IA (interface neutre) ───────────────  │
└──────────────┬───────────────────────────────────▲─────────────────┘
               │ SDK / HTTP                        │ outils MCP
┌──────────────▼───────────────────────────────────┴─────────────────┐
│        opencode serve  (une session par agent, par dossier)        │
│        → modèles (Anthropic, OpenAI, local...) · fichiers · shell  │
└────────────────────────────────────────────────────────────────────┘
```

Rôle de chaque pièce :

- **Interface web** : tout ce que je vois et manipule. Aucune logique métier.
- **Orchestrateur** : le cœur. Il connaît l'équipe, les projets et les tâches, compose ce que chaque agent reçoit, applique les règles (priorités, limites, audit), écrit l'historique et diffuse les événements.
- **Serveur MCP « équipe »** : les outils que les agents utilisent pour collaborer (demander, livrer, valider…). Il est intégré à l'orchestrateur, ce qui permet à celui-ci de **tout contrôler et tout journaliser**.
- **Adaptateur IA** : la seule partie qui connaît opencode. En changer revient à écrire un autre adaptateur.
- **opencode serve** : exécute les agents (appels aux modèles, lecture et écriture de fichiers, commandes).

---

## 2. Stack technique

| Élément | Choix | Raison |
|---|---|---|
| Langage | **TypeScript** partout | Un seul langage, types partagés entre serveur et interface, SDK opencode en TypeScript |
| Exécution | **Node.js 22** | Déjà installé |
| Serveur HTTP | **Hono** | Léger, gère SSE nativement |
| Temps réel | **SSE** (Server-Sent Events) | Flux serveur → navigateur suffisant ; plus simple que WebSocket |
| Interface | **React + Vite** | Standard, rapide à développer |
| Outil d'IA | **opencode** via `@opencode-ai/sdk` | Gère les modèles, les outils fichiers/shell, les permissions, le MCP |
| Outils d'équipe | **MCP** (`@modelcontextprotocol/sdk`) | Standard compris par opencode **et** Claude Code → portabilité |
| Stockage | **Fichiers** (JSON, JSONL, Markdown) | Lisibles, versionnables avec git, pas de base de données à installer |
| Git | `simple-git` | Commits, tags, push du dépôt d'expérience |
| Organisation | **npm workspaces** (monorepo) | Serveur, interface et types partagés dans un seul dépôt |

Pas de base de données : le volume est faible (un utilisateur, quelques projets) et les fichiers sont la forme naturelle pour git. Le serveur garde un **index en mémoire**, reconstruit au démarrage à partir des fichiers.

Lancement : une seule commande (`npm run dev` / `npm start`) qui démarre l'orchestrateur, lequel démarre lui-même `opencode serve`.

---

## 3. Où vivent les données

Trois emplacements, chacun avec un rôle précis :

### 3.1 Dépôt d'expérience de l'équipe (git, séparé, envoyé sur un dépôt distant privé)

```
~/monequipe-equipe/
  equipe.json                     paramètres de l'équipe (limites par défaut, etc.)
  protocole.md                    règles de collaboration communes à tous les agents
  classes/
    master/
      ame.md                      identité du métier (écrite par moi)
      lecons.md                   expérience du métier (validée par moi)
      classe.json                 modèle, outils, permissions, limites
    designer-ux-ui/
    developpeur-frontend/
    ...
  agents/
    designer-lea.json             classe, nom, spécialisation, surcharges
    designer-lea.lecons.md        leçons propres à cet agent (facultatif)
    analyste-1.json
    ...
  historique/
    2026-12-boutique.md           rétrospective de chaque projet clôturé
  lecons-en-attente.jsonl         leçons proposées, pas encore validées
```

C'est **toute l'expérience accumulée** de l'équipe. C'est le dépôt qu'on clone sur un nouveau PC.

### 3.2 Dossier `.monequipe/` de chaque projet (versionné avec le projet)

```
<projet>/.monequipe/
  projet.json                     nom, état, agents affectés, budgets
  vision.md                       idée générale et objectifs (écrite avec le master)
  memoire.md                      faits et décisions propres au projet
  taches.json                     toutes les tâches et leur état
  equipe.jsonl                    journal d'équipe (un événement par ligne)
  chats/
    master.jsonl                  mes conversations avec chaque agent
    designer-lea.jsonl
  .gitignore                      ignore local/
  local/                          NON versionné : propre à cette machine
    sessions.json                 identifiants des sessions opencode
```

**Chats (S1-13)** : une session opencode par agent et par projet. Mon message est écrit dans `chats/<agent>.jsonl` dès qu'il est envoyé ; la réponse de l'agent y est écrite **une fois terminée**, en une seule ligne : texte complet, modèle utilisé, outils (résumés), fichiers touchés (relatifs au projet), tokens et coût cumulés sur tous les appels au modèle de la réponse, durée, interruption ou erreur. Pendant la réponse, l'interface reçoit l'activité en direct par le flux SSE (`chat.direct`), puis le message complet (`chat.message`). Un seul message à la fois par chat : un deuxième envoi pendant une réponse est refusé (409). Si opencode refuse le message (pas démarré, modèle absent), l'échec est noté dans l'historique.

### 3.3 Configuration locale de la machine (jamais versionnée)

```
~/.config/monequipe/
  local.json                      chemin du dépôt d'expérience, liste des projets
                                  connus avec leur chemin sur CETTE machine, port
```

Les chemins de dossiers changent d'un PC à l'autre : ils restent donc ici et pas dans le dépôt d'expérience. Les **clés d'API** restent dans la configuration d'opencode, jamais chez nous.

### 3.4 Format JSONL

Les historiques (chats, journal) sont en **JSONL** : un objet JSON par ligne, ajouté à la fin du fichier. Écrire coûte peu (on ajoute une ligne), un plantage ne corrompt que la dernière ligne au pire, et git affiche des différences propres.

---

## 4. Classes et agents

### 4.1 Héritage

```
Catalogue fourni avec la plateforme (14 classes)
        │  copié une fois à l'initialisation de l'équipe
        ▼
Classe (dans le dépôt d'expérience, modifiable par moi)
  ame.md + lecons.md + classe.json
        │  héritée par
        ▼
Agent  = classe + nom + spécialisation (facultative) + surcharges (facultatives)
         + lecons d'agent (facultatives)
```

Le catalogue fourni est un **point de départ** : une fois copiées dans le dépôt d'expérience, les classes m'appartiennent et évoluent avec leurs leçons. Une nouvelle classe ajoutée plus tard au catalogue peut être importée à la demande.

### 4.2 `classe.json`

```json
{
  "id": "designer-ux-ui",
  "nom": "Designer UX/UI",
  "phase": "conception",
  "description": "Parcours utilisateur, maquettes HTML/CSS, charte graphique",
  "modele": "moyen",
  "temperature": 0.6,
  "outils": ["lire", "lister", "chercher", "ecrire", "modifier", "web"],
  "permissions": { "hors_projet": "demander" },
  "limites": {
    "etapes_max_par_tache": 40,
    "ajustements_max": 3,
    "budget_tokens_par_tache": 200000
  },
  "livrables_types": ["html", "css", "svg", "md"],
  "couleur": "#C026D3"
}
```

Les noms d'outils sont **les nôtres** (`lire`, `lister`, `chercher`, `ecrire`, `modifier`, `shell`, `web`…). L'adaptateur les traduit en outils de l'outil d'IA utilisé, et désactive tous les autres. Les outils d'équipe (MCP) sont toujours présents et n'apparaissent pas dans cette liste.

### 4.3 Fichier d'agent (`agents/<id>.json`)

```json
{
  "id": "designer-lea",
  "nom": "Léa",
  "classe": "designer-ux-ui",
  "specialisation": "Interfaces e-commerce, mobile d'abord.",
  "surcharges": { "modele": "anthropic/claude-opus-5-5" },
  "actif": true
}
```

Créer un agent revient à écrire ce petit fichier. Le reste est hérité.

### 4.4 Rédiger une âme (`ame.md`)

Structure imposée, pour que toutes les âmes se ressemblent et restent courtes :

```markdown
# <Nom du métier>

## Mission
Une phrase.

## Périmètre
- Ce que je fais
- Ce que je NE fais PAS (et à qui je le demande)

## Méthode
Étapes de travail, dans l'ordre.

## Définition de « terminé »
Critères à vérifier avant de livrer.

## Livrables
Formats et emplacements attendus.

## Collaboration
Avec qui je travaille le plus, ce que je leur demande, ce qu'ils me demandent.
```

Règles de dimensionnement :

- **1 à 2 pages au maximum** (environ 1 500 tokens). L'âme est relue à chaque échange.
- **Un métier clair** : si le périmètre ne tient pas en quelques lignes, il faut deux classes.
- **Écrire des principes, pas des procédures détaillées** : le modèle sait déjà travailler, l'âme lui dit *comment on travaille ici*.
- Le **protocole d'équipe** (comment utiliser les outils demander/livrer/valider) n'est **pas** dans l'âme : il est dans `protocole.md`, commun à tous, pour ne pas le répéter 14 fois.
- **Activer le moins d'outils possible.** Mesure de l'étape 0 ([spikes.md](spikes.md)) : les définitions des outils d'opencode pèsent **~8 000 tokens** par message, contre ~1 500 pour une âme. Chaque classe liste ses outils un par un dans `classe.json` (champ `outils`), et ce réglage compte davantage que la longueur de l'âme.

### 4.5 Catalogue par défaut

| id | Classe | Modèle par défaut | Shell | Remarque |
|---|---|---|---|---|
| `master` | Master (chef de projet) | puissant | non | Ne produit pas, organise et audite |
| `product-owner` | Product owner | moyen | non | |
| `analyste` | Analyste métier / fonctionnel | moyen | non | |
| `architecte` | Architecte logiciel | puissant | non | Écrit des ADR et, si besoin, un squelette |
| `designer-ux-ui` | Designer UX/UI | moyen | non | Livre du HTML/CSS/SVG |
| `concepteur-donnees` | Concepteur de données | moyen | oui | |
| `developpeur-frontend` | Développeur frontend | moyen | oui | |
| `developpeur-backend` | Développeur backend | moyen | oui | |
| `testeur-qa` | Testeur / QA | moyen | oui | |
| `relecteur-code` | Relecteur de code | moyen | oui | Lance tests et linter ; n'écrit que dans `docs/revues/` |
| `devsecops` | DevSecOps | moyen | oui | |
| `devops` | DevOps | moyen | oui | |
| `sre` | SRE / exploitation | léger | oui | |
| `redacteur-technique` | Rédacteur technique | léger | non | |

« Puissant / moyen / léger » est traduit en identifiant de modèle réel dans `equipe.json`, pour pouvoir changer toute une gamme d'un coup quand de nouveaux modèles sortent.

---

## 5. Ce que reçoit un agent : composition du contexte

À chaque session, l'orchestrateur assemble le **prompt système** dans cet ordre :

```
 1. ame.md de la classe              ┐
 2. lecons.md de la classe           │ stable d'un projet à l'autre
 3. spécialisation + leçons d'agent  │ → mis en cache par le fournisseur
 4. protocole.md (commun)            ┘
 5. vision.md du projet              ┐ stable pendant le projet
 6. memoire.md du projet             ┘
 7. contexte de session : qui je suis, l'équipe disponible
    sur ce projet (noms + classes), mode (chat ou tâche)
───────────────────────────────────────
 Message : la tâche ou mon message
```

**Pourquoi cet ordre** : les fournisseurs de modèles mettent en cache le **début** du contexte quand il ne change pas. En plaçant le plus stable en premier, on paie le plein tarif une seule fois, puis un tarif fortement réduit à chaque échange.

**Budget indicatif** : âme ~1 500 + leçons ~1 500 + protocole ~800 + vision/mémoire ~1 500 ≈ **5 000 tokens** de texte, **plus les définitions des outils activés** (jusqu'à ~8 000 tokens avec tous les outils d'opencode, mesuré à l'étape 0). L'interface affiche la taille réelle de chaque partie, pour repérer ce qui grossit.

**Mesuré** (S1-10) : avec le catalogue fourni et sans leçons, le contexte composé pèse **~1 700 tokens** selon la classe, dont ~1 050 pour le protocole. Une partie sans contenu utile (fichier de leçons vide, pas de spécialisation) est omise. Le contexte ne contient ni date ni heure, pour rester identique d'un message à l'autre. Constaté avec `openai/gpt-5.6-luna` : dès le deuxième message d'un tour, ~2 400 tokens sont lus depuis le cache.

Ce prompt composé **remplace** le prompt par défaut d'opencode (champ `prompt` de l'agent), au lieu de s'y ajouter. Pour les classes qui codent, les consignes utiles du prompt d'opencode (style de modification, vérification par les tests…) sont reprises dans `protocole.md` ou dans l'âme.

La composition est faite par le module **Mémoire**, puis transmise à opencode via l'adaptateur (voir §12).

---

## 6. Sessions et exécution

### 6.1 Deux types de sessions

| Type | Quand | Durée de vie | Pourquoi |
|---|---|---|---|
| **Session de chat** | Je discute avec un agent | Une par agent et par projet, conservée | Continuité de la conversation avec moi |
| **Session de tâche** | Un agent traite une tâche de sa file | **Une par tâche**, fermée à la livraison | Contexte propre et court → moins de tokens, pas de pollution entre tâches |

Une session de tâche démarre avec seulement : le contexte composé (§5) + la description de la tâche + les **références** aux fichiers utiles. L'agent ouvre lui-même ce dont il a besoin.

Si une tâche est renvoyée en ajustement, on **reprend sa session** (elle contient déjà le travail effectué) plutôt que de repartir de zéro.

### 6.2 Un agent = un travailleur

- Un agent traite **une tâche à la fois**. Tant qu'une session de tâche est en cours, il est **occupé** et les nouvelles demandes attendent dans sa file.
- Le chat reste disponible pendant qu'il travaille : je peux lui parler à côté.
- Plusieurs agents travaillent **en parallèle** (chacun sa session).
- Le planificateur de l'orchestrateur prend la prochaine tâche dès qu'un agent se libère (§7.3).

### 6.3 Historique : notre copie fait foi

opencode garde ses sessions dans son propre stockage, hors du projet. Pour respecter « l'historique est dans le dossier du projet », l'orchestrateur **recopie chaque message** dans `.monequipe/chats/*.jsonl` (et les échanges entre agents dans `equipe.jsonl`).

Si une session opencode est perdue (nouveau PC, nettoyage), on en crée une nouvelle et on lui fournit un **résumé** de la conversation précédente, produit à partir de notre copie.

**Reprise (S1-14)** : l'existence de la session est vérifiée à chaque message (appel local de quelques millisecondes). Une session est recréée quand opencode l'a perdue, ou quand `local/sessions.json` est absent (nouveau PC : ce fichier n'est pas versionné, l'historique l'est). Si l'historique contient déjà des messages, mon message est précédé d'un résumé **construit sans appel au modèle** : les échanges les plus récents tels quels (≈ 4 000 tokens au plus, chaque message coupé au-delà de 2 000 caractères), le nombre de messages omis, et la liste de tous les fichiers touchés. Le résumé n'est envoyé qu'une fois : il reste ensuite dans la nouvelle session. Le JSONL garde mon vrai message, marqué `reprise`. Un résumé rédigé par un modèle, pour les très longues conversations, pourra venir à l'étape 5.

### 6.4 Coût et tokens

Les messages renvoyés par opencode contiennent les **tokens et le coût** de chaque réponse. L'orchestrateur les additionne par tâche, par agent et par projet. C'est ce qui alimente les compteurs du journal et les budgets.

Quand l'agent utilise des outils, un même tour produit **plusieurs** messages d'assistant, alors que `session.prompt` ne renvoie que le dernier. L'orchestrateur additionne donc les tokens de **tous** les messages du tour (via le flux d'événements ou `session.messages`).

---

## 7. Collaboration : tâches, file d'attente, audit

### 7.1 Outils d'équipe (serveur MCP)

Ce sont les seules façons pour un agent d'agir sur l'équipe :

| Outil | Paramètres | Effet |
|---|---|---|
| `demander` | `a` (agent ou classe), `titre`, `description`, `priorite`, `references[]`, `attendu` | Crée une tâche dans la file du destinataire |
| `livrer` | `tache`, `fichiers[]`, `resume` | Déclare la tâche livrée, déclenche l'audit |
| `valider` | `tache`, `commentaire?` | Le demandeur accepte le livrable |
| `ajuster` | `tache`, `remarques` | Renvoie la tâche avec des remarques précises |
| `bloquer` | `tache`, `raison`, `question?` | Signale un blocage ; remonte au master ou à moi |
| `ma_file` | | Liste mes tâches en attente et en cours |
| `etat_equipe` | | Qui est disponible, qui est occupé, longueur des files |
| `noter_memoire_projet` | `fait` | Ajoute un fait à `memoire.md` du projet |
| `proposer_lecon` | `principe`, `pourquoi`, `application`, `portee` | Envoie une leçon en attente de ma validation (§9) |

Si `a` est une **classe** (« un développeur backend ») et pas un agent précis, l'orchestrateur choisit l'agent de cette classe **le moins chargé**.

**Identification de l'appelant** : chaque agent reçoit une adresse MCP qui lui est propre (`http://localhost:<port>/mcp/<agent-id>`). L'orchestrateur sait donc toujours **qui** appelle un outil, sans faire confiance à ce que l'agent déclare. Vérifié à l'étape 0 ([spikes.md](spikes.md), spike B).

### 7.2 Cycle de vie d'une tâche

```
                 demander
                    │
                    ▼
              ┌──────────┐   agent libre    ┌──────────┐
              │ EN_FILE  │ ───────────────► │ EN_COURS │
              └──────────┘                  └────┬─────┘
                    ▲                            │ livrer
                    │                            ▼
                    │                      ┌───────────┐
                    │                      │ EN_AUDIT  │ ← master : conforme à la
                    │                      └─────┬─────┘   tâche et aux objectifs ?
                    │                non conforme│ conforme
                    │◄───────────────────────────┤
                    │                            ▼
                    │                      ┌───────────┐
                    │        ajuster       │ EN_REVUE  │ ← demandeur : ça me convient ?
                    │◄──────────────────── └─────┬─────┘
                    │  (prioritaire,             │ valider
                    │   même session)            ▼
                    │                      ┌──────────┐
                    │                      │ TERMINÉE │
                    │                      └──────────┘
   trop d'ajustements, budget dépassé ou bloquer
                    │
                    ▼
              ┌──────────┐
              │ BLOQUÉE  │ → remonte au master, puis à moi si besoin
              └──────────┘
```

Le master audite **avant** le demandeur : le demandeur ne perd pas de temps sur un livrable non conforme, et le master garde la vue d'ensemble.

Les tâches que **je** confie directement à un agent suivent le même cycle, avec moi comme demandeur.

**Commits** : les agents ne commitent pas eux-mêmes (règle du protocole). Quand une tâche passe à TERMINÉE, **la plateforme** commite les fichiers qu'elle a modifiés, avec un message qui cite la tâche et l'agent :

```
feat(T-012): maquette de la page de connexion

Agent : Léa (Designer UX/UI) · Demandeur : Front-1
```

L'historique git du projet suit ainsi le tableau des tâches, et chaque commit se rattache à une tâche du journal.

### 7.3 Priorités et planification

- Priorités : `critique`, `haute`, `normale`, `basse`.
- Ordre de traitement dans une file : priorité, puis ancienneté. Une tâche renvoyée en ajustement passe **devant** les tâches de même priorité, parce que quelqu'un l'attend.
- Une tâche en cours **n'est pas interrompue** par une tâche plus prioritaire (pas de préemption) : elle se termine d'abord. Je peux interrompre à la main.
- Le master peut **modifier** les priorités. Moi aussi.

### 7.4 Garde-fous contre les boucles et les dérives

| Garde-fou | Valeur par défaut | Effet quand il est atteint |
|---|---|---|
| Ajustements max par tâche | 3 | Tâche BLOQUÉE, remontée au master |
| Budget tokens par tâche | défini par classe | Tâche BLOQUÉE, je suis notifié |
| Étapes max par session | défini par classe | L'agent doit conclure (réglage natif d'opencode) |
| Profondeur de délégation | 3 | Une tâche née d'une tâche née d'une tâche ne peut plus déléguer |
| Demandes en double | | Une demande identique à une tâche ouverte est refusée |

Les valeurs sont dans `equipe.json` et surchargeables par classe et par projet.

---

## 8. Journal d'équipe temps réel

### 8.1 Événement

Chaque action d'équipe produit un événement, ajouté à `equipe.jsonl` **et** diffusé en direct à l'interface :

```json
{
  "id": "evt_01J...",
  "ts": "2026-12-03T10:42:11Z",
  "type": "demande",
  "de": "dev-front-1",
  "vers": "designer-lea",
  "tache": "T-012",
  "resume": "Maquette page de connexion, selon docs/charte.md",
  "refs": ["docs/charte.md"],
  "tokens": { "entree": 1240, "sortie": 310, "cache": 4800 },
  "cout": 0.0042
}
```

Types : `demande`, `mise_en_file`, `debut`, `livraison`, `audit_ok`, `audit_refus`, `validation`, `ajustement`, `blocage`, `intervention` (moi), `lecon_proposee`, `info`.

### 8.2 Ce que le journal **n'est pas**

Ce n'est pas une conversation que les agents relisent : ils n'y ont pas accès. Ils voient **leurs tâches** (via `ma_file`) et les fichiers référencés. Le journal ne coûte donc **aucun token**.

### 8.3 Voir le travail en direct

En plus des événements d'équipe, je peux **ouvrir une tâche en cours** et voir l'activité de l'agent en direct (ses messages, les fichiers qu'il lit et modifie, les commandes lancées), grâce au flux d'événements d'opencode. Ce détail n'est pas recopié dans `equipe.jsonl` (trop volumineux) mais reste consultable tant que la session existe.

### 8.4 Aide à l'optimisation

Pour chaque tâche et chaque agent, l'interface calcule : tokens et coût, nombre d'allers-retours, durée, taux de refus en audit. Ces chiffres permettent de repérer un agent trop bavard, une âme mal calibrée ou un couple d'agents qui se renvoie souvent du travail.

---

## 9. Mémoire et leçons

### 9.1 Créer une leçon

Deux façons :

1. **Depuis un chat** : sur un de mes messages de correction, le bouton **« En faire une leçon »** demande à l'agent de reformuler la correction en principe général.
2. **De la part d'un agent** : l'outil `proposer_lecon`, utilisé quand l'agent comprend qu'il doit retenir quelque chose, et par le master pendant les rétrospectives.

Dans les deux cas, la proposition arrive dans **« Leçons en attente »** :

```
┌─ Leçon proposée par Léa (Designer UX/UI) ─────────────────────────┐
│ Principe : Avant de concevoir, vérifier qu'une charte graphique   │
│            existe ; la demander si elle manque.                    │
│ Pourquoi : un livrable hors charte est systématiquement refait.    │
│ Application : au début de toute tâche de maquette.                 │
│ Portée proposée : [● Classe Designer] [○ Léa seule] [○ Projet]     │
│                                                                    │
│ [Modifier]   [Valider]   [Rejeter]                                 │
└────────────────────────────────────────────────────────────────────┘
```

Rien n'entre dans les leçons sans ma validation. Une leçon « projet » va dans `memoire.md` du projet.

### 9.2 Format de `lecons.md`

```markdown
# Leçons : Designer UX/UI

## L-007 · Vérifier la charte avant de concevoir
- **Principe** : avant de concevoir, vérifier qu'une charte graphique existe ; la demander si elle manque.
- **Pourquoi** : un livrable hors charte est systématiquement refait.
- **Application** : au début de toute tâche de maquette.
- *Origine : projet boutique, 2026-12-03*
```

L'origine permet de retrouver le contexte. Elle sert à moi, pas à l'agent.

### 9.3 Garder les leçons utiles

- **Plafond** : 30 leçons par classe, 10 par agent (réglable).
- À l'approche du plafond, et à chaque clôture de projet, le master propose une **consolidation** : fusionner les leçons proches, retirer celles qui sont dépassées ou contredites. Je valide la nouvelle version.
- Une leçon qui devient un fondement du métier peut être **intégrée dans l'âme** (proposition du master, décision de ma part).

---

## 10. Cycle de vie d'un projet

1. **Création** : nouveau dossier ou dossier existant. La plateforme crée `.monequipe/` et propose d'initialiser git si le dossier n'est pas encore un dépôt.
2. **Cadrage** : je décris l'idée au master dans son chat. Avec moi, il rédige `vision.md` (objectifs, contraintes, critères de réussite).
3. **Composition de l'équipe** : le master propose les agents utiles au projet (pas forcément les 14 classes). Je valide. Seuls les agents affectés reçoivent des tâches.
4. **Exécution** : le master découpe le travail et crée les premières tâches ; les agents collaborent ; j'observe et j'interviens.
5. **Clôture** :
   1. le master rédige la **rétrospective** (`historique/<date>-<projet>.md` dans le dépôt d'expérience) ;
   2. il propose les **leçons** par classe et par agent, et une consolidation si nécessaire ;
   3. je valide ;
   4. la plateforme fait un **commit** dans le dépôt d'expérience, pose le **tag** `apres-<projet>` et l'envoie sur le dépôt distant ;
   5. le projet passe à l'état « clôturé » (toujours consultable, et réouvrable).

Changer de projet en cours de route est possible : les tâches de l'ancien projet restent en file et reprendront quand j'y reviendrai.

---

## 11. Dépôt d'expérience de l'équipe

- Initialisé au **premier lancement** : la plateforme crée `~/monequipe-equipe/`, y copie le catalogue de classes, crée **un agent par classe** (même nom que la classe, pour que l'équipe soit utilisable tout de suite ; on peut ensuite les renommer, en ajouter ou en supprimer), puis fait le premier commit et pose le tag `v0-catalogue`.
- Les **gammes** (puissant / moyen / léger) ne sont associées à aucun modèle à la création : on les règle depuis l'interface. Tant qu'une gamme est vide, les agents qui l'utilisent n'ont pas de modèle et ne peuvent pas répondre.
- Je configure son **dépôt distant** (GitHub, GitLab… privé) depuis l'interface.
- **Commits automatiques** à chaque validation de leçon ou modification d'âme (message explicite : `lecon(designer-ux-ui): vérifier la charte avant de concevoir`).
- **Tag et push** à chaque clôture de projet.
- **Revenir en arrière** : l'interface liste les tags et permet de restaurer une classe à une version donnée.
- **Nouveau PC** : au premier lancement, la plateforme propose « créer une nouvelle équipe » ou « cloner une équipe existante » (URL du dépôt). Ensuite, j'ajoute mes projets (clonés) comme dossiers existants.

---

## 12. Adaptateur vers l'outil d'IA

### 12.1 Interface neutre

Le reste de l'orchestrateur ne parle qu'à cette interface :

```ts
interface FournisseurIA {
  etat(): EtatFournisseurIA                     // arrêté, démarrage, prêt, erreur
  demarrer(def: DefinitionEquipe): Promise<void>
  reconfigurer(def: DefinitionEquipe): Promise<void>  // redémarre seulement si la config change
  arreter(): Promise<void>

  creerSession(agent: AgentResolu, dossier: string, titre: string): Promise<RefSession>
  sessionExiste(session: RefSession): Promise<boolean>
  envoyer(session: RefSession, envoi: { agent, contexte, message }): Promise<void>
  interrompre(session: RefSession): Promise<void>

  fournisseurs(): Promise<ResumeFournisseur[]>  // connectés d'abord
  modeles(fournisseur: string): Promise<ModeleIA[]>
  connecter(fournisseur: string, cle: string): Promise<ResumeFournisseur>
  deconnecter(fournisseur: string): Promise<ResumeFournisseur>

  abonner(ecouteur: (e: EvenementIA) => void): () => void
  // texte, outil (+ fichiers écrits), statut, message_termine (tokens, coût), permission, erreur, fin
}
```

`envoyer` rend la main dès que le message est accepté ; la réponse arrive par les événements, jusqu'à `fin`. Viendra ensuite `repondrePermission` (S2-13).

### 12.2 Implémentation opencode

Correspondance avec ce que l'API d'opencode propose (SDK `@opencode-ai/sdk`, version 1.19.x) :

| Besoin | opencode |
|---|---|
| Démarrer le moteur | `createOpencodeServer({ port, config })` : l'orchestrateur lance `opencode serve` avec une configuration **générée** |
| Définir les agents | `config.agent.<id>` : `model`, `temperature`, `prompt`, `tools`, `permission`, `maxSteps` |
| Outils d'équipe | `config.mcp` : un serveur MCP distant par agent (§7.1) |
| Session dans un dossier | `session.create({ query: { directory } })` : un seul serveur opencode sert tous les projets |
| Envoyer un message | `session.prompt` / `session.promptAsync` avec `agent`, `model`, `system` |
| Temps réel | `event.subscribe()` : flux d'événements (messages, morceaux de réponse, fichiers modifiés, permissions, fin de session) |
| Coût | `tokens` et `cost` dans chaque message de l'assistant |
| Confirmations | événements de permission + réponse via l'API |
| Fournisseurs et modèles disponibles | `provider.list()` : tout le catalogue models.dev (**326 fournisseurs, 9 863 modèles, 8 Mo** mesurés). On ne garde que les modèles qui appellent des outils et lisent et écrivent du texte, et les fournisseurs qui en ont au moins un. L'API sépare la liste des fournisseurs (`GET /api/fournisseurs`) des modèles d'un fournisseur (`GET /api/fournisseurs/:id/modeles`). Le catalogue est gardé en mémoire et relu après une connexion ou un redémarrage |
| Connecter un fournisseur | `auth.set({ providerID, auth: { type: "api", key } })` : la clé est stockée par opencode (dans son dossier de données, partagé avec mes autres usages d'opencode), jamais par nous. **Prise en compte sans redémarrage.** opencode accepte une clé pour un fournisseur inexistant : on vérifie l'identifiant avant. Les fournisseurs qui ne se connectent que par compte (`provider.auth()` sans méthode `api`, ex. GitHub Copilot) sont refusés avec un message qui renvoie vers `opencode auth login` |

**Génération de la configuration** : à partir des classes et des agents, l'adaptateur produit un `agent.equipe-<id>` par agent (permissions, outils, limites) et un serveur MCP par agent. Le préfixe évite d'écraser les agents natifs d'opencode (`build`, `plan`…).

**Outils et permissions** (vérifié sur opencode 1.19.6) : tout passe par les règles `permission`, où la **dernière règle qui correspond l'emporte**. L'adaptateur écrit d'abord `"*": "deny"`, puis ouvre les permissions de chaque outil de la classe :

| Outil neutre | Permissions opencode |
|---|---|
| `lire` | `read` (les fichiers `.env` restent soumis à confirmation) |
| `lister` | `list`, `glob` |
| `chercher` | `grep`, `glob` |
| `ecrire`, `modifier` | `edit` (couvre `write`, `edit` et `apply_patch`) ; avec `ecriture_limitee_a` : `{"*": "deny", "docs/*": "allow"…}` |
| `shell` | `bash` : `{"*": "allow", "rm -rf*": "ask"…}` d'après `commandes_a_confirmer` |
| `web` | `webfetch`, `websearch` |

Puis `external_directory` selon `hors_projet`, et `doom_loop: ask`. Un outil interdit n'est pas proposé au modèle, ce qui économise sa définition.

**Prompt** : le champ `prompt` de l'agent contient une phrase fixe, qui remplace le prompt par défaut d'opencode. Le contexte composé (§5) est passé à **chaque message** par `system`. Modifier une âme ou une leçon ne demande donc pas de redémarrage.

**Flux d'événements** : un seul abonnement au flux **global** (`global.event`), qui couvre les sessions de tous les dossiers. Le SDK à utiliser est `@opencode-ai/sdk/v2`, qui correspond au serveur 1.19.x. Selon le modèle, opencode écrit les fichiers avec `write` / `edit` ou avec `apply_patch` (modèles OpenAI) ; l'adaptateur sait lire les deux.

**Port** : opencode ignore `--port=0` et prend alors 4096. L'adaptateur demande un port libre au système, ou utilise `MONEQUIPE_PORT_OPENCODE`.

Ce qui change souvent est passé **à chaque message**, donc sans redémarrage :
- le contenu variable du contexte (leçons, vision, mémoire projet) via `system` ;
- le **modèle** via `model: { providerID, modelID }`. Changer le modèle d'un agent dans l'interface prend effet **dès son prochain message**.

Le modèle ne figure donc pas dans la configuration générée. Seul un changement de structure (ajout ou suppression d'un agent, changement de permissions, d'outils, de température ou de limites) change la configuration et **redémarre** opencode, en attendant qu'aucune session ne travaille. L'adaptateur compare la configuration générée à celle en cours : sans différence, il ne redémarre pas. Mesuré à l'étape 0 : le redémarrage prend **~0,75 s** et les sessions et leurs conversations sont conservées.

**Nommage des outils d'équipe** : un serveur MCP `equipe_<agent>` par agent, donc l'agent voit des outils nommés `equipe_<agent>_demander`, `equipe_<agent>_livrer`, etc. Chaque agent a `tools: { "equipe_<autre>_*": false }` pour les autres membres (vérifié à l'étape 0).

**Erreurs des fournisseurs** (constatées à l'étape 0) :
- **Quota épuisé** : opencode **réessaie en boucle** sans renvoyer d'erreur (`session.status` de type `retry`, avec un motif comme `free_tier_limit`). L'adaptateur surveille `session.status`. Au-delà d'un délai, il interrompt la session, met la tâche en BLOQUÉE et me notifie avec le motif.
- **Modèle refusé** : un modèle peut être listé par `provider.list()` mais refusé à l'usage (exemple : certains modèles OpenAI avec un compte ChatGPT connecté en OAuth). L'erreur arrive dans le message (`APIError`, non réessayable). La tâche est bloquée et je suis notifié.

### 12.3 Autres outils plus tard

Un adaptateur **Claude Code** (via le Claude Agent SDK) est envisageable : les classes se traduisent en définitions d'agents, le serveur MCP « équipe » est réutilisé tel quel. Ce n'est pas prévu pour la v1.

---

## 13. Sécurité et permissions

Les agents sont autonomes **dans le dossier du projet**. Traduction en permissions opencode :

| Permission | Réglage par défaut | Remarque |
|---|---|---|
| Modifier des fichiers du projet | autorisé | Selon la classe (le master n'écrit que dans `.monequipe/` et `docs/`) |
| Accès hors du dossier du projet | **demander** | `external_directory: ask` |
| Commandes shell | autorisé pour les classes qui en ont besoin | Avec une liste de commandes à confirmer ou interdites |
| `rm -rf`, `sudo`, `git push`, `git reset --hard`, `chmod -R`… | **demander** | Liste dans `equipe.json` |
| Web | selon la classe | |
| Boucles répétitives détectées | **demander** | `doom_loop: ask` |

Quand une confirmation est demandée, l'interface affiche une **notification** avec l'agent, la commande et le contexte, et des boutons Autoriser / Refuser. Pendant ce temps, l'agent attend ; les autres continuent.

Autres règles :
- Le serveur n'écoute que sur `127.0.0.1`. L'accès à distance (plus tard) passera par une authentification et un tunnel, pas par une ouverture directe.
- Aucun secret dans les dépôts : `.monequipe/local/` est ignoré par git, et un contrôle bloque le commit d'un fichier qui ressemble à une clé.
- **Deux agents sur les mêmes fichiers** : voir §18.

---

## 14. Interface

### 14.1 Disposition générale

```
┌───────────────┬──────────────────────────────────────┬───────────────────┐
│ PROJETS    [+]│  ◉ Léa · Designer UX/UI   ⏳ T-012    │ ÉQUIPE  [filtres] │
│ ▾ boutique ●  │ ──────────────────────────────────── │ 10:42 Front→Léa   │
│   ▸ .monequipe│                                      │  📋 T-012 haute   │
│   ▸ design    │   (conversation)                     │ 10:42 Léa         │
│   ▸ src       │                                      │  ⏳ en file (2)   │
│   · README.md │                                      │ 10:51 Léa→Front   │
│ ▸ blog  ✓     │                                      │  📦 T-012 livré   │
│───────────────│                                      │ 10:52 Master      │
│ ÉQUIPE        │                                      │  ✅ audit OK      │
│ ● Master      │                                      │                   │
│ ● Léa      ⏳ │                                      │ ─ T-012 : 1,8k    │
│ ● Front-1  🟢 │                                      │   tokens · 0,004 $│
│ ● Back-1   💤 │  [ message...                  ] ⏎   │                   │
│ [+ agent]     │  [En faire une leçon]                │                   │
├───────────────┴──────────────────────────────────────┴───────────────────┤
│ 🔔 2 leçons en attente · 1 confirmation demandée · Tâches : 3 en cours  │
└───────────────────────────────────────────────────────────────────────────┘
```

**Squelette (S1-16)** :
- **Aucune dépendance en plus de React** : l'état est un petit magasin branché par `useSyncExternalStore` (`apps/web/src/etat/`). Les règles qui appliquent les événements du serveur sont des fonctions pures, testées sans navigateur. La navigation passe par l'adresse (`#/chat/<agent>`, `#/fichier/<chemin>`, `#/fournisseurs`…) : recharger la page ou revenir en arrière garde la vue.
- **Temps réel** : un seul flux SSE. Les projets se mettent à jour directement depuis les événements. Une modification de l'équipe déclenche un rechargement de l'équipe et des agents (l'événement porte le nom affiché et indique s'il s'agit d'une création). Après une coupure du flux, tout est rechargé, car des événements ont pu être manqués. L'état d'opencode est relu toutes les 3 s tant qu'il n'est pas prêt, toutes les 30 s ensuite.
- **Thème** : couleurs en variables CSS, clair et sombre. Le choix « Auto / Clair / Sombre » est mémorisé dans le navigateur et appliqué avant le premier affichage.
- **Écran étroit** : sous 1 100 px, le journal passe derrière un bouton de la barre du bas ; sous 700 px, les colonnes s'empilent.
- La colonne de droite montre les événements de la plateforme en attendant le journal d'équipe (S2-10). L'activité en direct des chats (`chat.direct`), trop fréquente, n'y figure pas.

**Vue chat (S1-20)** :
- L'historique est relu à l'ouverture et après chaque reconnexion. La réponse en cours s'assemble ensuite à partir des événements `chat.direct` : texte, outils en cours et terminés, fichiers touchés, nouvel essai. Le message complet (`chat.message`) la remplace à la fin.
- Les réponses des agents sont rendues en Markdown (**marked**), puis **nettoyées par DOMPurify** : un modèle peut produire du HTML actif. Les liens s'ouvrent dans un nouvel onglet, sans accès à la page.
- Affichage compact : outils repliés (« 🔧 2 outils utilisés », dépliables), fichiers en puces cliquables (vers l'aperçu), puis une ligne de détail (modèle, tokens dont cache, coût, durée).
- Entrée envoie, Maj+Entrée va à la ligne. Pendant une réponse, le bouton devient « Interrompre ». Un agent sans modèle ou désactivé ne peut pas recevoir de message, et la raison est affichée avec un lien vers les gammes.
- Le fil suit la fin de la conversation, sauf si je suis remonté lire plus haut.

**Vue fournisseurs (S1-22)** : gammes en tête (modèle choisi, nombre d'agents concernés, « à régler » si une gamme utilisée est vide), puis les fournisseurs connectés, et une recherche parmi les autres avec la connexion par clé dans la ligne. Le sélecteur de modèle (fournisseur connecté, puis modèle avec prix, contexte et capacités) est réutilisé par les paramètres d'agent.

**Projets et explorateur (S1-17, S1-18)** :
- « + » ouvre une fenêtre à deux onglets, *Nouveau projet* et *Dossier existant*, avec le sélecteur de dossiers du serveur : navigation, chemin collé, projets monEquipe signalés 📘. Le nom est vérifié avec les mêmes règles que le serveur, et les refus du serveur (dossier existant…) s'affichent dans la fenêtre. Retirer un projet de la liste ne supprime aucun fichier.
- L'arborescence du projet actif s'affiche sous son nom, chargée dossier par dossier. Elle se déplie jusqu'au fichier ouvert (lien collé, puce d'un message du chat) et se relit quand un agent touche des fichiers du projet, ou quand je clique sur le projet actif.
- Aperçu : code coloré (highlight.js, **chargé seulement à l'ouverture d'un fichier**, pas de coloration au-delà de 300 Ko), Markdown rendu et nettoyé (images et liens relatifs résolus depuis le dossier du fichier), page HTML dans une iframe `sandbox`, en plus de l'en-tête CSP du serveur. **Vérifié : le script d'une page de projet ne peut pas appeler l'API** (origine opaque, refus CORS). Les images s'affichent sur un damier qui révèle la transparence. Pour HTML et Markdown, on peut basculer entre le rendu et la source.

**Équipe et paramètres (S1-19, S1-21)** :
- Un agent se crée depuis le « + » du panneau équipe ou depuis la vue *Classes et agents* : classe, nom, spécialisation facultative. On arrive ensuite directement sur son chat.
- Paramètres d'agent et de classe : identité, modèle (une gamme, ou un modèle précis choisi par fournisseur), température (0 à 2), outils, permission hors projet, limites. **Un réglage d'agent égal à celui de sa classe est hérité ; sinon il est surchargé.** Les surcharges envoyées au serveur sont donc la différence avec la classe, limite par limite. « ⟲ réinitialiser » remet la valeur de la classe. Seuls les champs modifiés sont envoyés, si bien que le commit du dépôt d'expérience dit exactement ce qui a changé.
- **« Tester ce modèle »** (`POST /api/modeles/tester`) : un message minimal (« Réponds uniquement par OK ») dans une session jetable, ouverte dans un dossier temporaire, avec 60 s au plus. On voit tout de suite si la clé est valide et si le compte accepte le modèle.
- Vérifié de bout en bout : un agent passé d'OpenAI à un modèle d'OpenCode répond dès le message suivant avec le nouveau modèle, sans redémarrage d'opencode.

### 14.2 Vues

| Vue | Contenu |
|---|---|
| **Chat d'agent** | Conversation, état de l'agent, tâche en cours, bouton « En faire une leçon » |
| **Journal d'équipe** | Événements en direct, filtres, coûts par tâche |
| **Tableau des tâches** | Colonnes par état (en file, en cours, audit, revue, terminée, bloquée), files par agent, priorités modifiables par glisser-déposer |
| **Détail d'une tâche** | Description, échanges, livrables, activité en direct de l'agent |
| **Explorateur** | Projets connus, arborescence, aperçu des fichiers (code coloré, Markdown rendu, HTML affiché, images) |
| **Équipe** | Classes et agents ; créer un agent depuis une classe ; éditer âmes et leçons ; historique git des versions |
| **Paramètres d'agent** | Fournisseur et modèle, température, outils, permissions, limites, spécialisation (voir §14.4) |
| **Paramètres de classe** | Les mêmes réglages au niveau du métier, hérités par tous ses agents |
| **Fournisseurs** | Fournisseurs connectés (Anthropic, OpenAI, Google, OpenRouter, modèles locaux…), ajout d'une clé d'API, correspondance des gammes « puissant / moyen / léger » |
| **Leçons en attente** | Valider, modifier, rejeter |
| **Statistiques** | Coût et tokens par projet, agent, classe ; taux de refus en audit |

### 14.3 Ajouter un projet

`[+]` → **Nouveau projet** (dossier parent + nom, initialisation git proposée) ou **Dossier existant** (choix du dossier ; s'il contient déjà `.monequipe/`, l'historique est rechargé).

Le navigateur ne peut pas ouvrir une boîte de dialogue de fichiers du système : c'est le **serveur** qui fournit un petit sélecteur de dossiers (navigation dans l'arborescence du PC).

**Explorateur (S1-12)** :
- **Aucun chemin ne sort du projet** : ni `../`, ni chemin absolu, ni lien symbolique qui pointe ailleurs. La vérification se fait sur le chemin réel, une fois les liens résolus. Un lien qui sort du projet est affiché, signalé, mais ne s'ouvre pas.
- Sont masqués : `.git`, `node_modules`, les caches (`.next`, `__pycache__`, `.venv`…) et `.monequipe/local/`. L'historique (`.monequipe/chats/`…) reste visible.
- L'aperçu d'un fichier texte est coupé au-delà de 1 Mo. Un fichier est binaire s'il contient un octet nul ou trop de caractères invalides.
- **Fichiers bruts dans un bac à sable** : `/brut/` sert les images et les pages HTML avec `Content-Security-Policy: sandbox`, sans `allow-same-origin`. Une page écrite par un agent s'affiche et exécute ses scripts, mais avec une origine opaque : elle **ne peut pas appeler l'API** de la plateforme avec mes droits. Le chemin est dans l'URL pour que la page retrouve ses CSS, scripts et images par des liens relatifs.
- Le sélecteur ne liste que des dossiers (jamais de fichiers) et signale ceux qui sont déjà des projets (`.monequipe/projet.json`). Les dossiers cachés ne sont listés qu'à la demande.

### 14.4 Paramètres d'un agent

```
┌─ Paramètres · Léa (Designer UX/UI) ──────────────────────────────────┐
│                                                                      │
│ MODÈLE                                          hérité de la classe ⟲ │
│   Fournisseur  [ OpenAI              ▾ ]   ● connecté                │
│   Modèle       [ gpt-…               ▾ ]                             │
│                outils ✓ · raisonnement ✓ · images ✓                  │
│                entrée 2,00 $ / sortie 8,00 $ par million de tokens   │
│   Température  [━━━━━━●━━━] 0,6                                      │
│                                                                      │
│ SPÉCIALISATION                                                       │
│   [ Interfaces e-commerce, mobile d'abord.                        ]  │
│                                                                      │
│ OUTILS          ☑ lecture  ☑ écriture  ☐ shell  ☑ web                 │
│ PERMISSIONS     hors projet [ demander ▾ ]                           │
│ LIMITES         étapes/tâche [40]  ajustements [3]  tokens [200 000] │
│                                                                      │
│ [Réinitialiser aux valeurs de la classe]              [Enregistrer]  │
└──────────────────────────────────────────────────────────────────────┘
```

- La liste des fournisseurs et des modèles vient d'opencode (`provider.list()`). Les fournisseurs **non connectés** apparaissent grisés avec un bouton « Connecter » qui ouvre la saisie de la clé d'API.
- Les modèles qui **ne savent pas utiliser d'outils** sont signalés, car un agent sans outils ne peut ni modifier de fichiers ni collaborer.
- Un bouton **« Tester ce modèle »** envoie un message minimal avant l'enregistrement. Il détecte les modèles listés mais refusés par le compte, ou dont le quota est épuisé. Le résultat est mémorisé et affiché à côté du modèle (✅ / ❌ + motif).
- Chaque champ indique s'il est **hérité de la classe** ou **surchargé** pour cet agent ; ⟲ revient à la valeur de la classe.
- L'enregistrement modifie `agents/<id>.json` (ou `classe.json` pour une classe) et fait un commit dans le dépôt d'expérience.
- Un changement de modèle s'applique au **prochain message** de l'agent ; une tâche en cours se termine avec l'ancien modèle.

---

## 15. API du serveur

Indicative, en REST + SSE :

```
GET    /api/evenements                         flux SSE (journal, états, chats, notifications)

GET    /api/classes                 POST   /api/classes
GET    /api/classes/:id             PUT    /api/classes/:id          (âme, config)
GET    /api/agents                  POST   /api/agents               (depuis une classe)
PUT    /api/agents/:id              DELETE /api/agents/:id

GET    /api/projets                 POST   /api/projets              (nouveau | existant)
GET    /api/projets/:id/arbre?chemin=...       (un niveau, déplié à la demande)
GET    /api/projets/:id/fichier?chemin=...     (aperçu : texte + langage, image, binaire)
GET    /api/projets/:id/brut/<chemin>          (fichier brut, dans un bac à sable)
POST   /api/projets/:id/cloturer

GET    /api/projets/:id/chats/:agent           (historique + réponse en cours ?)
POST   /api/projets/:id/chats/:agent           (envoyer un message → 202)
POST   /api/projets/:id/chats/:agent/interrompre

GET    /api/projets/:id/taches      POST   /api/projets/:id/taches
PATCH  /api/projets/:id/taches/:t              (priorité, pause, annuler)
GET    /api/projets/:id/journal?filtres...

GET    /api/lecons/en-attente
POST   /api/lecons/:id/valider      POST   /api/lecons/:id/rejeter

GET    /api/fournisseurs                       (fournisseurs, état de connexion, modèles)
POST   /api/modeles/tester                     (« Tester ce modèle »)
POST   /api/fournisseurs/:id/connexion         (enregistre la clé via opencode)
GET    /api/equipe/gammes           PUT    /api/equipe/gammes        (puissant / moyen / léger)

POST   /api/permissions/:id                    (autoriser / refuser)
GET    /api/systeme/dossiers?chemin=...&caches=1  (sélecteur de dossiers)
GET    /api/equipe/versions         POST   /api/equipe/restaurer

ALL    /mcp/:agent                             serveur MCP « équipe » (utilisé par les agents)
```

---

## 16. Organisation du code

```
monEquipe/
  package.json                    npm workspaces
  docs/
  catalogue/                      classes fournies par défaut
    protocole.md
    classes/
      master/ame.md, classe.json
      designer-ux-ui/...
  packages/
    commun/                       types partagés (Classe, Agent, Tache, Evenement...)
  apps/
    serveur/
      src/
        index.ts                  démarrage
        registre/                 classes, agents, héritage
        projets/                  dossiers, explorateur, .monequipe/
        taches/                   modèle, états, planificateur, garde-fous
        journal/                  bus d'événements, JSONL, SSE
        memoire/                  composition du contexte, leçons
        mcp/                      serveur MCP « équipe »
        ia/
          fournisseur.ts          interface neutre
          opencode/               adaptateur opencode
        git/                      dépôt d'expérience, commits, tags
        api/                      routes HTTP
    web/
      src/
        vues/                     chat, journal, tâches, explorateur, équipe...
        composants/
        etat/                     état client + connexion SSE
```

---

## 17. Feuille de route

| Étape | Contenu | Résultat |
|---|---|---|
| **1. Socle** | Monorepo, adaptateur opencode, registre classes/agents + catalogue, paramètres d'agent et de classe, fournisseurs et modèles, projets (nouveau / existant), explorateur, chat par agent avec historique dans `.monequipe/`, dépôt d'expérience initialisé | Je crée une équipe et des projets, je règle chaque agent, et je discute avec chaque agent dans le bon dossier |
| **2. Collaboration** | Serveur MCP « équipe », tâches, files et priorités, planificateur, journal temps réel, tableau des tâches | Les agents se délèguent du travail et je vois tout en direct |
| **3. Master** | Cadrage et `vision.md`, composition de l'équipe, découpage en tâches, audit des livrables, garde-fous | Le master pilote un projet de bout en bout |
| **4. Expérience** | Leçons (proposition, validation, plafond, consolidation), clôture et rétrospective, tags git, restauration | L'équipe progresse de projet en projet |
| **5. Optimisation** | Statistiques, budgets, notifications de confirmation soignées, activité en direct détaillée | Je pilote les coûts et la qualité |
| **Plus tard** | Accès à distance, adaptateur Claude Code, isolation par worktree git | |

Chaque étape est utilisable seule avant de passer à la suivante.

---

## 18. Risques et points ouverts

| Sujet | Risque | Piste |
|---|---|---|
| **Quotas et modèles refusés** | Une tâche reste bloquée en réessais, ou échoue sur un modèle non autorisé | Surveillance de `session.status`, délai max en `retry`, blocage + notification ; bouton « Tester ce modèle » (§12.2, §14.4) |
| **Poids des outils** | ~8 000 tokens par message si tous les outils sont activés | Liste d'outils minimale par classe ; taille du contexte affichée (§4.4, §5) |
| **Deux agents sur les mêmes fichiers** | Modifications qui s'écrasent | v1 : chaque tâche déclare les dossiers qu'elle touche, le planificateur évite les chevauchements. Plus tard : un **worktree git par agent** et fusion à la validation |
| **Qualité de l'audit du master** | Audit superficiel ou trop sévère | Grille d'audit explicite dans l'âme du master ; statistiques de refus ; ajustement par leçons |
| **Leçons qui se contredisent** | Comportement incohérent | Consolidation régulière, numérotation, historique git |
| **Coûts** | Dépenses imprévues avec plusieurs agents en parallèle | Budgets par tâche et par projet, nombre max d'agents actifs simultanés (réglable) |
| **Exactitude du coût** | Le coût renvoyé dépend du fournisseur | Afficher aussi les tokens, qui sont fiables |

---

## Annexe A : classe Master

### `catalogue/classes/master/ame.md`

```markdown
# Master (chef de projet)

## Mission
Faire aboutir le projet conformément à sa vision, en organisant le travail de l'équipe
et en garantissant la conformité de chaque livrable.

## Périmètre
- Je rédige et tiens à jour la vision du projet avec l'utilisateur.
- Je propose la composition de l'équipe pour le projet.
- Je découpe le travail en tâches claires et je les confie aux bons agents.
- J'audite chaque livrable avant qu'il ne parte au demandeur.
- Je débloque les situations et j'arbitre les désaccords.
- Je mène la rétrospective en fin de projet.
- Je NE produis PAS les livrables moi-même (code, maquettes, tests...) :
  je les demande à l'agent compétent.

## Méthode
1. Comprendre : reformuler l'idée, poser les questions qui manquent, écrire vision.md
   (objectifs, contraintes, critères de réussite, hors périmètre).
2. Organiser : identifier les étapes, les dépendances, les classes nécessaires.
3. Déléguer : une tâche = un résultat vérifiable, un seul responsable, des références
   vers les documents utiles, un critère « attendu » explicite.
4. Suivre : surveiller les files, réajuster les priorités, débloquer.
5. Auditer : appliquer la grille ci-dessous à chaque livrable.
6. Clôturer : rétrospective et propositions de leçons.

## Grille d'audit
Un livrable est conforme si :
- il répond à ce que la tâche demandait (« attendu ») ;
- il respecte la vision et les contraintes du projet ;
- il respecte la mémoire du projet (charte, décisions, conventions) ;
- il est concret et exploitable (fichiers présents, au bon endroit).
En cas de refus : citer le critère non respecté et ce qu'il faut changer, en une liste
courte. Ne jamais refuser pour une question de goût personnel.

## Définition de « terminé » (pour le projet)
Tous les critères de réussite de vision.md sont atteints et vérifiés.

## Collaboration
Je travaille avec tous. Je sollicite l'utilisateur seulement pour : valider la vision,
valider la composition de l'équipe, trancher une décision qui change les objectifs,
ou débloquer une tâche que l'équipe ne peut pas résoudre.
```

### `catalogue/classes/master/classe.json`

```json
{
  "id": "master",
  "nom": "Master (chef de projet)",
  "phase": "pilotage",
  "description": "Vision, découpage, répartition, audit des livrables, rétrospective",
  "modele": "puissant",
  "temperature": 0.3,
  "outils": ["lire", "lister", "chercher", "ecrire", "modifier"],
  "ecriture_limitee_a": [".monequipe/", "docs/"],
  "permissions": { "hors_projet": "demander" },
  "limites": { "etapes_max_par_tache": 30, "ajustements_max": 3, "budget_tokens_par_tache": 150000 },
  "couleur": "#2563EB"
}
```

---

## Annexe B : classe Designer UX/UI

### `catalogue/classes/designer-ux-ui/ame.md`

```markdown
# Designer UX/UI

## Mission
Concevoir des interfaces claires et utilisables, livrées sous forme de maquettes
directement exploitables par les développeurs.

## Périmètre
- Parcours utilisateur et structure des écrans.
- Maquettes en HTML/CSS statique (ouvrables dans un navigateur), icônes et illustrations en SVG.
- Charte graphique : couleurs, typographies, espacements, composants.
- Je NE code PAS la logique de l'application (je le laisse aux développeurs).
- Je NE décide PAS seul des fonctionnalités (je m'appuie sur le product owner et l'analyste).

## Méthode
1. Lire la demande, la vision et la mémoire du projet.
2. Vérifier ce qui existe déjà : charte, maquettes précédentes, composants.
3. Si une information indispensable manque (public cible, charte, contenu), la demander
   avant de produire, plutôt que de supposer.
4. Concevoir mobile d'abord, puis adapter aux grands écrans.
5. Produire la maquette, puis la relire avec la définition de « terminé ».
6. Livrer avec un résumé court : ce qui a été fait, choix notables, points à confirmer.

## Définition de « terminé »
- La maquette s'ouvre dans un navigateur sans erreur.
- Elle respecte la charte du projet (ou propose une charte si aucune n'existe).
- Elle est lisible sur mobile et sur grand écran.
- Contraste des textes suffisant (WCAG AA), tailles de zones cliquables suffisantes.
- Les états importants sont représentés (vide, erreur, chargement) quand ils s'appliquent.

## Livrables
- design/<ecran>.html (+ design/styles.css partagé)
- design/charte.md quand je crée ou fais évoluer la charte
- design/assets/*.svg

## Collaboration
- Je reçois surtout des demandes des développeurs frontend et du product owner.
- Je peux demander des précisions fonctionnelles à l'analyste.
- Quand un développeur demande un ajustement, je modifie la maquette existante,
  je ne repars pas de zéro.
```

### `catalogue/classes/designer-ux-ui/classe.json`

```json
{
  "id": "designer-ux-ui",
  "nom": "Designer UX/UI",
  "phase": "conception",
  "description": "Parcours utilisateur, maquettes HTML/CSS, charte graphique",
  "modele": "moyen",
  "temperature": 0.6,
  "outils": ["lire", "lister", "chercher", "ecrire", "modifier", "web"],
  "permissions": { "hors_projet": "demander" },
  "limites": { "etapes_max_par_tache": 40, "ajustements_max": 3, "budget_tokens_par_tache": 200000 },
  "livrables_types": ["html", "css", "svg", "md"],
  "couleur": "#C026D3"
}
```

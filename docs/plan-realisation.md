# monEquipe : plan de réalisation

> Ce plan découpe la [feuille de route](conception.md#17-feuille-de-route) en tâches concrètes.
> Le suivi au jour le jour se fait dans [kanban.md](kanban.md).
> Références : [objectif-enrichi.md](objectif-enrichi.md) (le quoi) · [conception.md](conception.md) (le comment).

---

## Comment lire ce plan

- Chaque tâche a un **identifiant** (`P0-03`, `S1-11`…) repris dans le kanban.
- **Taille** : **S** = quelques heures · **M** = 1 à 2 jours · **L** = 3 jours ou plus. C'est une indication de complexité relative, pas un engagement de délai.
- **Dépend de** : tâches à terminer avant de commencer.
- **Fini quand** : le critère vérifiable qui permet de passer la tâche en « Fait ».
- Les étapes 0 à 2 sont détaillées. Les étapes 3 à 5 sont découpées plus grossièrement et seront affinées à la fin de l'étape 2, avec ce qu'on aura appris.

### Définition de « fait » (toutes tâches)

1. Le code compile sans erreur et le linter ne signale rien.
2. Les tests de la tâche passent (logique métier testée ; l'interface est vérifiée à la main).
3. Le critère « Fini quand » est vérifié.
4. Si la tâche modifie un choix de conception, `conception.md` est mis à jour.
5. Le travail est commité avec un message clair.

---

## Étape 0 : Préparation et levée des risques

**Objectif** : avoir un dépôt prêt à coder, et vérifier **avant de construire dessus** les trois hypothèses techniques marquées ⚠ dans la conception. Si l'une échoue, on adapte la conception maintenant plutôt qu'à l'étape 2.

| ID | Tâche | Taille | Dépend de | Fini quand |
|---|---|---|---|---|
| P0-01 | Initialiser git, `.gitignore`, `README.md` court (but, lancement, liens vers docs) | S | | Premier commit fait |
| P0-02 | Monorepo npm workspaces : `apps/serveur`, `apps/web`, `packages/commun` ; TypeScript strict ; linter et formateur (Biome) ; Vitest ; scripts `dev`, `build`, `test`, `lint` | M | P0-01 | `npm run dev` démarre un serveur et une page vides ; `npm test` passe |
| P0-03 | **Spike A : piloter opencode depuis Node.** Démarrer `opencode serve` depuis le code, créer une session dans un dossier donné, envoyer un message avec `system` et `model` imposés, recevoir le flux d'événements, lire tokens et coût, interrompre | M | P0-02 | Script de démonstration fonctionnel ; conclusions notées dans `docs/spikes.md` |
| P0-04 | **Spike B : un serveur MCP par agent.** Deux agents opencode, chacun avec son serveur MCP distant (`/mcp/<agent>`) et seulement ses propres outils ; vérifier que l'appel arrive au bon endroit | M | P0-03 | Deux agents appellent un outil `ping` et le serveur identifie correctement chacun ; sinon, solution de repli choisie et conception mise à jour |
| P0-05 | **Spike C : changement de configuration.** Régénérer la configuration et redémarrer opencode ; mesurer la durée ; vérifier que les sessions existantes sont reprises. Vérifier qu'un changement de modèle par message fonctionne sans redémarrage | S | P0-03 | Mesures et conclusions dans `docs/spikes.md` |

**Livrable de l'étape** : dépôt prêt, `docs/spikes.md`, conception ajustée si nécessaire.

---

## Étape 1 : Socle

**Objectif** : je crée mon équipe et mes projets, je règle chaque agent, et je discute avec chaque agent dans le bon dossier. L'historique est sauvegardé dans le projet.

### 1.A Fondations serveur

| ID | Tâche | Taille | Dépend de | Fini quand |
|---|---|---|---|---|
| S1-01 | Types partagés dans `packages/commun` : `Classe`, `Agent`, `AgentResolu`, `Projet`, `MessageChat`, `Evenement`, `Fournisseur`, `Modele` | S | P0-02 | Types utilisés par le serveur et l'interface |
| S1-02 | Configuration locale `~/.config/monequipe/local.json` : lecture, écriture, valeurs par défaut | S | S1-01 | Testé |
| S1-03 | Bus d'événements interne + route SSE `/api/evenements` | S | P0-02 | Un événement émis côté serveur arrive dans le navigateur |

### 1.B Équipe : classes, agents, dépôt d'expérience

| ID | Tâche | Taille | Dépend de | Fini quand |
|---|---|---|---|---|
| S1-04 | Rédiger le catalogue : `protocole.md` + les 14 classes (`ame.md` + `classe.json`) sur le modèle des annexes de la conception | M | | 14 classes relues et validées par moi |
| S1-05 | Dépôt d'expérience : créer (copie du catalogue, commit `v0-catalogue`) ou cloner depuis une URL ; module git (commit, tag, push) | M | S1-02, S1-04 | Création et clonage testés sur un dossier temporaire |
| S1-06 | Registre : chargement des classes et agents, **résolution de l'héritage** (classe + surcharges → `AgentResolu`), gammes de modèles | M | S1-05 | Tests couvrant héritage, surcharges, réinitialisation |
| S1-07 | CRUD classes et agents (créer un agent depuis une classe, modifier, supprimer) avec commit automatique | M | S1-06 | Testé ; chaque modification produit un commit lisible |

### 1.C Moteur d'IA

| ID | Tâche | Taille | Dépend de | Fini quand |
|---|---|---|---|---|
| S1-08 | Interface `FournisseurIA` + adaptateur opencode : démarrage depuis l'orchestrateur, configuration générée, sessions par dossier, envoi avec `system` et `model`, flux d'événements normalisés, interruption | L | P0-03, P0-05, S1-06 | Tests d'intégration contre un vrai `opencode serve` |
| S1-09 | Fournisseurs : lister fournisseurs et modèles (capacités, prix, état de connexion), enregistrer une clé d'API | S | S1-08 | Je connecte un fournisseur depuis l'API et ses modèles apparaissent |
| S1-10 | Composition du contexte v1 : âme + leçons de classe + spécialisation + leçons d'agent + protocole + vision + mémoire projet, dans l'ordre de la conception ; taille de chaque partie mesurée | S | S1-06 | Testé avec des fichiers d'exemple |

### 1.D Projets et explorateur

| ID | Tâche | Taille | Dépend de | Fini quand |
|---|---|---|---|---|
| S1-11 | Projets : créer un nouveau dossier, ajouter un dossier existant (recharger son `.monequipe/` s'il existe), initialiser `.monequipe/` et son `.gitignore`, proposer `git init` | M | S1-02 | Testé sur dossiers temporaires |
| S1-12 | Explorateur côté serveur : arbre à la demande (ignore `.git`, `node_modules`…), lecture d'un fichier (taille max, détection du type), sélecteur de dossiers du PC, **protection contre les chemins qui sortent du projet** | M | S1-11 | Tests, y compris tentatives `../` |

### 1.E Chats

| ID | Tâche | Taille | Dépend de | Fini quand |
|---|---|---|---|---|
| S1-13 | Chat avec un agent : une session par agent et par projet, envoi d'un message, réponse diffusée en direct (SSE), copie dans `chats/<agent>.jsonl`, identifiants de session dans `local/sessions.json` | L | S1-03, S1-08, S1-10, S1-11 | Une conversation complète est rejouable depuis le JSONL |
| S1-14 | Reprise : si la session opencode n'existe plus, en créer une nouvelle et lui fournir un résumé de l'historique | M | S1-13 | Testé en supprimant la session côté opencode |
| S1-15 | Routes API de l'étape 1 (classes, agents, fournisseurs, gammes, projets, arbre, fichier, chats, dossiers système) | M | S1-07, S1-09, S1-12, S1-13 | Toutes les routes répondent, erreurs explicites |

### 1.F Interface

| ID | Tâche | Taille | Dépend de | Fini quand |
|---|---|---|---|---|
| S1-16 | Squelette web : disposition 3 colonnes + barre de notifications, client SSE, gestion d'état, thème clair/sombre | M | P0-02, S1-03 | Squelette navigable |
| S1-17 | Panneau projets : liste, nouveau projet, ajout d'un dossier existant (sélecteur de dossiers), projet actif | M | S1-15, S1-16 | Je crée et j'ajoute des projets depuis l'interface |
| S1-18 | Explorateur : arborescence du projet actif, aperçu des fichiers (code coloré, Markdown rendu, HTML affiché, images) | M | S1-17 | Je parcours un vrai projet |
| S1-19 | Panneau équipe : liste des agents avec état, création d'un agent depuis une classe (nom + spécialisation) | S | S1-15, S1-16 | Je crée un deuxième analyste en moins d'une minute |
| S1-20 | Vue chat : messages en direct, outils utilisés et fichiers touchés affichés de façon compacte, bouton interrompre, historique rechargé à l'ouverture | L | S1-13, S1-16 | Je discute avec un agent qui modifie un fichier du projet |
| S1-21 | **Paramètres d'agent et de classe** : fournisseur, modèle (capacités, prix), bouton « Tester ce modèle », température, outils, permissions, limites, spécialisation ; indication hérité / surchargé ; réinitialisation | M | S1-07, S1-09, S1-16 | Je passe un agent sur un autre fournisseur et son message suivant utilise le nouveau modèle |
| S1-22 | Vue fournisseurs : connectés / non connectés, saisie d'une clé, correspondance des gammes puissant / moyen / léger | S | S1-09, S1-16 | Je connecte un fournisseur et je change une gamme |
| S1-23 | Éditeur d'âme et de leçons (Markdown) pour une classe ou un agent, avec commit à l'enregistrement | S | S1-07, S1-16 | Modification visible dans l'historique git du dépôt d'expérience |

### 1.G Finalisation

| ID | Tâche | Taille | Dépend de | Fini quand |
|---|---|---|---|---|
| S1-24 | Lancement en une commande + **premier lancement** guidé : créer une équipe ou cloner une équipe existante | S | S1-05, S1-08, S1-16 | Installation depuis zéro testée dans un dossier vierge |
| S1-25 | Recette de l'étape 1 (scénario ci-dessous) + mise à jour du README | S | toutes | Scénario passé sans accroc |

**Scénario de recette de l'étape 1**
1. Premier lancement → je crée une nouvelle équipe → les 14 classes sont présentes.
2. Je connecte un deuxième fournisseur et je passe le designer sur un de ses modèles.
3. Je crée un projet « essai » et j'ajoute un projet existant.
4. Je crée un deuxième agent Analyste.
5. Je demande au développeur frontend de créer une page `index.html` dans « essai » → le fichier apparaît dans l'explorateur.
6. Je redémarre la plateforme → l'historique du chat est intact.
7. Le dépôt d'expérience contient un commit pour chaque modification d'équipe.

---

## Étape 2 : Collaboration

**Objectif** : les agents se délèguent du travail via les outils d'équipe, et je vois tout en direct.

| ID | Tâche | Taille | Dépend de | Fini quand |
|---|---|---|---|---|
| S2-01 | Modèle de tâche + **machine à états** (en file, en cours, en audit, en revue, terminée, bloquée, annulée) + persistance `taches.json` | M | S1-11 | Toutes les transitions testées, y compris les interdites |
| S2-02 | Serveur MCP « équipe » sur `/mcp/:agent` avec identification de l'appelant | M | P0-04, S1-15 | Un agent appelle un outil et l'orchestrateur sait qui il est |
| S2-03 | Outils `demander`, `livrer`, `valider`, `ajuster`, `bloquer`, `ma_file`, `etat_equipe`, `noter_memoire_projet` | L | S2-01, S2-02 | Chaque outil testé ; erreurs compréhensibles par un modèle |
| S2-04 | Configuration opencode générée avec un serveur MCP par agent | S | S2-02, S1-08 | Chaque agent ne voit que ses outils |
| S2-05 | Planificateur : une tâche à la fois par agent, ordre priorité puis ancienneté, ajustements prioritaires, **une session par tâche**, reprise de la session en cas d'ajustement | L | S2-03 | Deux agents traitent leurs files en parallèle |
| S2-06 | Ciblage par classe : choisir l'agent le moins chargé | S | S2-05 | Testé |
| S2-07 | Journal d'équipe : événements dans `equipe.jsonl` + diffusion SSE ; agrégation tokens et coût par tâche et par agent | M | S1-03, S2-03 | Tous les types d'événements de la conception sont produits |
| S2-08 | Garde-fous de base : ajustements max, profondeur de délégation, demandes en double | S | S2-05 | Une boucle provoquée exprès est stoppée et signalée |
| S2-09 | Tâche confiée directement par moi à un agent | S | S2-05 | Même cycle que les tâches entre agents, avec moi comme demandeur |
| S2-10 | Interface : journal d'équipe (fil en direct, filtres, coûts) | M | S2-07, S1-16 | |
| S2-11 | Interface : tableau des tâches (colonnes par état, files par agent, priorités par glisser-déposer, pause, annulation) | L | S2-05, S1-16 | |
| S2-12 | Interface : détail d'une tâche + activité en direct de l'agent | M | S2-07 | |
| S2-13 | Confirmations de permissions : notification, autoriser ou refuser, agent en attente | M | S1-08, S1-16 | Une commande `rm -rf` demandée par un agent attend ma réponse |
| S2-14 | Recette : le frontend demande une maquette au designer, demande un ajustement, puis valide | S | toutes | Scénario passé ; coûts visibles dans le journal |

À cette étape, l'**audit du master est simulé** : la transition « en audit » passe automatiquement en « en revue ». Le vrai audit arrive à l'étape 3.

---

## Étape 3 : Master (à affiner)

| ID | Tâche | Taille |
|---|---|---|
| S3-01 | Cadrage avec le master : création et mise à jour de `vision.md` | M |
| S3-02 | Composition de l'équipe du projet : proposition du master, validation par moi, agents affectés | M |
| S3-03 | Découpage d'un objectif en tâches avec dépendances entre tâches | L |
| S3-04 | Audit réel : grille d'audit, transition en audit vers en revue ou retour en file, motif de refus journalisé | L |
| S3-05 | Escalade des blocages : agent → master → moi | M |
| S3-06 | Budgets de tokens par tâche et par projet, avec blocage et notification | M |
| S3-07 | Recette : un petit projet mené de bout en bout par le master | M |

## Étape 4 : Expérience (à affiner)

| ID | Tâche | Taille |
|---|---|---|
| S4-01 | Outil `proposer_lecon` + bouton « En faire une leçon » dans le chat | M |
| S4-02 | File des leçons en attente : modifier, choisir la portée, valider, rejeter ; écriture dans `lecons.md` ou `memoire.md` + commit | M |
| S4-03 | Plafond des leçons et consolidation proposée par le master | M |
| S4-04 | Clôture de projet : rétrospective, propositions de leçons, tag `apres-<projet>`, push | L |
| S4-05 | Configuration du dépôt distant depuis l'interface | S |
| S4-06 | Versions de l'équipe : liste des tags, comparaison, restauration d'une classe | M |

## Étape 5 : Optimisation (à affiner)

| ID | Tâche | Taille |
|---|---|---|
| S5-01 | Vue statistiques : coût et tokens par projet, agent, classe ; taux de refus en audit | M |
| S5-02 | Nombre maximum d'agents actifs en même temps | S |
| S5-03 | Éviter que deux tâches modifient les mêmes dossiers en même temps | M |
| S5-04 | Affichage de la taille du contexte fixe de chaque agent, alerte quand il grossit | S |

---

## Ordre de démarrage conseillé

```
P0-01 → P0-02 → P0-03 ─┬─ P0-04
                       └─ P0-05
             │
             ▼
   en parallèle :  S1-01..03 (fondations)   S1-04 (rédaction du catalogue)
             │
             ▼
   S1-05 → S1-06 → S1-07          S1-08 → S1-09, S1-10        S1-11 → S1-12
             └──────────────┬──────────────┘                     │
                            ▼                                    │
                      S1-13 → S1-14 → S1-15 ◄────────────────────┘
                            │
                            ▼
              Interface S1-16 → S1-17..23 → S1-24 → S1-25
```

La rédaction du catalogue (S1-04) n'a aucune dépendance technique : elle peut avancer en parallèle dès le début, et c'est là que ton avis compte le plus.

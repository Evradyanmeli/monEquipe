# monEquipe : kanban

> Suivi au jour le jour du [plan de réalisation](plan-realisation.md). Le détail de chaque carte (dépendances, critère « fini quand ») est dans le plan.
> Dernière mise à jour : 2026-12-03 (étape 1 : équipe et paramètres)

## Règles

- Une carte avance de gauche à droite : **Backlog → Prêt → En cours → En revue → Fait**.
- **Prêt** = toutes ses dépendances sont faites, on peut la commencer.
- **En cours** : 2 cartes au maximum en même temps.
- **En revue** = terminée de mon côté, en attente de ton retour (relecture, test, validation).
- Une carte passe en **Fait** quand la [définition de « fait »](plan-realisation.md#définition-de--fait--toutes-tâches) est respectée.
- Une carte bloquée garde sa colonne et reçoit la mention **⛔ bloquée : raison**.

Tailles : **S** quelques heures · **M** 1 à 2 jours · **L** 3 jours ou plus.

---

## 🟦 Prêt

- [ ] **S1-15** · Routes API de l'étape 1 · M
- [ ] **S1-23** · Éditeur d'âme et de leçons · S

## 🟨 En cours

*(vide)*

## 🟪 En revue

*(vide)*

## 🟩 Fait

- [x] **D-01** · Objectif enrichi : [objectif-enrichi.md](objectif-enrichi.md)
- [x] **D-02** · Conception : [conception.md](conception.md)
- [x] **D-03** · Plan de réalisation et kanban
- [x] **P0-01** · Initialiser git, `.gitignore`, README
- [x] **P0-02** · Monorepo, TypeScript, Biome, Vitest, scripts
- [x] **P0-03** · Spike A : piloter opencode depuis Node ✅ ([spikes.md](spikes.md))
- [x] **P0-04** · Spike B : un serveur MCP par agent ✅
- [x] **P0-05** · Spike C : changement de configuration et de modèle ✅
- [x] **S1-04** · Catalogue : `protocole.md` + 14 classes ([catalogue/](../catalogue/))
- [x] **S1-01** · Types partagés ([packages/commun/](../packages/commun/src/))
- [x] **S1-02** · Configuration locale de la machine
- [x] **S1-03** · Bus d'événements + SSE `/api/evenements`
- [x] **S1-11** · Créer / ajouter un projet, `.monequipe/` (routes `/api/projets`)
- [x] **S1-05** · Dépôt d'expérience : créer / cloner, commits et tags (routes `/api/equipe`)
- [x] **S1-06** · Registre et héritage classe → agent
- [x] **S1-07** · Gestion des classes, agents et gammes + commits (routes `/api/classes`, `/api/agents`)
- [x] **S1-10** · Composition du contexte v1 (~1 700 tokens par classe, mesuré)
- [x] **S1-08** · Interface `FournisseurIA` + adaptateur opencode (testé contre un vrai `opencode serve`)
- [x] **S1-09** · Fournisseurs et modèles, clés d'API (routes `/api/fournisseurs`)
- [x] **S1-13** · Chat avec un agent, historique JSONL (testé de bout en bout avec un vrai modèle)
- [x] **S1-14** · Reprise d'une session perdue, avec résumé de l'historique
- [x] **S1-12** · Explorateur côté serveur + sélecteur de dossiers (chemins confinés au projet, aperçu HTML en bac à sable)
- [x] **S1-16** · Squelette web : 3 colonnes, temps réel, thème clair/sombre
- [x] **S1-22** · Vue fournisseurs et gammes (testée dans un vrai navigateur)
- [x] **S1-20** · Vue chat (testée de bout en bout : un agent crée un fichier depuis l'interface)
- [x] **S1-17** · Panneau projets : nouveau, dossier existant, sélecteur de dossiers, retrait
- [x] **S1-18** · Explorateur et aperçu (testé sur un clone de monEquipe, bac à sable vérifié)
- [x] **S1-19** · Création d'agent depuis l'interface
- [x] **S1-21** · Paramètres d'agent et de classe, « Tester ce modèle » (changement de fournisseur vérifié en vrai)

---

## ⬜ Backlog

### Étape 1 : Socle

**Finalisation**
- [ ] **S1-24** · Lancement en une commande, premier lancement guidé · S
- [ ] **S1-25** · Recette de l'étape 1 · S

### Étape 2 : Collaboration

- [ ] **S2-01** · Tâches et machine à états · M
- [ ] **S2-02** · Serveur MCP « équipe » · M
- [ ] **S2-03** · Outils d'équipe · L
- [ ] **S2-04** · Configuration opencode avec MCP par agent · S
- [ ] **S2-05** · Planificateur et sessions par tâche · L
- [ ] **S2-06** · Ciblage par classe · S
- [ ] **S2-07** · Journal d'équipe et coûts · M
- [ ] **S2-08** · Garde-fous de base · S
- [ ] **S2-09** · Tâche confiée directement par moi · S
- [ ] **S2-10** · Interface : journal d'équipe · M
- [ ] **S2-11** · Interface : tableau des tâches · L
- [ ] **S2-12** · Interface : détail de tâche en direct · M
- [ ] **S2-13** · Confirmations de permissions · M
- [ ] **S2-14** · Recette de l'étape 2 · S

### Étapes 3 à 5 (à affiner à la fin de l'étape 2)

- [ ] **Étape 3 · Master** : cadrage, composition d'équipe, découpage, audit, escalade, budgets (S3-01 à S3-07)
- [ ] **Étape 4 · Expérience** : leçons, consolidation, clôture, tags, versions (S4-01 à S4-06)
- [ ] **Étape 5 · Optimisation** : statistiques, limites, chevauchements, taille du contexte (S5-01 à S5-04)

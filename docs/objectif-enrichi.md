# monEquipe : objectif enrichi

> Ce document récapitule l'objectif du projet tel qu'il a été précisé au fil des échanges.
> Il complète [objectif.md](objectif.md), qui reste l'expression initiale de l'idée.
> Les choix techniques (architecture, formats, stack) sont détaillés dans `conception.md`.

---

## 1. Vision

Construire une **plateforme locale où je dirige une équipe d'agents IA**, comme une vraie équipe de projet :

- chaque agent a un **métier** (chef de projet, designer, dev frontend, etc.) et un **chat** dans lequel je peux échanger directement avec lui ;
- les agents **collaborent entre eux** : ils se font des demandes selon leur spécialité, livrent, se font des retours et des demandes d'ajustement ;
- un **master** (chef de projet) connaît la vision du projet, orchestre le travail et vérifie que chaque livrable est conforme ;
- les agents **travaillent directement dans les dossiers de mon PC** : ils créent des projets, les font avancer, puis passent au projet suivant ;
- l'équipe **gagne en expérience** d'un projet à l'autre, et cette expérience est sauvegardée et versionnée.

La plateforme ne réinvente pas l'IA : elle s'appuie sur un **outil existant qui donne accès aux modèles** (opencode, Claude Code ou équivalent). Sa valeur ajoutée est l'organisation de l'équipe, la visibilité sur son travail et la capitalisation de son expérience.

---

## 2. Les acteurs

| Acteur | Rôle |
|---|---|
| **Moi (l'utilisateur)** | Je crée et configure les agents, je lance les projets, j'échange avec n'importe quel agent, je valide les leçons apprises, j'observe et j'interviens quand je le juge utile. |
| **Le master** | Il connaît l'idée générale et les objectifs du projet. Il découpe le travail, répartit les tâches, **audite chaque livrable** (conformité à la tâche et aux objectifs du projet) et renvoie en correction si besoin. En fin de projet, il mène la rétrospective. |
| **Les agents spécialistes** | Chacun a un métier clair. Ils sont **autonomes** dans leur travail, reçoivent et émettent des demandes, gèrent leur file d'attente et livrent des résultats concrets (fichiers). |

---

## 3. Ce que la plateforme doit permettre

### 3.1 Classes d'agents et agents

On distingue la **classe** (le métier) de l'**agent** (un membre de l'équipe qui exerce ce métier), comme on distingue un poste d'une personne :

- Une **classe** définit un métier une fois pour toutes : son **âme** (mission, périmètre, méthode, critères de qualité), son **modèle d'IA par défaut**, ses **outils et permissions**.
- Un **agent** est créé à partir d'une classe en quelques clics : un nom, et c'est tout. Il **hérite** de tout ce que définit sa classe. Je n'ai **jamais à réécrire** la configuration d'un métier qui existe déjà.
- Je peux avoir **plusieurs agents de la même classe** (par exemple deux analystes ou trois développeurs backend) pour paralléliser le travail.
- Un agent peut avoir une **spécialisation** facultative qui s'ajoute à sa classe sans la remplacer (par exemple « analyste spécialisé paiement en ligne »), et peut surcharger un réglage (par exemple un autre modèle).
- Je peux **créer mes propres classes** ou modifier les classes fournies.

**Classes fournies par défaut**, couvrant le cycle de vie d'un logiciel en entreprise :

| Phase | Classe | Rôle principal |
|---|---|---|
| Pilotage | **Master (chef de projet)** | Vision, découpage, répartition, audit des livrables, rétrospective |
| Cadrage | **Product owner** | Besoin, priorités, user stories, critères d'acceptation |
| Cadrage | **Analyste métier / fonctionnel** | Analyse du besoin, règles de gestion, spécifications fonctionnelles |
| Conception | **Architecte logiciel** | Architecture, choix techniques, découpage en composants, décisions (ADR) |
| Conception | **Designer UX/UI** | Parcours utilisateur, maquettes, charte graphique |
| Conception | **Concepteur de données** | Modèle de données, schémas de base, migrations |
| Réalisation | **Développeur frontend** | Interfaces, intégration des maquettes |
| Réalisation | **Développeur backend** | API, logique métier, accès aux données |
| Qualité | **Testeur / QA** | Stratégie de test, tests automatisés, rapports d'anomalies |
| Qualité | **Relecteur de code** | Revue de code, qualité, respect des conventions |
| Sécurité | **DevSecOps** | Analyse de sécurité, dépendances, secrets, durcissement |
| Livraison | **DevOps** | Build, CI/CD, conteneurs, environnements, déploiement |
| Exploitation | **SRE / exploitation** | Supervision, journaux, performance, incidents |
| Documentation | **Rédacteur technique** | README, documentation utilisateur et technique |

D'autres classes pourront s'ajouter selon les projets (développeur mobile, data engineer, etc.).

Chaque agent a ses **outils et permissions** hérités de sa classe : il n'a accès qu'à ce dont son métier a besoin.

**Paramétrage depuis l'interface** : je peux régler moi-même chaque agent et chaque classe sans toucher aux fichiers : **fournisseur** (Anthropic, OpenAI, Google, modèles locaux…) et **modèle**, température, outils, permissions, limites, spécialisation. Je peux aussi connecter un nouveau fournisseur en saisissant sa clé d'API.

### 3.2 Discuter avec chaque agent

- Un **chat par agent et par projet**.
- Je peux le corriger, le guider, lui confier une tâche directement.

### 3.3 Faire collaborer les agents

- Les agents communiquent par des **actions structurées**, pas par du bavardage libre :
  - **demander** une tâche à un autre agent, avec une priorité ;
  - **livrer** un résultat (sous forme de fichiers) ;
  - **valider** ou **demander un ajustement** sur un livrable reçu.
- Chaque agent a une **file d'attente avec priorités** : s'il est occupé, la demande attend son tour.
- Les agents **s'échangent des références, pas du contenu** : on livre « la maquette est dans `design/login.html` », pas la maquette entière dans le message. C'est le principal levier d'économie de tokens.

*Exemple : le dev frontend demande au designer une maquette de la page de connexion selon la charte graphique. Le designer la met en file, la réalise, la livre. Le frontend l'accepte ou demande des ajustements avant de commencer à coder. Le master vérifie que le résultat colle aux objectifs du projet.*

### 3.4 Observer les échanges en temps réel

- Un **journal d'équipe** par projet, présenté comme un chat réservé aux agents, qui affiche **en temps réel** les demandes, mises en file, livraisons, validations et ajustements.
- Ce journal sert **à moi seul** : il n'est pas relu par les agents et ne consomme donc aucun token.
- Il m'aide à **juger leurs interactions et à les optimiser** :
  - coût en tokens par échange et par tâche ;
  - nombre d'allers-retours par tâche ;
  - filtres par agent, par tâche, par type d'événement.
- Je peux **intervenir** : commenter une tâche, la mettre en pause, trancher un désaccord.

### 3.5 Travailler sur des projets (dossiers du PC)

- **Un projet = un dossier** sur mon PC. Les agents y lisent, écrivent et exécutent des commandes.
- Je peux **créer un nouveau projet** (nouveau dossier) ou **ajouter un dossier existant**.
- **L'équipe est la même d'un projet à l'autre** ; seul le contexte de travail change.
- Un **explorateur de fichiers** affiche la liste des projets menés avec l'équipe et l'arborescence du projet actif, avec un aperçu des fichiers.

### 3.6 Conserver l'historique par projet

- Tout ce qui concerne un projet (chats, journal d'équipe, tâches, mémoire du projet) est rangé **dans le dossier du projet**, dans un sous-dossier `.monequipe/`.
- Ce sous-dossier est **versionné avec git** avec le reste du projet.

### 3.7 Faire progresser les agents (auto-amélioration)

Un modèle d'IA n'a pas de mémoire d'une session à l'autre : son « expérience » est donc **du texte qu'on lui fait relire à chaque démarrage**. On n'entraîne pas le modèle, on enrichit ses fichiers.

Les niveaux de mémoire :

| Niveau | Contenu | Portée | Qui l'écrit |
|---|---|---|---|
| **Âme de classe** | identité du métier : mission, périmètre, méthode | tous les agents de la classe, tous les projets | moi |
| **Leçons de classe** | principes tirés de mes corrections, valables pour le métier | tous les agents de la classe, tous les projets | l'agent propose, **je valide** |
| **Spécialisation et leçons d'agent** | ce qui ne concerne que cet agent précis | cet agent, tous les projets | moi / l'agent propose, **je valide** |
| **Mémoire projet** | faits et décisions propres au projet | ce projet uniquement | les agents et le master |

Par défaut, une leçon est rangée **au niveau de la classe** : l'expérience profite ainsi à tous les agents du même métier, y compris ceux créés plus tard. Un nouvel analyste démarre avec toute l'expérience accumulée par les analystes précédents.

Quand je corrige un agent :
1. il **reformule ma correction en principe général** (l'esprit, pas la règle au cas par cas), avec le *pourquoi* et le *comment l'appliquer* ;
2. il propose de la classer en **leçon de classe**, **leçon d'agent** ou **fait du projet** ;
3. **je valide ou j'ajuste**.

*Exemple : « refais la maquette avec notre charte » ne doit pas devenir « utiliser du bleu », mais « avant de concevoir, vérifier qu'une charte existe et la demander si elle manque » (leçon) + « la charte de ce projet est dans `docs/charte.md` » (mémoire projet).*

Le nombre de leçons est **plafonné** ; au-delà, le master propose une consolidation (fusion des doublons, retrait des leçons dépassées), que je valide.

### 3.8 Capitaliser l'expérience de l'équipe

- L'équipe (classes avec leurs âmes et leçons, agents, historique des projets menés) vit dans un **dépôt git à part**, distinct des projets.
- À la **clôture de chaque projet** :
  1. le master fait une **rétrospective** et propose des leçons pour chaque classe et chaque agent ;
  2. je les valide ;
  3. la plateforme enregistre une **nouvelle version de l'équipe** (commit + tag `après-<projet>`) et l'envoie sur le dépôt distant.
- Je peux ainsi suivre la progression de l'équipe au fil des projets et **revenir à une version antérieure** si une leçon a dégradé un comportement.

---

## 4. Principes directeurs

1. **Autonomie encadrée** : les agents agissent seuls dans le dossier du projet ; le master contrôle la conformité ; les actions dangereuses ou hors du projet demandent ma confirmation.
2. **Livrables concrets** : tout rendu est un fichier exploitable (code, HTML, SVG, document), jamais une simple description.
3. **Économie de tokens** : âmes courtes, messages structurés, références plutôt que contenu, modèle adapté à chaque métier, limites d'allers-retours et budgets par tâche.
4. **Transparence** : tout échange entre agents est visible dans le journal d'équipe.
5. **Je garde la main** : je valide les leçons, je peux intervenir à tout moment.
6. **Indépendance vis-à-vis de l'outil** : les agents sont décrits dans notre propre format ; la plateforme le traduit pour opencode, Claude Code ou un autre outil.
7. **Portabilité** : tout est dans des fichiers versionnés ; changer de PC revient à cloner le dépôt de l'équipe et les dépôts des projets.

---

## 5. Usage et contraintes

- **Utilisateur unique**, usage **local** sur mon PC.
- **Restauration facile** en cas de changement de PC (dépôts git).
- **Accès à distance** : pas prévu dans la première version, mais l'architecture doit le permettre plus tard.
- **Aucun secret** (clés d'API) dans les dépôts : ils restent dans la configuration locale de l'outil d'IA.

---

## 6. Hors périmètre de la première version

- Utilisation multi-utilisateurs.
- Accès à distance (téléphone, autre machine).
- Entraînement ou fine-tuning des modèles.
- Édition de fichiers depuis l'explorateur (lecture seule au départ).

---

## 7. Décisions prises

| Sujet | Décision |
|---|---|
| Classes d'agents | Un agent est créé à partir d'une classe (métier) dont il hérite ; plusieurs agents par classe possibles ; classes du cycle de vie logiciel fournies par défaut |
| Rangement des leçons | Au niveau de la classe par défaut (partagées par tous les agents du métier) ; au niveau de l'agent si elles ne concernent que lui |
| Autonomie des agents | Autonomes ; le master audite chaque livrable ; confirmation seulement pour les actions dangereuses ou hors du projet |
| Communication entre agents | Actions structurées (demander / livrer / valider / ajuster), visibles en temps réel dans un journal d'équipe |
| Historique | Par projet, dans `<projet>/.monequipe/`, versionné avec le projet |
| Expérience de l'équipe | Dépôt git séparé, versionné à la clôture de chaque projet |
| Validation des leçons | Par moi uniquement |
| Modèles | Un modèle par agent, choisi (fournisseur + modèle) depuis une interface de paramétrage |
| Usage | Local, un seul utilisateur ; accès distant possible plus tard |
| Outil d'IA | opencode (ou équivalent), derrière une couche qui reste indépendante de l'outil |

---

## 8. Glossaire

- **Classe** : un métier (analyste, DevOps, testeur…) défini une fois, à partir duquel on crée des agents.
- **Agent** : un membre de l'équipe, créé à partir d'une classe dont il hérite l'âme, les leçons et les réglages.
- **Spécialisation** : précision facultative propre à un agent, qui s'ajoute à sa classe.
- **Âme** : fichier qui définit l'identité d'un métier (mission, périmètre, méthode, critères de qualité).
- **Leçon** : principe général tiré d'une correction, validé par moi, valable pour tous les projets (au niveau d'une classe ou d'un agent).
- **Mémoire projet** : faits et décisions propres à un projet.
- **Journal d'équipe** : historique en temps réel des échanges entre agents d'un projet.
- **Livrable** : résultat concret d'une tâche, sous forme de fichier(s).
- **Clôture** : fin d'un projet, avec rétrospective et sauvegarde d'une nouvelle version de l'équipe.

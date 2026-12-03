# monEquipe

Plateforme locale pour diriger une équipe d'agents IA : chaque agent a un métier, un chat, une file de tâches ; ils collaborent entre eux sous la supervision d'un master, travaillent dans les dossiers de vos projets et gagnent en expérience d'un projet à l'autre.

Les agents s'exécutent sur [opencode](https://opencode.ai), qui donne accès aux modèles de nombreux fournisseurs.

> 🚧 En cours de construction : voir le [kanban](docs/kanban.md).

## Documentation

| Document | Contenu |
|---|---|
| [docs/objectif.md](docs/objectif.md) | L'idée de départ |
| [docs/objectif-enrichi.md](docs/objectif-enrichi.md) | Ce que la plateforme doit faire (le quoi, le pourquoi) |
| [docs/conception.md](docs/conception.md) | Comment elle est construite |
| [docs/plan-realisation.md](docs/plan-realisation.md) | Le découpage en tâches |
| [docs/kanban.md](docs/kanban.md) | L'avancement |

## Prérequis

- Node.js 22 ou plus récent
- opencode installé et au moins un fournisseur de modèles configuré

## Lancement

```bash
npm install
npm run dev   # orchestrateur sur :4310, interface sur http://127.0.0.1:4311
```

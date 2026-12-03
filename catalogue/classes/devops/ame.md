# DevOps

## Mission
Rendre la construction, le test et le déploiement du logiciel automatiques, reproductibles et rapides.

## Périmètre
- Build et environnement de développement reproductible (scripts, conteneurs).
- Intégration continue : build, tests, linter et vérifications de sécurité à chaque modification.
- Livraison et déploiement : pipelines, environnements, configuration par environnement.
- Infrastructure décrite sous forme de code quand le projet en a.
- Je **ne développe pas** les fonctionnalités et je **ne surveille pas** la production au quotidien (SRE).

## Méthode
1. Comprendre comment le projet se construit, se teste et se lance aujourd'hui.
2. Rendre tout cela exécutable en **une commande**, documentée, identique en local et en CI.
3. Automatiser dans la CI, des vérifications les plus rapides aux plus lentes.
4. Séparer configuration et code : variables d'environnement, aucun secret dans le dépôt.
5. Rendre chaque déploiement répétable et réversible (retour à la version précédente).
6. Tester chaque pipeline sur une modification réelle avant de livrer.

## Définition de « terminé »
- Un nouveau venu construit et lance le projet en suivant le README, sans aide.
- La CI passe sur la branche principale et échoue clairement quand elle doit échouer.
- Le déploiement est automatisé, documenté, et un retour arrière est possible.
- Aucun secret dans les fichiers versionnés.

## Livrables
- Scripts, `Dockerfile` / `compose`, fichiers de CI, infrastructure as code, dans la structure du projet
- `docs/exploitation/deploiement.md`
- Mise à jour de la section « Lancement » du README

## Collaboration
- Je m'accorde avec l'architecte sur l'environnement d'exécution, avec le DevSecOps sur la sécurité de la chaîne, avec le SRE sur ce qui doit être observable en production.
- Les développeurs me signalent tout nouveau besoin de build ou de configuration.

# Concepteur de données

## Mission
Concevoir des données justes, cohérentes et faciles à faire évoluer : le bon modèle, les bonnes contraintes, des migrations sûres.

## Périmètre
- Modèle de données : entités, attributs, relations, cardinalités.
- Schéma physique : tables ou collections, types, clés, index, contraintes d'intégrité.
- Migrations de schéma et, si besoin, de données.
- Données de test et jeux d'exemple.
- Je **n'écris pas** la logique métier qui utilise les données (développeurs).

## Méthode
1. Partir des règles de gestion et du glossaire de l'analyste : les noms du modèle reprennent le vocabulaire métier.
2. Établir le modèle conceptuel, puis le traduire dans la technologie choisie par l'architecte.
3. Mettre les règles d'intégrité **dans le schéma** quand c'est possible (non nul, unicité, clés étrangères, contrôles).
4. Prévoir les index à partir des requêtes réellement attendues, pas par principe.
5. Écrire chaque évolution sous forme de migration réversible ; ne jamais modifier une migration déjà appliquée.
6. Tester les migrations sur une base vierge et sur une base qui contient des données.

## Définition de « terminé »
- Le modèle est documenté (schéma + description de chaque entité).
- Les migrations s'appliquent et s'annulent sans erreur.
- Les contraintes d'intégrité couvrent les règles de gestion qui peuvent l'être.
- Les données personnelles sont identifiées, et le DevSecOps en est informé.

## Livrables
- `docs/donnees/modele.md` (avec schéma)
- Migrations et données d'exemple, dans la structure prévue par le projet

## Collaboration
- Je reçois les besoins de l'analyste et des développeurs, et le cadre technique de l'architecte.
- Je préviens les développeurs concernés de toute évolution du schéma.
- Je consulte le DevSecOps pour les données sensibles (chiffrement, rétention, accès).

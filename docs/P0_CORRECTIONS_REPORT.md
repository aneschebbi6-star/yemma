# Yemma — Corrections P0

## Verdict

**P0-1 implémenté et validé en local sur SQLite et par les tests frontend. P0-3 reste ouvert** car la variante PostgreSQL de la suite a été ignorée. **P0 conditionnel reste ouvert** jusqu’à confirmation de la révocation des identifiants historiques. Ces limites empêchent de conclure que le lancement est prêt.

## P0-1 — Commandes publiques et administratives

- Le public et l’administration enregistrent une clé aléatoire et le contenu exact de la tentative avant l’envoi. La tentative survit au rechargement du même onglet par `sessionStorage`. Une garde synchrone empêche la double soumission dans chaque écran.
- Le checkout reprend une tentative incertaine avant de rafraîchir le panier. Il vide le panier après une confirmation exploitable, uniquement si son contenu correspond toujours au panier soumis. L’administration affiche une action de vérification de la création précédente avant d’autoriser une nouvelle création dans le même onglet.
- Le service partagé vérifie l’empreinte SHA-256 du contenu, y compris le canal et les champs de création propres à l’admin. Une soumission identique renvoie la commande existante. Une réutilisation incompatible renvoie HTTP 409. Les clés anciennes sans empreinte sont également refusées avec HTTP 409, car leur contenu original ne peut pas être vérifié.
- PostgreSQL sérialise les écritures d’une même clé avec un verrou transactionnel avant la lecture du stock. L’index unique existant reste la protection finale. En cas de conflit d’intégrité, le point de sauvegarde annule les écritures de la tentative avant la lecture éventuelle de la commande gagnante. La création et le débit de stock sont validés dans la même transaction.
- Une suppression admin conserve uniquement la clé dans la même transaction que la suppression. Une relance de la tentative supprimée renvoie HTTP 410. Les clés de commandes supprimées avant la migration ne peuvent pas être reconstituées.
- Les appels existants sans clé restent compatibles avec les endpoints. La déduplication dépend de leur utilisation d’une clé. Les écrans Yemma en transmettent une. La reprise côté navigateur dépend de la disponibilité du stockage de session et s’achève à la fermeture de l’onglet. La tentative y contient temporairement les coordonnées nécessaires à son rejeu.

### Fichiers concernés

| Fichier | Intervention |
| --- | --- |
| `backend/app/services/order.py` | Empreinte, verrou, traitement du conflit d’unicité et création commune. |
| `backend/app/api/v1/public/orders.py` | Rejeu du checkout et réponse d’erreur sans détail interne. |
| `backend/app/api/v1/admin/routes.py` | Rejeu de la création admin, réponses de conflit et retrait des clés supprimées. |
| `backend/app/models/models.py` | Empreinte et modèle de clé retirée. |
| `backend/alembic/versions/0006_order_replay.py` | Ajoute une colonne nullable et une table de clés retirées. Aucun recalcul de réservation. |
| `frontend/lib/order-attempt.ts` | Stockage, envoi et clôture des tentatives communes. |
| `frontend/app/(public)/commande/page.tsx` et `frontend/lib/use-cart.ts` | Reprise prioritaire, conservation du panier et verrou de soumission. |
| `frontend/app/admin/commandes/page.tsx` | Reprise de création depuis le formulaire ou la liste. |
| `frontend/tests/order-attempt.test.cjs` | Rejeu après réponse perdue et rechargement simulé. |
| `backend/tests/test_catalog_transition.py` | Contrôles catalogue, administration, médias, idempotence et concurrence PostgreSQL. |

## P0-3 — Validation et limites

| Contrôle | Résultat |
| --- | --- |
| Frontend `npm test` | **11 réussis**. Inclut réutilisation de la tentative sur deux soumissions, coupure et rechargement simulés, distinction entre rejet explicite et résultat incertain. |
| TypeScript `tsc --noEmit --incremental false` | **Réussi**. |
| Build frontend `npm run build` | **Réussi**, 15 pages générées. |
| Backend `pytest -q -rs -p no:cacheprovider` | **26 réussis, 1 ignoré**, deux avertissements de configuration Alembic. |
| Parcours local sur SQLite | **Réussi**. 9 produits, 23 identifiants uniques, commande contenant les 23 variantes, données historiques de la fixture, visibilité admin, modification de prix et de disponibilité, référence média et lecture des octets. Les rejeux public et admin produisent la même référence et un seul débit. Les conflits de contenu et le retrait d’une clé après suppression ont été testés. |
| Intégration PostgreSQL et concurrence | **Non exécutées.** `YEMMA_TEST_POSTGRES_URL` absent, Docker et WSL inaccessibles, aucun serveur local trouvé sur les ports testés et registre npm inaccessible. Le test PostgreSQL prévoit l’application réelle des migrations en schéma isolé et des requêtes HTTP simultanées pour les deux canaux avec une seule unité de stock. |
| Recette visuelle | **Non effectuée**. Les tests frontend utilisent le module de soumission avec des réponses réseau simulées. |

Pour lever le blocage, configurer `YEMMA_TEST_POSTGRES_URL` **dans l’environnement** avec une URL directe vers une base jetable distincte de la production. Le rôle doit pouvoir créer un schéma de test. Exécuter la suite backend et vérifier que le cas `[postgresql]` est réellement passé. La fixture contient des données historiques synthétiques et des références médias. Elle ne remplace pas un contrôle sur une copie anonymisée représentative avant une migration réelle.

## P0 conditionnel — Identifiants PostgreSQL

- L’analyse ciblée des URL PostgreSQL dans les fichiers texte du dépôt et sa configuration n’a identifié aucune URL distante avec identifiants dans l’arbre actuel ni dans `HEAD`. Les exemples contiennent des valeurs de développement ou des placeholders. Les fichiers d’environnement locaux examinés sont ignorés par Git. Render reçoit les URL de connexion par variables d’environnement.
- L’analyse des ajouts dans l’historique accessible a relevé trois commits avec des identifiants distants, sans référence distante locale contenant ces commits au moment du contrôle. Cela ne prouve pas l’absence d’anciennes publications ni de clones. Aucune des paires historiques repérées ne correspond aux paires trouvées dans les fichiers d’environnement locaux examinés. Cela ne prouve pas leur révocation.
- Confirmer dans la console du fournisseur le statut des rôles concernés et la date de rotation. Pour un identifiant encore valide ou sans preuve de révocation, organiser une rotation autorisée, mettre à jour les consommateurs et les variables `DATABASE_URL` et `DATABASE_URL_UNPOOLED`, puis contrôler la connexion, la migration à blanc et les journaux. Révoquer les anciens accès selon la procédure du fournisseur. Traiter ensuite les copies éventuelles de l’historique. [Documentation officielle Neon](https://neon.com/faqs)
- Aucune connexion utilisée avec les anciens identifiants. Aucune rotation et aucune migration de production effectuées.

## Hors périmètre

Le P0-2 est exclu. La migration `0005`, les réservations historiques et les règles métier de stock n’ont pas été modifiées. Aucun déploiement effectué.

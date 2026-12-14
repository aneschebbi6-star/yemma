# Yemma — Livraison géolocalisée

14 décembre 2026 · Vérification locale uniquement

## Fonctionnement

Le checkout propose le retrait gratuit et la livraison à domicile. Le point confirmé par le propriétaire est OLA ENERGY M’Nihla, 36.8644, 10.117563. Les horaires restent à renseigner dans **Livraison**. Le minimum de commande est désactivé par défaut.

Le serveur vérifie le point dans les polygones de Tunis, Ariana, Ben Arous et Manouba. Il utilise la distance de Haversine multipliée par 1,30. Les trois premiers kilomètres estimés coûtent 5 DT. Chaque kilomètre supplémentaire ajoute 0,500 DT avec arrondi au demi-dinar supérieur et plafond de 12 DT. Le calcul est local et ne dépend d’aucun service d’itinéraire. Le retrait et la livraison conservent les règles de préparation existantes.

Les frais et le total sont revérifiés à la validation. Une modification du montant impose une nouvelle confirmation. Un rejeu identique renvoie la commande enregistrée même après modification des tarifs. Les coordonnées ne figurent pas dans la réponse publique de suivi. Les commandes GPS conservent leur tarif et leur destination lors des modifications administratives. La création manuelle dans Commandes conserve les zones historiques.

## Fichiers concernés

| Domaine | Chemins relatifs au dépôt |
|---|---|
| Migration et schéma | `backend/alembic/versions/0008_geo_delivery.py`, `backend/alembic/env.py`, `backend/app/models/models.py`, `backend/app/schemas/orders.py` |
| Calcul et règles | `backend/app/services/delivery.py`, `backend/app/services/grand-tunis.geojson`, `backend/app/services/fulfillment.py`, `backend/app/services/order.py` |
| API et quotas | `backend/app/api/v1/public/orders.py`, `backend/app/api/v1/admin/routes.py`, `backend/app/core/rate_limit.py` |
| Checkout | `frontend/app/(public)/commande/page.tsx`, `frontend/components/DeliveryMap.tsx`, `frontend/components/DeliveryAddress.tsx`, `frontend/lib/delivery.ts`, `frontend/app/globals.css` |
| Administration | `frontend/app/admin/livraison/page.tsx`, `frontend/app/admin/commandes/page.tsx`, `frontend/components/AdminNavigation.tsx`, `frontend/lib/admin-destination.ts` |
| Dépendances | `frontend/package.json`, `frontend/package-lock.json` pour Leaflet et ses types |
| Tests | `backend/tests/test_delivery.py`, `backend/tests/test_catalog_transition.py` |

## Résultats

- 48 tests backend réussis, aucun ignoré, dont PostgreSQL isolé via YEMMA_TEST_POSTGRES_URL et SQLite. Cinq avertissements Alembic sur path_separator. La configuration des journaux est conservée quand Alembic utilise une connexion de test injectée.
- Tests des quatre gouvernorats, d’un sommet de frontière, de points hors zone, des bornes et arrondis, du retrait, des coordonnées invalides, des prix falsifiés, d’un changement tarifaire, du rejeu et de la lecture historique.
- 16 tests frontend réussis. TypeScript et build Next.js de production réussis.
- Chrome sans interface, 360 et 1 366 px, API et tuiles simulées. Adresse ajoutée puis modifiée, refus GPS, échec réseau et nouvel essai, retrait gratuit, simulateur administrateur et soumission de la modale des paramètres. Largeur du dialogue et du document vérifiée.
- Chrome à 360 px, panier initialisé avec une variante du catalogue local, GPS simulé au point de départ et tuiles factices. Requêtes redirigées vers FastAPI local avec PostgreSQL isolé. Prévisualisation réussie, création HTTP 201, confirmation affichée, une référence retrouvée via l’API admin authentifiée avec 5 DT et la bonne adresse. Ces contrôles navigateur ponctuels ne couvrent pas la configuration CORS de production.

## Mise en service et limites

1. Sauvegarder la base, valider en préproduction et coordonner le changement de version. La migration additive `0008_geo_delivery` crée `delivery_settings`, active la configuration et ajoute cinq champs facultatifs à `orders`. Depuis `backend`, exécuter `alembic upgrade head` uniquement sur la cible autorisée avant le nouveau code. Aucun déploiement ni changement de la base de production n’a été effectué. La rétrogradation destructive est bloquée. Prévoir une migration corrective en cas de retour arrière.
2. Recharger les anciens checkouts utilisant des zones. Les anciennes commandes restent consultables. Vérifier les horaires, les seuils et les accès administrateur. Calibrer le coefficient sur des trajets réels et vérifier la rentabilité du plafond. Une adresse saisie ne prouve pas la correspondance avec le repère GPS.
3. Tester en HTTPS sur appareils physiques, positions réelles et limites des zones. Vérifier la politique de confidentialité, la conservation des coordonnées, le proxy, les quotas par processus et les liens Google Maps.
4. Les [tuiles OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) sont fournies sans garantie de disponibilité. Préserver attribution, référent et cache HTTP. Aucun préchargement massif. Pour changer de fournisseur, définir NEXT_PUBLIC_TILE_URL et NEXT_PUBLIC_TILE_ATTRIBUTION avant compilation. Recherche textuelle désactivée par défaut. NEXT_PUBLIC_ADDRESS_SEARCH_URL accepte une URL HTTPS compatible Nominatim autorisant cet usage. La requête est déclenchée manuellement et transmet le texte au fournisseur. Aucune clé secrète dans ces variables publiques.
5. [Limites geoBoundaries](https://github.com/wmgeolab/geoBoundaries/tree/main/releaseData/gbOpen/TUN/ADM1), TUN-ADM1-13205935, millésime 2017, publication 2023. Extrait des quatre gouvernorats, © contributeurs OpenStreetMap, Wambacher, [ODbL 1.0](https://www.openstreetmap.org/copyright). Confirmer le tracé actuel des localités frontalières avant lancement.

**Verdict** — Parcours validé localement. La disponibilité cartographique réelle, les horaires et la calibration commerciale restent à vérifier avant lancement.

# Yemma — Audit des failles critiques

**Date** 13 décembre 2026  
**Version auditée** `952fa84`  
**Périmètre** Carte, fiches produit, panier, commande, livraison, devis, contact, administration, stockage des photos et configuration de déploiement.

**Verdict.** Le site affiche sa carte, mais l’enregistrement des commandes doit être fiabilisé avant le lancement. Une coupure peut donner au client l’impression qu’une commande ou un devis est arrivé alors que le résultat est incertain.

## P0 — Bloquants avant le lancement

| Problème | Conséquence | Correction |
| --- | --- | --- |
| **1. Identifiants incompatibles entre la carte et l’API** | Les 23 variantes des 9 produits publics portent des identifiants construits par le frontend. Les variantes créées normalement en base portent des UUID. Le service de commande recherche une correspondance exacte et renvoie « Variante introuvable ». Les prix et la disponibilité modifiés dans l’admin ne se répercutent pas sur la carte statique. | Alimenter la carte et les fiches depuis l’API. Importer ou raccorder les variantes du menu réel, puis gérer les anciens paniers. Code `frontend/lib/catalog.ts:35`, `backend/app/models/models.py:203`, `backend/app/services/pricing.py:107`. |
| **2. Fausse confirmation de commande** | Après une erreur réseau, la page peut afficher une référence `-DEMO` et vider le panier. L’enregistrement réel peut avoir réussi ou échoué selon le moment de la coupure. Comportement reproduit localement. | Afficher la confirmation après validation de la réponse de l’API. Conserver le panier si le résultat est incertain et garantir qu’une relance réutilise la même commande. Code `frontend/app/(public)/commande/page.tsx:105`. |
| **3. Fausse confirmation de devis** | Après une erreur réseau, le formulaire peut afficher « Demande transmise avec succès ». Le client attend un rappel alors que Yemma peut ne jamais avoir reçu la demande. Comportement reproduit localement. | Conserver les champs saisis et afficher un message d’erreur. Confirmer uniquement après l’enregistrement par l’API. Code `frontend/app/(public)/evenementiel/page.tsx:38`. |
| **4. Identifiants PostgreSQL dans un ancien commit** | Une branche locale de sauvegarde contient des URL de base distante avec mot de passe. Le commit apparaît uniquement sur cette branche dans les références inspectées. La validité des anciens identifiants et leur éventuelle diffusion restent inconnues. | Révoquer ou renouveler les identifiants encore valides, actualiser les services qui les utilisent et vérifier les accès avant de traiter les copies de l’historique. [Documentation GitHub](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) |

## P1 — Risques élevés

| Zone | Constat et impact | Correction |
| --- | --- | --- |
| **Données clients** | Le service réutilise une fiche client selon le numéro saisi et remplace son nom ou son e-mail. Les anciennes commandes affichent ces nouvelles coordonnées. Plusieurs fiches pour un même numéro peuvent faire échouer la recherche et bloquer les commandes associées. | Conserver les coordonnées propres à chaque commande. Normaliser les numéros et traiter les doublons dans le référentiel client. Code `backend/app/services/order.py:115`. |
| **Doublons** | L’API valide la commande puis recharge ses lignes pour répondre. Si la réponse se perd, un deuxième envoi peut créer une deuxième commande et réserver deux fois le stock. | Associer une clé d’idempotence à la soumission et stocker son résultat dans la même transaction. Code `backend/app/api/v1/public/orders.py:44`. |
| **Stock** | Le formulaire admin renvoie une quantité chargée auparavant. Sauvegarder un produit pendant que des commandes arrivent peut rétablir une ancienne quantité. La restitution dépend du réglage de suivi actuel de la variante, qui peut avoir changé depuis la commande. | Séparer les ajustements de stock des modifications de produit. Historiser les quantités réellement réservées et vérifier leur restitution. Code `backend/app/api/products.py:135`, `backend/app/api/v1/admin/routes.py:58`. |
| **Livraison et précommande** | L’API peut accepter une commande sans zone ni adresse et calculer des frais à zéro. Le délai de précommande affiché sur les fiches n’est pas appliqué lors de l’enregistrement. | Valider le mode de remise, la zone, l’adresse et la première date possible côté serveur. Code `backend/app/schemas/orders.py:21`, `backend/app/services/pricing.py:84`. |
| **Formulaires et réception** | Certains écrans affichent directement des tableaux d’erreurs FastAPI que React ne peut pas afficher comme du texte. Les contacts sont stockés, mais le tableau de bord ne fournit aucun écran de traitement des messages. | Convertir les erreurs API en messages lisibles. Rendre les devis et messages consultables par l’équipe. Code `frontend/app/(public)/contact/page.tsx:85`, `backend/app/api/v1/admin/routes.py:194`. |
| **Authentification et confidentialité** | Les secrets de développement restent acceptés si les variables correctes manquent. Le suivi des commandes met le numéro de téléphone dans l’URL. Certaines réponses exposent des détails d’erreurs internes. Le code ne limite pas le débit des tentatives de connexion admin ni celui des écritures publiques. | Refuser les valeurs de développement au démarrage en production. Éviter le téléphone dans l’URL, rendre les réponses d’erreur génériques et limiter le débit des routes publiques. Code `backend/app/core/config.py:74`, `backend/app/api/v1/public/orders.py:61`, `backend/app/api/v1/admin/routes.py:174`. |
| **Médias et hébergement gratuit** | Le déploiement Render écrit les photos importées dans `/tmp/yemma-media`. Un redémarrage ou un redéploiement peut effacer ces fichiers alors que leurs références restent en base. Sur le plan gratuit, l’API peut aussi devoir redémarrer après une période d’inactivité. | Placer les images dans un stockage persistant et tester leur présence après un redéploiement. Code `render.yaml:5` et `:28`. [Stockage Render](https://render.com/docs/disks) · [Limites du plan gratuit](https://render.com/docs/free) |
| **Dépendances** | Le frontend utilise Next.js `14.2.35`, une branche hors support. | Mettre à jour vers une branche LTS prise en charge et revérifier les parcours publics et admin. Code `frontend/package-lock.json`. [Politique de support Next.js](https://nextjs.org/support-policy) |

## Vérifications effectuées

- **21 tests backend réussis** sur SQLite en mémoire. Les tests existants ne valident pas l’enchaînement de la fiche produit publique jusqu’au tableau de bord.
- **Vérification TypeScript réussie** sans génération de fichiers.
- **Tests ciblés réussis** pour confirmer la présence de 23 identifiants de variantes construits côté frontend et reproduire les deux fausses confirmations avec une coupure réseau simulée.
- **Restent à vérifier** le parcours complet sur PostgreSQL, les écritures concurrentes et la configuration effective du site déployé.

## Checklist avant ouverture officielle

- [ ] Vérifier le statut des identifiants historiques et renouveler ceux qui sont encore valides.
- [ ] Retirer les confirmations fictives et conserver le panier ou le formulaire après une coupure.
- [ ] Relier la carte publique à la base et faire apparaître une commande test dans le tableau de bord.
- [ ] Relancer la même commande après une coupure et vérifier qu’une seule commande a été créée.
- [ ] Annuler une commande et vérifier que seules les quantités réservées sont restituées.
- [ ] Vérifier le stockage des images après redéploiement et la restauration d’une sauvegarde PostgreSQL.
- [ ] Envoyer un devis et un message de test, puis les retrouver dans le circuit utilisé par l’équipe.


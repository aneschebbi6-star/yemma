# Gestion des produits

## Configuration et lancement

Le backend utilise la base déjà configurée par `DATABASE_URL` et `DATABASE_URL_SYNC`.
En production, fournissez ces valeurs, `SECRET_KEY`, `ADMIN_EMAIL` et
`ADMIN_PASSWORD` dans l’environnement ou dans le fichier local `backend/.env`.
Ne versionnez pas ce fichier et remplacez les valeurs de développement par des
valeurs propres à l’environnement. `ALLOWED_ORIGINS` doit inclure l’origine du
frontend.

Avec Docker Compose, les migrations sont appliquées automatiquement au démarrage :

```powershell
docker compose up --build
```

Pour un lancement manuel, appliquez les migrations avant de lancer l’API :

```powershell
cd backend
python -m alembic upgrade head
python -m uvicorn app.main:app --reload --port 8000
```

Le frontend utilise `NEXT_PUBLIC_API_URL` (par défaut
`http://localhost:8000/api/v1`) :

```powershell
cd frontend
npm install
npm run dev
```

Connectez-vous sur `/admin/connexion`, puis ouvrez `/admin/produits`. Le compte
administrateur est créé par le script de seed du backend avec les paramètres
`ADMIN_EMAIL` et `ADMIN_PASSWORD`.

## API d’administration des produits

Les routes `/api/products` sont protégées par le jeton Bearer JWT émis par
`/api/v1/admin/auth/login`.

| Méthode | Route | Résultat |
| --- | --- | --- |
| GET | `/api/products` | Tous les produits, actifs et inactifs |
| POST | `/api/products/images` | Import de fichiers image en `multipart/form-data` |
| POST | `/api/products` | Création avec variantes et galerie |
| GET | `/api/products/{id}` | Détail complet |
| PUT | `/api/products/{id}` | Remplacement du produit, des variantes et des images |
| DELETE | `/api/products/{id}` | Suppression si aucune ligne de commande ne référence le produit |

Une suppression refusée pour cause d’historique de commande renvoie HTTP 409 :
désactivez alors le produit pour le retirer du catalogue public sans altérer
les commandes. Les catégories acceptées sont `snacks`, `plat`, `dessert` et
`packs`; les unités sont `piece`, `kilo` et `personne`. Les variantes et les
images existantes sont conservées lors d’une modification lorsqu’elles sont
renvoyées avec leur identifiant.

L’import d’images accepte jusqu’à 10 fichiers par requête, au format JPG, PNG
ou WEBP et de 10 Mo maximum chacun. Le backend vérifie le contenu des fichiers,
leur attribue un nom généré et les enregistre dans `MEDIA_ROOT` (par défaut
`/app/media`), servi sous `/media/`. Le formulaire peut envoyer plusieurs
fichiers depuis l’ordinateur et les joindre à la galerie avant d’enregistrer
le produit.

## Migration des données existantes

La migration Alembic `0002_product_management` ajoute les champs requis sans
recréer ni réinitialiser les tables. Les catégories et unités historiques sont
conservées : la catégorie normalisée et le goût sont laissés vides pour les
anciens produits afin de ne pas leur attribuer arbitrairement de nouvelles
valeurs. Ils restent visibles dans les anciennes catégories publiques jusqu'à
leur reclassement dans l'administration.

Pour réparer les données des produits de démonstration déjà présents (catégorie,
goût, unités, image principale et variante par défaut), lancez depuis la racine
du dépôt :

```powershell
python fix_crud.py
```

Le script applique d’abord toutes les migrations, puis vérifie que les unités
et les images/variantes par défaut respectent le contrat du CRUD.

La première image selon son ordre actuel devient l’image principale, et la
première variante existante devient la variante par défaut. Le suivi du stock
est désactivé pour les variantes existantes; leurs quantités initiales sont à
zéro. Lorsqu’il est activé pour une variante, le stock bloque les commandes
insuffisantes et est décrémenté dans la transaction de création de commande.
Les nouveaux produits nécessitent au moins une image principale. Les
suppression d’un produit et création d’une commande verrouillent le produit pour
éviter de perdre une référence de commande en cas d’opérations concurrentes.

## Affichage public

Les produits actifs apparaissent dans la carte via
`GET /api/v1/catalog/products`; cet endpoint accepte aussi `limit` (de 1 à 100).
L’accueil demande `limit=3` et affiche au maximum les trois premières créations
selon leur ordre de catalogue. Le menu complet reste sans limite. Les chemins
`/media/...` renvoyés par l’API sont résolus vers l’origine du backend côté
frontend afin que les images téléversées s’affichent aussi sur le site public.

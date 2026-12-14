# Déployer YEMMA avec Render, Vercel et Neon

Le backend FastAPI est hébergé sur Render, le frontend Next.js sur Vercel et la
base de données PostgreSQL reste sur Neon. Le fichier `render.yaml` configure
le service web Render.

## 1. Déployer l'API sur Render

1. Connectez le dépôt GitHub à Render, puis créez une ressource **Blueprint**
   depuis la racine du dépôt. Render détecte `render.yaml`.
2. Renseignez les variables demandées par le Blueprint :
   - `DATABASE_URL` : URL Neon poolée (hostname avec `-pooler`).
   - `DATABASE_URL_UNPOOLED` : URL Neon directe (sans `-pooler`).
   - `ALLOWED_ORIGINS` : origine Vercel, à renseigner après le premier
     déploiement du frontend.
3. `SECRET_KEY` et `ADMIN_PASSWORD` sont générés par Render. Consultez la
   valeur `ADMIN_PASSWORD` dans les variables du service pour vous connecter à
   l'administration. L'adresse initiale est `admin@yemma.tn`; changez-la dans
   Render avant le premier démarrage si nécessaire.

Le service utilise Python 3.12, applique les migrations Alembic et lance le
seed idempotent au démarrage. Il expose `/health` pour le contrôle de santé.
Le seed crée l'administrateur, les catégories et des produits de démonstration
uniquement s'ils n'existent pas déjà.

## 2. Déployer le frontend sur Vercel

1. Importez le même dépôt GitHub dans Vercel.
2. Réglez **Root Directory** sur `frontend` et gardez le preset **Next.js**.
   Laissez Vercel détecter les commandes de build par défaut.
3. Ajoutez `NEXT_PUBLIC_API_URL` aux variables d'environnement de production :
   `https://<URL-RENDER-DE-L-API>/api/v1`.
4. Lancez le déploiement. `NEXT_PUBLIC_API_URL` est intégré au frontend lors
   du build : relancez un déploiement après toute modification de cette URL.

## 3. Terminer le CORS

Dans les variables du service Render, définissez `ALLOWED_ORIGINS` avec
l'origine Vercel exacte, sans chemin, par exemple
`https://yemma.vercel.app`. Plusieurs origines peuvent être séparées par des
virgules. Incluez aussi votre domaine personnalisé s'il existe. Redéployez
l'API après le changement.

## Limites du plan gratuit Render

Le service gratuit utilise `/tmp/yemma-media`, un stockage éphémère. Les
images importées depuis le dashboard peuvent fonctionner, mais elles seront
perdues lors d'un redémarrage ou redéploiement et devront être importées à
nouveau. Les produits et leurs autres données restent dans Neon. Les services
gratuits Render peuvent également s'endormir après une période d'inactivité.
Pour conserver durablement les images, il faudra ensuite passer à un stockage
persistant ou à un stockage objet.

## Lancement local avec Docker Compose

Depuis la racine du dépôt :

```powershell
docker compose up --build
```

Le frontend est publié par défaut sur `http://localhost:3001` afin d'éviter
les conflits avec un serveur Next.js local déjà lancé sur le port 3000. Pour
choisir un autre port hôte, définissez `FRONTEND_PORT` dans un fichier `.env`
à la racine du dépôt, par exemple `FRONTEND_PORT=3000` si ce port est libre.

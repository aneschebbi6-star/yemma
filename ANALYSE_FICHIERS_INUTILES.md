# Analyse des fichiers inutiles — Projet YEMMA

Résumé des fichiers et dossiers **inutiles, dupliqués, temporaires ou suivis à tort dans Git**.

---

## 1. Scripts temporaires & fichiers « scratch » (racine)
Non utilisés par le frontend ni par le backend :
- `scratch_process_logos.py` — script ponctuel de découpe des logos (suivi dans Git)
- `scratch_create_light_logos.py` — script ponctuel de génération des variantes claires/dorées (suivi dans Git)
- `_asset_list.txt` — ancien inventaire texte généré manuellement (suivi dans Git)
- `fix_crud.py` — script ponctuel de réparation/migration de données en base (suivi dans Git ; à archiver ou supprimer une fois la base migrée)

---

## 2. Assets bruts, doublons et images/logos non référencés

### Dossiers entiers inutilisés
- `docsvir/` *(suivi dans Git, ~6,5 Mo)* — fichiers sources bruts déjà copiés dans `frontend/public/` :
  - `Festin marocain aux saveurs dorées.png` (doublon de `frontend/public/images/hero-festin-marocain.png`)
  - `Gemini_Generated_Image_nm7okznm7okznm7o.jpeg`
  - `Moroccan_tagine_food_commercial_20261016134618.mp4` (doublon de `frontend/public/videos/moroccan-tagine-commercial.mp4`)
- `frontend/imageprod/` *(non suivi dans Git, 9 images `.jpg.jpg`)* — les images utilisées par le catalogue sont dans `frontend/public/images/produits/` :
  - `briouates-poulet-amandes.jpg.jpg`, `harcha-beurre-miel.jpg.jpg`, `msemen-farci-poulet-harissa.jpg.jpg`, `msemen-nature-sucre.jpg.jpg`, `salade-carottes-charmoula.jpg.jpg`, `tajine-agneau-pruneaux-abricots.jpg.jpg`, `tajine-poulet-citron-olives.jpg.jpg`, `taktouka-tomate-poivron.jpg.jpg`, `zaalouk-aubergine-poivron.jpg.jpg`

### Logos et icônes inutilisés dans `frontend/public/`
Le composant `frontend/components/YemmaLogo.tsx` utilise un **SVG inline**. Seuls `favicon.ico`, `images/logo/logo-main.png` et `images/logo/logo-brand-sheet.jpg` sont référencés dans le code. Les **17 fichiers** suivants ne sont référencés nulle part :
- Dans `frontend/public/` :
  - `apple-touch-icon.png`
  - `favicon.png`
- Dans `frontend/public/images/logo/` :
  - `favicon-64.png`, `logo-gold.svg`, `logo-light.svg`, `logo-original.svg`, `logo.svg`
  - `logo-horizontal.jpg`, `logo-horizontal.png`, `logo-horizontal-gold.png`, `logo-horizontal-light.png`
  - `logo-icon.png`, `logo-icon-light.png`, `logo-icon-raw.jpg`
  - `logo-main.jpg`, `logo-main-light.png`, `logo-primary.jpg`

---

## 3. Fichiers parasites, vides ou issus d'erreurs
- `backend/C/Users/ANES/Desktop/yemma/backend/media/` — dossier parasite (chemin Windows/WSL mal interprété) contenant 4 images uploadées (`0be65f2787ac48f38d55c13c980b91af.png`, `5c00450e48f649438fabde258ca07ae7.png`, `be3f0c63a19746e89c9fd88f4eeb9a37.jpg`, `c7192037ccbf4505b9b49a9092ed8153.jpg`)
- `backend/package-lock.json` — lockfile npm vide (`"packages": {}`) dans un backend Python
- `docs/gestion-commandes.md` — fichier vide (0 octet)
- `frontend/.claude/launch.json` — configuration locale spécifique à Claude (non suivie dans Git)

---

## 4. Caches, builds et environnements dupliqués
- `backend/**/__pycache__/*.pyc` *(46 fichiers `.pyc` suivis dans Git)* — à désindexer et ajouter au `.gitignore`
- `frontend/tsconfig.tsbuildinfo` *(suivi dans Git)* — cache TypeScript à désindexer et ajouter au `.gitignore`
- `venv/` (racine) **et** `backend/venv/` — deux environnements virtuels Python (un seul suffit)
- `.pytest_cache/` (racine) **et** `backend/.pytest_cache/` — caches pytest locaux

---

## 5. À conserver ou supprimer selon votre workflow
- `PLAN_COMPLET_YEMMA_V1_V2.md` — document de planification initial (utile uniquement comme archive)
- `package.json`, `package-lock.json`, `node_modules/`, `neon.ts` (racine) — utilisés uniquement pour la CLI Neon (`@neon/config`, `@neon/env`) et le script `npm --prefix frontend run build`

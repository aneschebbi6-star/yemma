# YEMMA — Plan complet de réalisation de l’application web

**Marque :** YEMMA — Cuisine marocaine authentique  
**Marché initial :** Tunisie  
**Stack technique :** Next.js + TypeScript, FastAPI + Python, PostgreSQL  
**Approche produit :** V1 (MVP commercial) puis V2 (évolution avancée)  
**Version du document :** 1.0 — 11 octobre 2026

---

## 1. Objectif du projet

L’objectif est de transformer YEMMA en une marque de traiteur marocain reconnue en Tunisie grâce à une identité digitale cohérente et une application web professionnelle.

Le site doit présenter les spécialités marocaines de la marque, faciliter les demandes et commandes, rassurer les clients et donner au propriétaire un espace privé pour gérer les produits, les commandes et les demandes événementielles.

Le projet sera développé avec :

- **Next.js** pour le site public et l’interface d’administration.
- **FastAPI** pour l’API et la logique métier.
- **PostgreSQL** pour les données structurées.
- Un stockage adapté pour les photos et médias produits.

Le backend original d’un autre site n’est pas concerné : YEMMA sera construit selon ses propres besoins métier.

## 2. Vision produit et objectifs commerciaux

### 2.1 Mission

Présenter la gastronomie marocaine de manière élégante et contemporaine, et transformer les visiteurs provenant d’Instagram, de Google ou de recommandations en clients et en demandes de devis.

### 2.2 Public cible

- Particuliers et familles.
- Amateurs de cuisine marocaine en Tunisie.
- Personnes qui organisent des fêtes ou événements privés.
- Entreprises recherchant des plateaux ou prestations traiteur.
- Clients qui découvrent YEMMA sur les réseaux sociaux.

### 2.3 Objectifs mesurables

- Faciliter la consultation du menu depuis un téléphone.
- Réduire les échanges nécessaires pour obtenir les informations essentielles.
- Centraliser les commandes et les demandes de devis.
- Permettre au propriétaire de mettre à jour le menu sans modifier le code.
- Mesurer les visites, les clics vers WhatsApp et les commandes envoyées.
- Préparer une base technique évolutive pour de futures fonctionnalités.

Les objectifs chiffrés — trafic, taux de conversion et volume de commandes — seront définis après l’observation des performances de départ.

## 3. Identité de marque et direction artistique

Le site doit utiliser le logo YEMMA fourni et conserver une identité homogène sur le site, Instagram, les documents commerciaux et les visuels de campagne.

### 3.1 Palette indicative

| Couleur | Code | Usage |
|---|---|---|
| Vert profond | `#073F30` | Couleur principale, titres et navigation |
| Or chaud | `#B98A3D` | Détails premium, filets et accents |
| Terracotta | `#B64A2C` | Accent secondaire inspiré du logo |
| Ivoire | `#F8F4EA` | Fonds principaux |
| Noir doux | `#252525` | Texte courant |

Les couleurs sont indicatives et devront être validées à partir des fichiers définitifs du logo.

### 3.2 Principes UI/UX

- Style gastronomique, chaleureux, raffiné et minimaliste.
- Photographies réelles et appétissantes des produits.
- Typographie éditoriale élégante pour les titres et police lisible pour le corps du texte.
- Mise en page mobile-first : la majorité des visiteurs venant potentiellement d’Instagram, l’expérience mobile est prioritaire.
- Navigation courte et appels à l’action visibles.
- Animations discrètes, sans ralentir le chargement.
- États de chargement, erreurs, confirmations et états vides soignés.
- Contrastes suffisants et navigation clavier de base.
- Aucun faux témoignage, label, ingrédient ou engagement commercial non confirmé.

### 3.3 Éléments de marque à produire

- Logo principal et variantes adaptées aux fonds clairs et sombres.
- Icône de site et avatar social.
- Palette et règles typographiques.
- Modèles de publications et stories Instagram.
- Style des photos produits.
- Ton rédactionnel et descriptions de produits.

La production complète de contenu social peut faire l’objet d’un lot marketing distinct du développement web.

## 4. Périmètre fonctionnel global

### 4.1 Site public

- Accueil avec présentation de la marque et produits mis en avant.
- Menu/catalogue organisé par catégories.
- Fiches détaillées de produits.
- Présentation de l’histoire et du savoir-faire de YEMMA.
- Page traiteur événementiel.
- Page livraison et modalités de commande.
- Contact et accès à WhatsApp Business.
- Panier et formulaire de commande dans la V1.
- Pages légales nécessaires.
- Référencement naturel de base.

### 4.2 Catalogue et produits

Chaque produit peut contenir :

- Nom, slug, description et catégorie.
- Une ou plusieurs images.
- Prix et unité de vente : pièce, kilogramme, portion, personne ou plateau selon l’offre réelle.
- Formats ou variantes, si nécessaire.
- Disponibilité.
- Délai de précommande éventuel.
- Ingrédients et allergènes, uniquement s’ils sont fournis et validés.
- Informations de conservation, si utiles et confirmées.

Les produits, catégories, prix et disponibilités seront gérés depuis l’administration et récupérés via l’API.

### 4.3 Commandes

- Panier avec ajout, retrait et modification des quantités.
- Coordonnées du client.
- Adresse ou zone de livraison.
- Date souhaitée si la précommande est proposée.
- Frais de livraison calculés selon les règles définies.
- Total recalculé côté serveur.
- Confirmation de commande par le traiteur.
- Suivi de statut depuis le dashboard.

Le paiement en ligne n’est pas obligatoire pour la V1. Les moyens de paiement réellement proposés doivent être validés avec le client.

### 4.4 Traiteur événementiel et devis

Le formulaire doit recueillir les informations utiles :

- Nom et moyen de contact.
- Type d’événement.
- Date souhaitée.
- Nombre approximatif de personnes.
- Produits ou formule recherchés.
- Zone ou lieu de livraison/prestation.
- Budget indicatif facultatif.
- Message complémentaire.

Une demande de devis ne vaut pas confirmation de commande. Elle doit disposer de son propre statut et de son propre suivi.

### 4.5 Administration

- Tableau de bord simple.
- Gestion des produits, images, catégories et variantes.
- Gestion des prix et disponibilités.
- Gestion des commandes et changements de statut.
- Gestion des demandes de devis et messages de contact.
- Paramétrage des zones et frais de livraison.
- Gestion des coordonnées et liens sociaux.
- Export CSV des commandes, si nécessaire.

---

## 5. Architecture technique retenue

### 5.1 Vue générale

```text
Client / Administrateur
          |
          v
Frontend Next.js + TypeScript
          |
          v
       API REST
       FastAPI
          |
          +--------- PostgreSQL
          |
          +--------- Stockage d’images
          |
          +--------- E-mail / notifications
          |
          +--------- WhatsApp Business (lien ou intégration ultérieure)
```

### 5.2 Frontend — Next.js

Technologies proposées :

- Next.js avec App Router.
- TypeScript.
- Tailwind CSS.
- Composants accessibles, par exemple shadcn/ui si adapté.
- React Hook Form et Zod pour les formulaires côté interface.
- TanStack Query si nécessaire pour les requêtes client et le cache.
- Playwright pour les tests des parcours critiques.

Responsabilités :

- Pages publiques et navigation.
- Catalogue, fiches produits et panier.
- Formulaires de commande, contact et devis.
- Dashboard administrateur.
- SEO technique et métadonnées.
- Gestion des états de chargement et d’erreur.

Next.js ne doit pas devenir un second backend métier. Les règles finales de prix, disponibilité, frais de livraison et validation de commande restent dans FastAPI.

### 5.3 Backend — FastAPI

Technologies proposées :

- Python 3.12 ou version stable compatible choisie au démarrage.
- FastAPI.
- Pydantic v2.
- SQLAlchemy 2.
- Alembic pour les migrations.
- PostgreSQL.
- Pytest pour les tests.
- Ruff pour le lint et le formatage.
- Documentation OpenAPI générée par FastAPI.

Responsabilités :

- Catalogue, catégories et variantes.
- Calcul des prix et frais de livraison.
- Création et gestion des commandes.
- Demandes de devis et messages de contact.
- Authentification et autorisations administrateur.
- Accès à la base et validation des données.

### 5.4 Infrastructure

- Docker et Docker Compose pour le développement local.
- Hébergement séparé ou compatible pour Next.js et FastAPI.
- PostgreSQL avec sauvegardes.
- Stockage externe compatible S3 pour les images en production.
- HTTPS et domaine personnalisé.
- Variables d’environnement distinctes par environnement.
- Logs et surveillance des erreurs.

Redis, des workers asynchrones et une architecture de microservices ne sont pas nécessaires par défaut dans la V1. Ils pourront être ajoutés si le volume ou les besoins les justifient.

## 6. Organisation du dépôt

```text
yemma/
├── frontend/
│   ├── app/
│   │   ├── (public)/
│   │   │   ├── page.tsx
│   │   │   ├── menu/
│   │   │   ├── produits/[slug]/
│   │   │   ├── notre-histoire/
│   │   │   ├── evenementiel/
│   │   │   ├── livraison/
│   │   │   ├── contact/
│   │   │   ├── panier/
│   │   │   └── commande/
│   │   └── admin/
│   │       ├── connexion/
│   │       └── dashboard/
│   ├── components/
│   ├── features/
│   ├── lib/
│   ├── hooks/
│   ├── types/
│   └── public/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── api/v1/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── repositories/
│   │   ├── db/
│   │   └── utils/
│   ├── tests/
│   ├── alembic/
│   ├── requirements.txt
│   └── .env.example
├── docs/
├── compose.yaml
└── README.md
```

La structure est une base de départ : elle doit rester simple et éviter de multiplier les couches sans nécessité.

## 7. Pages et parcours utilisateur

### 7.1 Accueil — `/`

Sections recommandées :

1. Header avec logo, navigation, panier et bouton de commande.
2. Hero avec photographie culinaire, promesse de marque et bouton « Découvrir le menu ».
3. Sélection de produits signature.
4. Catégories principales.
5. Histoire et savoir-faire de YEMMA.
6. Offre traiteur événementiel.
7. Informations de livraison.
8. Témoignages authentiques, si disponibles.
9. Accès Instagram.
10. Appel à l’action final et footer.

### 7.2 Menu — `/menu`

- Liste des produits actifs et publiés.
- Filtrage par catégorie.
- Recherche si le catalogue le justifie.
- Prix et unité clairement affichés.
- Indication de disponibilité.
- Accès à la fiche produit et ajout au panier.

### 7.3 Fiche produit — `/produits/[slug]`

- Galerie d’images.
- Nom et description.
- Prix, unité et variantes.
- Disponibilité et délai de précommande éventuel.
- Ingrédients et allergènes validés.
- Quantité.
- Bouton d’ajout au panier.
- Produits similaires si cela apporte une réelle valeur.

### 7.4 Notre histoire — `/notre-histoire`

Présenter l’origine de la marque, son approche de la gastronomie marocaine, sa vision et son savoir-faire. Le contenu doit être fourni ou validé par le client.

### 7.5 Événementiel — `/evenementiel`

Présenter les prestations de groupe et le formulaire de demande de devis. Les offres, capacités et engagements doivent correspondre à l’activité réelle.

### 7.6 Livraison — `/livraison`

Présenter les zones desservies, frais, délais, minimum de commande éventuel, précommandes, moyens de paiement et règles d’annulation. Les paramètres commerciaux doivent être configurables dans le dashboard.

### 7.7 Contact — `/contact`

- WhatsApp Business.
- E-mail professionnel.
- Liens sociaux.
- Formulaire de contact.
- Horaires ou délais de réponse si définis.

Ne pas présenter YEMMA comme un restaurant avec salle si l’activité fonctionne uniquement en livraison ou traiteur.

### 7.8 Panier et commande — `/panier`, `/commande`

- Modifier les quantités et variantes.
- Afficher sous-total, frais de livraison et total.
- Collecter les coordonnées nécessaires.
- Choisir une zone de livraison.
- Choisir une date souhaitée si cette fonction est proposée.
- Confirmer la demande de commande.

Le backend recalcule toujours le prix et les frais de livraison à partir des données en base. Le total transmis par le navigateur ne doit jamais être considéré comme fiable.

---

## 8. Dashboard administrateur

### 8.1 Tableau de bord

- Commandes récentes.
- Commandes à confirmer.
- Commandes en préparation ou prêtes.
- Demandes de devis non traitées.
- Produits indisponibles.
- Chiffres simples sur une période choisie, calculés depuis les données réelles.

### 8.2 Produits et catégories

L’administrateur peut créer, modifier, publier, dépublier ou désactiver des produits, gérer leurs images, catégories, prix, unités, variantes et disponibilités.

Les catégories peuvent avoir un nom, un slug, une description, une image et un ordre d’affichage.

### 8.3 Commandes

Chaque commande contient un numéro unique, les coordonnées nécessaires, les articles, variantes, quantités, prix historiques, frais de livraison, total, statut et notes internes.

Statuts proposés :

`En attente` → `Confirmée` → `En préparation` → `Prête` → `En livraison` → `Livrée`

`Annulée` et `Refusée` sont des issues distinctes. Les règles de modification et les effets sur les statistiques doivent être définis.

### 8.4 Demandes de devis

Statuts proposés :

- Nouvelle demande.
- En cours de traitement.
- Devis envoyé.
- Accepté.
- Refusé.
- Clôturé.

Le dashboard permet de consulter les demandes, ajouter des notes et suivre la réponse apportée.

### 8.5 Paramètres

- Coordonnées et liens sociaux.
- Zones de livraison et frais.
- Minimum de commande éventuel.
- Conditions et délais de commande.
- Paramètres commerciaux modifiables.

Les actions administratives sensibles doivent être protégées et, si nécessaire, enregistrées dans un journal d’audit.

## 9. Modèle de données initial

| Entité | Champs principaux |
|---|---|
| `AdminUser` | id, email, password_hash, role, is_active, created_at |
| `Category` | id, name, slug, description, image_url, is_active, sort_order |
| `Product` | id, category_id, name, slug, description, is_published, is_available |
| `ProductImage` | id, product_id, image_url, alt_text, sort_order |
| `ProductVariant` | id, product_id, name, price, unit, is_available |
| `Customer` | id, name, phone, email facultatif, created_at |
| `Order` | id, order_number, customer_id, status, payment_status, totals, dates |
| `OrderItem` | id, order_id, product_id, variant_name, quantity, unit_price, line_total |
| `DeliveryZone` | id, name, fee, is_active, minimum_order facultatif |
| `QuoteRequest` | id, contact, event_type, event_date, guest_count, status, notes |
| `ContactRequest` | id, name, contact, message, status, created_at |
| `SiteSetting` | id, key, value, updated_at |

### Règles de modélisation

- Enregistrer les prix historiques dans les lignes de commande.
- Enregistrer les frais de livraison et le total réellement appliqués.
- Utiliser `Decimal` ou un type numérique adapté pour les montants, pas les flottants binaires.
- Conserver l’historique utile et éviter la suppression définitive de données commerciales sans raison.
- Utiliser Alembic pour les migrations.
- Stocker les fichiers dans un service de médias et conserver leurs références en base.
- Affiner le modèle selon les unités vendues : pièce, kilogramme, portion, personne ou plateau.

## 10. API FastAPI initiale

Toutes les routes seront versionnées sous `/api/v1`.

### 10.1 Catalogue public

| Méthode | Endpoint | Fonction |
|---|---|---|
| `GET` | `/api/v1/categories` | Lister les catégories publiques |
| `GET` | `/api/v1/products` | Lister et filtrer les produits |
| `GET` | `/api/v1/products/{slug}` | Détail d’un produit |

### 10.2 Commandes et demandes

| Méthode | Endpoint | Fonction |
|---|---|---|
| `POST` | `/api/v1/orders` | Créer une commande |
| `GET` | `/api/v1/orders/{order_number}` | Consultation contrôlée d’une commande |
| `POST` | `/api/v1/quote-requests` | Envoyer une demande de devis |
| `POST` | `/api/v1/contact` | Envoyer un message |

L’accès aux commandes doit protéger les coordonnées privées : connaître un numéro de commande ne doit pas suffire à consulter les informations personnelles.

### 10.3 Administration

| Méthode | Endpoint | Fonction |
|---|---|---|
| `POST` | `/api/v1/admin/auth/login` | Connexion administrateur |
| `POST` | `/api/v1/admin/auth/logout` | Déconnexion |
| `GET` | `/api/v1/admin/dashboard` | Statistiques |
| `GET/POST` | `/api/v1/admin/products` | Lister/créer des produits |
| `PATCH` | `/api/v1/admin/products/{id}` | Modifier un produit |
| `GET/POST` | `/api/v1/admin/categories` | Lister/créer des catégories |
| `GET` | `/api/v1/admin/orders` | Lister et filtrer les commandes |
| `PATCH` | `/api/v1/admin/orders/{id}` | Modifier un statut autorisé |
| `GET/POST` | `/api/v1/admin/quote-requests` | Gérer les demandes de devis |
| `GET/PATCH` | `/api/v1/admin/settings` | Lire/modifier les paramètres autorisés |

Les endpoints d’images et les opérations de modification ou désactivation des catégories seront ajoutés selon les écrans retenus.

## 11. Authentification et sécurité

- Authentification administrateur avec mots de passe hachés de manière sûre.
- Cookies `HttpOnly`, `Secure` en production et politique `SameSite` adaptée si l’authentification repose sur une session web.
- Protection CSRF adaptée au mécanisme d’authentification.
- Vérification des autorisations dans FastAPI, pas uniquement dans l’interface.
- Limitation de débit sur la connexion et les formulaires publics.
- Validation côté backend de toutes les entrées.
- Contrôle du type et de la taille des images téléchargées.
- Secrets stockés dans les variables d’environnement, jamais dans Git.
- CORS limité aux domaines autorisés.
- Sauvegardes de PostgreSQL et procédure de restauration testée.
- Collecte minimale des données personnelles et respect des obligations applicables.

La V1 n’a pas besoin d’un système complexe de rôles si un seul administrateur gère le site. Des rôles supplémentaires pourront être ajoutés en V2 si plusieurs employés doivent disposer de droits différents.

## 12. SEO, performance et mesure

- Métadonnées uniques par page.
- Titres et descriptions pertinents pour les produits et services.
- URLs lisibles et stables.
- Sitemap XML et `robots.txt`.
- Images optimisées et textes alternatifs descriptifs.
- Pages d’erreur personnalisées.
- Intégration de Google Search Console.
- Mesure des visites et des clics vers WhatsApp, en respectant les règles de confidentialité.
- Optimisation du chargement mobile.

Des expressions ciblées pourront inclure, selon les zones réellement desservies, « cuisine marocaine en Tunisie », « traiteur marocain à Tunis » et « spécialités marocaines pour événements ». Aucun classement SEO ne peut être garanti.

## 13. Tests et critères d’acceptation

### Frontend

- Navigation mobile, tablette et ordinateur.
- Panier, formulaires, validations et messages d’erreur.
- États vides et pages introuvables.
- Accessibilité de base et cohérence visuelle.

### Backend

- Validation des données et permissions.
- Calcul des prix et frais de livraison.
- Création et changement de statut d’une commande.
- Disponibilité des produits.
- Réponses d’erreur cohérentes.

### Parcours de recette obligatoire

1. L’administrateur crée un produit.
2. Le produit apparaît sur le site public.
3. Un client l’ajoute au panier et envoie une commande.
4. Le backend recalcule le prix et enregistre la commande.
5. La commande apparaît dans le dashboard.
6. L’administrateur modifie son statut.
7. Un visiteur non autorisé ne peut pas consulter les données privées.

Pytest sera utilisé pour le backend et Playwright pour les parcours de bout en bout prioritaires.

---

# 14. Stratégie de livraison : V1 et V2

Le projet doit être livré en deux versions clairement séparées. La **V1** doit être utile commercialement et fiable sans être surchargée. La **V2** ajoutera les automatisations et fonctions avancées après validation de l’usage réel.

## 14.1 V1 — MVP commercial

### Objectif de la V1

Mettre rapidement en ligne un site élégant qui présente les produits, transforme les visiteurs en demandes et permet au propriétaire de gérer le menu et les commandes sans intervention technique.

### Fonctionnalités incluses

**Site public**

- Accueil avec identité YEMMA.
- Menu et catégories dynamiques.
- Fiches produits avec photos, descriptions, prix, unités et variantes simples.
- Page Notre histoire.
- Page Traiteur événementiel.
- Page Livraison.
- Page Contact.
- Liens vers Instagram et WhatsApp Business.
- Responsive mobile-first.
- SEO de base.

**Commande**

- Panier.
- Formulaire de commande sans compte client obligatoire.
- Coordonnées, zone et adresse de livraison.
- Calcul serveur des prix et frais de livraison.
- Confirmation manuelle par le traiteur.
- Statuts de commande simples.
- Pas de paiement en ligne obligatoire au lancement.

**Dashboard**

- Connexion administrateur sécurisée.
- Gestion des produits, images, catégories, prix et disponibilité.
- Gestion des commandes.
- Gestion des demandes de devis et contacts.
- Configuration des zones et frais de livraison.
- Modification des coordonnées et liens sociaux.

**Technique et qualité**

- Next.js + TypeScript.
- FastAPI + PostgreSQL.
- Migrations de base de données.
- Validation backend.
- Tests des calculs, commandes et autorisations.
- Sauvegardes et déploiement HTTPS.
- Fichier `.env.example` et documentation de démarrage.

### Ce qui est volontairement reporté après la V1

- Paiement en ligne intégré.
- Comptes et espace client complet.
- Programme de fidélité et coupons avancés.
- Notifications SMS ou WhatsApp automatisées.
- Gestion de stock avancée.
- Multi-langue complet, sauf besoin confirmé au lancement.
- CRM complexe.
- Assistant IA.
- Application mobile dédiée.
- Suivi de livraison en temps réel.

### Critères de réussite de la V1

- Le client peut consulter le menu et comprendre les prix.
- Le parcours fonctionne sur téléphone.
- Une commande envoyée est enregistrée correctement.
- Le propriétaire peut modifier le menu et traiter les commandes.
- Les demandes de devis sont centralisées.
- Les prix et frais de livraison ne peuvent pas être manipulés par le navigateur.
- Le site est indexable et les coordonnées de contact fonctionnent.

## 14.2 V2 — Automatisation et croissance

### Objectif de la V2

Améliorer la conversion, automatiser les opérations répétitives et donner aux clients réguliers une expérience plus complète.

### Fonctionnalités envisageables

**Espace client**

- Création de compte et connexion.
- Historique des commandes.
- Adresses enregistrées.
- Répétition d’une commande précédente.
- Suivi des commandes selon les informations disponibles.

**Paiement**

- Intégration d’un prestataire adapté au marché tunisien et aux moyens de paiement retenus.
- Paiement en ligne ou acompte lorsque cela correspond au processus commercial.
- Webhooks signés et idempotents.
- Statuts de paiement distincts des statuts de préparation.
- Gestion documentée des remboursements et annulations.

**Automatisation des communications**

- E-mails transactionnels de confirmation.
- Notifications de changement de statut.
- Rappels pour les demandes en attente.
- Intégration WhatsApp Business via une solution autorisée, si utile et budgétée.
- Modèles de messages modifiables et consentement adapté.

**Gestion commerciale avancée**

- Codes promotionnels et campagnes saisonnières.
- Packs et menus événementiels.
- Gestion plus précise des précommandes et capacités de production.
- Export et rapports avancés.
- Rôles administratifs si plusieurs employés utilisent le dashboard.
- Journal d’audit plus détaillé.

**Marketing et analyse**

- Suivi du tunnel : visite, fiche produit, ajout au panier, commande envoyée.
- Campagnes UTM et analyse des sources de trafic.
- SEO enrichi et données structurées adaptées.
- Pages ou offres saisonnières.
- Avis clients authentiques et modération.

**Fonctions optionnelles à évaluer**

- Assistant FAQ basé sur des informations validées.
- Programme de fidélité.
- Gestion de stock avancée.
- Intégration CRM ou comptable.
- Gestion de plusieurs villes avec règles de livraison distinctes.
- Interface multilingue complète si la demande client le justifie.

### Conditions avant de commencer la V2

- La V1 est stable en production.
- Le propriétaire utilise réellement le dashboard.
- Les parcours de commande et de devis ont été observés.
- Les problèmes prioritaires et les indicateurs sont identifiés.
- Le budget, le prestataire de paiement et les règles d’annulation sont validés.
- Chaque nouvelle fonctionnalité a un objectif métier clair.

---

## 15. Phases de réalisation et estimation

Les estimations ci-dessous sont indicatives et supposent que le client fournit rapidement les textes, les prix, les photos et les décisions commerciales.

| Phase | Travaux | Estimation indicative |
|---|---|---|
| 0. Cadrage | Offre, menu, livraison, contenus, critères d’acceptation | 2–3 jours |
| 1. Identité et UX | Direction artistique, maquettes clés, responsive | 3–5 jours |
| 2. Fondations | Next.js, FastAPI, PostgreSQL, migrations, environnements | 3–5 jours |
| 3. Site public | Accueil, menu, fiches, pages de marque et contact | 1–2 semaines |
| 4. Catalogue et commandes | API, panier, calcul serveur, enregistrement | 1–2 semaines |
| 5. Dashboard | Connexion, produits, catégories, commandes, devis | 1–2 semaines |
| 6. Recette V1 | Tests, sécurité, SEO, corrections et déploiement | 4–7 jours |
| 7. V2 | Paiement, comptes, automatisations et analyses | À estimer après la V1 |

### Estimation globale indicative

- **V1 par une personne :** environ 5 à 8 semaines selon l’expérience, les contenus et le niveau de finition.
- **V1 par une petite équipe :** environ 3 à 5 semaines si le travail est bien réparti et les décisions rapides.
- **V2 :** généralement plusieurs semaines supplémentaires, à chiffrer selon les fonctions retenues.

Ces estimations ne constituent pas un engagement contractuel. Le périmètre, la disponibilité des contenus, l’hébergement et les intégrations externes peuvent modifier le calendrier.

## 16. Déploiement et maintenance

### Environnements

- Développement local avec Docker Compose.
- Préproduction pour tester les changements.
- Production avec base de données et stockage séparés.

### Mise en production

1. Configurer le domaine et HTTPS.
2. Définir les variables d’environnement de production.
3. Déployer le frontend et l’API.
4. Exécuter les migrations contrôlées.
5. Créer le compte administrateur initial de manière sécurisée.
6. Vérifier les formulaires, commandes, e-mails et liens de contact.
7. Configurer les sauvegardes et la surveillance.
8. Effectuer une recette complète sur mobile et ordinateur.

### Maintenance

- Mises à jour de sécurité.
- Surveillance des erreurs.
- Vérification périodique des sauvegardes.
- Corrections et petites améliorations.
- Mise à jour du menu, des photos et des informations commerciales.

La maintenance continue et la production de contenu marketing peuvent être prévues dans un contrat distinct.

## 17. Points à confirmer avec le client

- Nom définitif et usage du logo YEMMA.
- Menu, prix, unités, variantes et formats exacts.
- Photos et droits d’utilisation des médias.
- Zones desservies et frais de livraison.
- Délais de commande et règles de précommande.
- Moyens de paiement acceptés au lancement.
- Processus de confirmation et d’annulation.
- Besoins en devis événementiels.
- Coordonnées officielles et liens sociaux.
- Langues nécessaires au lancement.
- Hébergement, nom de domaine et budget de maintenance.
- Fonctions souhaitées pour la V2.

## 18. Ordre de démarrage recommandé

1. Valider l’offre, le menu, les prix et les règles de livraison.
2. Valider le logo, la palette et les maquettes mobile-first.
3. Initialiser le dépôt Next.js + FastAPI + PostgreSQL.
4. Créer les modèles et endpoints des catégories et produits.
5. Construire le site public connecté à l’API.
6. Développer le panier et la création de commande avec recalcul serveur.
7. Construire le dashboard pour gérer les produits et les commandes.
8. Ajouter les demandes de devis et le formulaire de contact.
9. Tester les parcours, sécuriser et déployer la V1.
10. Observer l’usage réel et prioriser les fonctions de V2.

## 19. Prompt de référence pour un agent de développement

> Tu es un développeur full-stack senior chargé de développer l’application web de **YEMMA — Cuisine marocaine authentique**, une marque de traiteur marocain opérant en Tunisie.
>
> **Stack obligatoire :** Next.js App Router, TypeScript, Tailwind CSS, FastAPI, Python, Pydantic, SQLAlchemy 2, PostgreSQL et Alembic.
>
> **Objectif prioritaire :** livrer une V1 fonctionnelle avant de développer les fonctions avancées de V2.
>
> La V1 comprend le site public responsive, l’accueil, le menu dynamique, les fiches produits, les pages Notre histoire, Événementiel, Livraison et Contact, un panier, un formulaire de commande, les demandes de devis et un dashboard administrateur sécurisé permettant de gérer produits, catégories, prix, disponibilités, commandes et frais de livraison.
>
> Le backend FastAPI est la source de vérité pour les prix, la disponibilité et les frais de livraison. Recalcule tous les montants côté serveur et conserve les prix historiques dans les commandes. Le paiement en ligne n’est pas obligatoire dans la V1.
>
> Respecte l’identité visuelle fournie : vert profond `#073F30`, or chaud `#B98A3D`, terracotta `#B64A2C`, ivoire `#F8F4EA` et texte sombre `#252525`. Crée une expérience élégante, gastronomique, minimaliste et mobile-first. N’invente pas de témoignages ni d’informations commerciales.
>
> Protège toutes les routes d’administration, valide les données côté backend, utilise des migrations Alembic, conserve les secrets dans l’environnement et ajoute des tests pour les commandes, les prix, les permissions et la disponibilité. Prévois SEO de base, documentation de démarrage, `.env.example`, sauvegardes et déploiement HTTPS.
>
> Travaille par phases et ne développe pas toutes les fonctions simultanément. Commence par analyser le dépôt existant, proposer l’architecture et les modèles, puis implémente une phase à la fois avec tests et vérification fonctionnelle. Ne supprime pas de code existant sans l’avoir examiné.
>
> La V2 pourra ajouter, après validation de la V1, les comptes clients, paiements en ligne, notifications automatisées, promotions, fidélité, rapports avancés, CRM, assistant FAQ et fonctions avancées de livraison.

## Conclusion

La stratégie recommandée est de lancer d’abord une **V1 claire, fiable et utile commercialement** : une belle vitrine, un menu administrable, un parcours de commande simple et un dashboard efficace. La **V2** doit s’appuyer sur les besoins réellement observés après le lancement, plutôt que d’ajouter trop tôt des fonctions coûteuses ou difficiles à maintenir.

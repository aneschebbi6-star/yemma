/**
 * Catalogue statique Yemma — aucune dépendance au backend.
 *
 * Prix enregistrés au 30 novembre 2026 ; prix du msemen mis à jour le 2 décembre 2026.
 * Les variantes avec `price_to_confirm: true` ont un prix estimé ou historique
 * qu'il faut valider avant publication. Les produits avec `image_to_confirm: true`
 * utilisent l'image la plus proche disponible dans /images/produits.
 */
import { Category, Product, ProductVariant } from '@/types';

const IMG = '/images/produits';

export const STATIC_CATEGORIES: Category[] = [
  { id: 1, name: 'Snacks', slug: 'snacks', description: 'Msemen, briouates et harcha.', sort_order: 1 },
  { id: 2, name: 'Plats', slug: 'plats', description: 'Tajines, couscous et bastilla.', sort_order: 2 },
  { id: 3, name: 'Salades', slug: 'salades', description: 'Salades cuites marocaines.', sort_order: 3 },
];

/** Ordre d'affichage des catégories du menu. */
export const CATEGORY_ORDER: Record<string, number> = { snacks: 1, plats: 2, salades: 3 };

let variantSeq = 0;

function v(
  productSlug: string,
  name: string,
  price: number,
  unit: string,
  opts: { isDefault?: boolean; toConfirm?: boolean; filling?: string } = {},
): ProductVariant {
  variantSeq += 1;
  const key = opts.filling ? `${opts.filling} ${name}` : name;
  return {
    id: variantSeq,
    public_id: `${productSlug}--${key.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
    filling: opts.filling,
    price,
    unit,
    is_available: true,
    in_stock: true,
    is_default: opts.isDefault ?? false,
    sort_order: variantSeq,
    price_to_confirm: opts.toConfirm ?? false,
  };
}

function img(id: number, file: string, alt: string) {
  return [{ id, image_url: `${IMG}/${file}`, alt_text: alt, sort_order: 1, is_main: true }];
}

export const STATIC_PRODUCTS: Product[] = [
  // ───────────── 1. Snacks : msemen, briouates, harcha ─────────────
  {
    id: 1,
    public_id: 'msemen',
    name: 'Msemen',
    slug: 'msemen',
    category: 'snacks',
    category_id: 1,
    taste: 'Nature ou farci',
    description:
      'Msemen feuilleté maison, préparé avec beurre animal, huile d’olive et huile de tournesol. À déguster nature ou farci au poulet ou au thon : choisissez votre farce et votre taille.',
    ingredients:
      'Farine, semoule, beurre animal, huile d’olive, huile de tournesol, sel. Farce selon le choix (voir ci-dessous).',
    allergens: 'Gluten, lait. Poisson pour la farce au thon.',
    is_available: true,
    images: img(1, 'msemen.jpg', 'Msemen maison'),
    fillings: [
      {
        name: 'Nature',
        description: 'Non farci. Préparé avec beurre animal, huile d’olive et huile de tournesol.',
      },
      {
        name: 'Poulet',
        description:
          'Escalope de poulet, poivron vert, oignon caramélisé, fromage fondu en triangle et harissa 100 % maison en option.',
      },
      {
        name: 'Thon',
        description: 'Thon, mozzarella traditionnelle et harissa 100 % maison en option.',
      },
    ],
    variants: [
      v('msemen', '10 cm', 1.599, 'piece', { filling: 'Nature', isDefault: true }),
      v('msemen', '15 cm', 2.099, 'piece', { filling: 'Nature' }),
      v('msemen', '18 cm', 2.399, 'piece', { filling: 'Nature' }),
      v('msemen', '10 cm', 3.999, 'piece', { filling: 'Poulet' }),
      v('msemen', '15 cm', 6.999, 'piece', { filling: 'Poulet' }),
      v('msemen', '18 cm', 7.999, 'piece', { filling: 'Poulet' }),
      v('msemen', '10 cm', 3.499, 'piece', { filling: 'Thon' }),
      v('msemen', '15 cm', 6.999, 'piece', { filling: 'Thon' }),
      v('msemen', '18 cm', 7.999, 'piece', { filling: 'Thon' }),
    ],
  },

  // Prix de la harcha estimé — à confirmer
  {
    id: 2,
    public_id: 'briouates-poulet-amandes',
    name: 'Briouates poulet-amandes',
    slug: 'briouates-poulet-amandes',
    category: 'snacks',
    category_id: 1,
    taste: 'Sucré-salé',
    description:
      'Feuilles de brick croustillantes garnies de poulet effiloché, amandes grillées, cannelle et épices douces.',
    ingredients: 'Feuille de brick, poulet, amandes, oignon, cannelle, épices, beurre.',
    allergens: 'Gluten, fruits à coque (amandes), lait.',
    is_available: true,
    images: img(2, 'briouates-poulet-amandes.jpg', 'Briouates poulet-amandes'),
    variants: [
      v('briouates-poulet-amandes', '1 kg', 65, 'kilo', { isDefault: true }),
    ],
  },
  {
    id: 3,
    public_id: 'harcha-beurre-miel',
    name: 'Harcha beurre & miel',
    slug: 'harcha-beurre-miel',
    category: 'snacks',
    category_id: 1,
    taste: 'Sucré',
    description: 'Galette de semoule moelleuse et dorée, servie avec beurre et miel.',
    ingredients: 'Semoule, beurre, lait, sucre, levure, miel.',
    allergens: 'Gluten, lait.',
    is_available: true,
    images: img(3, 'harcha-beurre-miel.jpg', 'Harcha beurre et miel'),
    variants: [
      v('harcha-beurre-miel', 'Pièce', 1.2, 'piece', { isDefault: true, toConfirm: true }),
      v('harcha-beurre-miel', 'Lot de 6', 6.5, 'piece', { toConfirm: true }),
    ],
  },
  // ───────────── 2. Plats : tajines, couscous (prix estimés — à confirmer) et bastilla ─────────────
  {
    id: 4,
    public_id: 'tajine-poulet-citron-olives',
    name: 'Tajine poulet, citron confit & olives',
    slug: 'tajine-poulet-citron-olives',
    category: 'plats',
    category_id: 2,
    taste: 'Plat mijoté',
    description:
      'Poulet mijoté au gingembre, safran et coriandre, citron confit maison et olives violettes.',
    ingredients: 'Poulet, citron confit, olives, oignon, ail, gingembre, safran, coriandre, persil.',
    allergens: '—',
    preorder_delay_days: 1,
    is_available: true,
    // Photo : tajine de poulet aux oignons et raisins (tfaya), pas citron-olives — à confirmer
    image_to_confirm: true,
    images: img(4, 'tajine-poulet-citron-olives.jpg', 'Tajine poulet citron olives'),
    variants: [
      v('tajine-poulet-citron-olives', '1 personne', 18, 'personne', { isDefault: true, toConfirm: true }),
      v('tajine-poulet-citron-olives', '4 personnes', 65, 'personne', { toConfirm: true }),
    ],
  },
  {
    id: 5,
    public_id: 'tajine-agneau-pruneaux-abricots',
    name: 'Tajine agneau, pruneaux & abricots',
    slug: 'tajine-agneau-pruneaux-abricots',
    category: 'plats',
    category_id: 2,
    taste: 'Sucré-salé',
    description:
      'Agneau fondant confit à la cannelle, pruneaux et abricots caramélisés, amandes et sésame.',
    ingredients: 'Agneau, pruneaux, abricots secs, oignon, cannelle, miel, amandes, sésame.',
    allergens: 'Fruits à coque (amandes), sésame.',
    preorder_delay_days: 1,
    is_available: true,
    images: img(5, 'tajine-agneau-pruneaux-abricots.jpg', 'Tajine agneau pruneaux abricots'),
    variants: [
      v('tajine-agneau-pruneaux-abricots', '1 personne', 28, 'personne', { isDefault: true, toConfirm: true }),
      v('tajine-agneau-pruneaux-abricots', '4 personnes', 105, 'personne', { toConfirm: true }),
    ],
  },
  {
    id: 6,
    public_id: 'couscous-legumes-tfaya',
    name: 'Couscous aux sept légumes & tfaya',
    slug: 'couscous-legumes-tfaya',
    category: 'plats',
    category_id: 2,
    taste: 'Plat mijoté',
    description:
      'Semoule roulée à la main, viande fondante, sept légumes, pois chiches et tfaya d’oignons caramélisés aux raisins secs.',
    ingredients:
      'Semoule de blé, viande, carotte, courgette, potiron, navet, pomme de terre, chou, pois chiches, oignon, raisins secs, cannelle, smen, épices.',
    allergens: 'Gluten, lait.',
    preorder_delay_days: 1,
    is_available: true,
    images: img(6, 'couscous-legumes-tfaya.jpg', 'Couscous aux sept légumes et tfaya'),
    variants: [
      v('couscous-legumes-tfaya', '1 personne', 20, 'personne', { isDefault: true, toConfirm: true }),
      v('couscous-legumes-tfaya', '4 personnes', 75, 'personne', { toConfirm: true }),
    ],
  },
  {
    id: 9,
    public_id: 'bastilla-poulet-amandes',
    name: 'Bastilla au poulet & amandes',
    slug: 'bastilla-poulet-amandes',
    category: 'plats',
    category_id: 2,
    taste: 'Sucré-salé',
    description:
      'Feuilles de pastilla dorées et croustillantes, farcies de poulet effiloché aux épices douces et d’amandes, saupoudrées de cannelle.',
    ingredients: 'Feuille de pastilla, poulet, amandes, oignon, œuf, cannelle, safran, épices, beurre, sucre glace.',
    allergens: 'Gluten, fruits à coque (amandes), œuf, lait.',
    preorder_delay_days: 1,
    is_available: true,
    images: img(9, 'bastilla-poulet-amandes.jpg', 'Bastilla au poulet et amandes'),
    variants: [v('bastilla-poulet-amandes', '1 kg', 70, 'kilo', { isDefault: true })],
  },
  // ───────────── 3. Salades cuites (prix estimés — à confirmer) ─────────────
  {
    id: 7,
    public_id: 'zaalouk-aubergine-poivron',
    name: 'Zaalouk aubergine & poivron',
    slug: 'zaalouk-aubergine-poivron',
    category: 'salades',
    category_id: 3,
    taste: 'Salade cuite',
    description: 'Caviar d’aubergines et poivrons à la tomate, ail, cumin et huile d’olive.',
    ingredients: 'Aubergine, poivron, tomate, ail, cumin, paprika, coriandre, huile d’olive.',
    allergens: '—',
    is_available: true,
    images: img(7, 'zaalouk-aubergine-poivron.jpg', 'Zaalouk aubergine poivron'),
    variants: [
      v('zaalouk-aubergine-poivron', 'Barquette 250 g', 6.5, 'piece', { isDefault: true, toConfirm: true }),
      v('zaalouk-aubergine-poivron', 'Barquette 500 g', 12, 'piece', { toConfirm: true }),
    ],
  },
  {
    id: 8,
    public_id: 'taktouka-tomate-poivron',
    name: 'Taktouka tomate & poivron',
    slug: 'taktouka-tomate-poivron',
    category: 'salades',
    category_id: 3,
    taste: 'Salade cuite',
    description: 'Poivrons grillés et tomates confites à l’ail, paprika et cumin.',
    ingredients: 'Poivron, tomate, ail, paprika, cumin, persil, huile d’olive.',
    allergens: '—',
    is_available: true,
    images: img(8, 'taktouka-tomate-poivron.jpg', 'Taktouka tomate poivron'),
    variants: [
      v('taktouka-tomate-poivron', 'Barquette 250 g', 6.5, 'piece', { isDefault: true, toConfirm: true }),
      v('taktouka-tomate-poivron', 'Barquette 500 g', 12, 'piece', { toConfirm: true }),
    ],
  },
];

export function getStaticProducts(limit?: number): Product[] {
  return typeof limit === 'number' ? STATIC_PRODUCTS.slice(0, limit) : STATIC_PRODUCTS;
}

export function getStaticProductBySlug(slug: string): Product | null {
  return STATIC_PRODUCTS.find((p) => p.slug === slug) ?? null;
}

export function hasPriceToConfirm(product: Product): boolean {
  return product.variants.some((variant) => variant.price_to_confirm);
}

const SIGNATURE_SLUGS = ['msemen', 'tajine-agneau-pruneaux-abricots', 'briouates-poulet-amandes'];

export function getSignatureProducts(): Product[] {
  return SIGNATURE_SLUGS.map((slug) => getStaticProductBySlug(slug)).filter(
    (p): p is Product => p !== null,
  );
}

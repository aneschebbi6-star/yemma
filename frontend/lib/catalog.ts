/**
 * Catalogue statique Yemma — aucune dépendance au backend.
 *
 * Prix enregistrés au 30 novembre 2026.
 * Les variantes avec `price_to_confirm: true` ont un prix estimé ou historique
 * qu'il faut valider avant publication. Les produits avec `image_to_confirm: true`
 * utilisent l'image la plus proche disponible dans /images/produits.
 */
import { Category, Product, ProductVariant } from '@/types';

const IMG = '/images/produits';

export const STATIC_CATEGORIES: Category[] = [
  { id: 1, name: 'Snacks', slug: 'snacks', description: 'Msemen, briouates et harcha.', sort_order: 1 },
  { id: 2, name: 'Plats', slug: 'plats', description: 'Tajines mijotés.', sort_order: 2 },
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
  opts: { isDefault?: boolean; toConfirm?: boolean } = {},
): ProductVariant {
  variantSeq += 1;
  return {
    id: variantSeq,
    public_id: `${productSlug}--${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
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
    public_id: 'msemen-nature',
    name: 'Msemen nature',
    slug: 'msemen-nature',
    category: 'snacks',
    category_id: 1,
    taste: 'Non farci',
    description:
      'Msemen nature, non farci. Préparé avec beurre animal, huile d’olive et huile de tournesol.',
    ingredients: 'Farine, semoule, beurre animal, huile d’olive, huile de tournesol, sel.',
    allergens: 'Gluten, lait.',
    is_available: true,
    images: img(1, 'msemen-nature-sucre.jpg', 'Msemen nature'),
    variants: [
      v('msemen-nature', '6 cm', 0.65, 'piece'),
      v('msemen-nature', '10 cm', 1.599, 'piece', { isDefault: true }),
      v('msemen-nature', '15 cm', 2.099, 'piece'),
      v('msemen-nature', '18 cm', 2.399, 'piece'),
    ],
  },
  {
    id: 2,
    public_id: 'msemen-farci-poulet',
    name: 'Msemen farci au poulet',
    slug: 'msemen-farci-poulet',
    category: 'snacks',
    category_id: 1,
    taste: 'Farci',
    description:
      'Escalope de poulet, poivron vert, oignon caramélisé, fromage fondu en triangle et harissa 100 % maison en option.',
    ingredients:
      'Pâte à msemen, escalope de poulet, poivron vert, oignon caramélisé, fromage fondu, harissa maison (option).',
    allergens: 'Gluten, lait.',
    is_available: true,
    images: img(2, 'msemen-farci-poulet-harissa.jpg', 'Msemen farci au poulet'),
    variants: [
      v('msemen-farci-poulet', '6 cm', 1.999, 'piece'),
      v('msemen-farci-poulet', '10 cm', 3.999, 'piece', { isDefault: true }),
      v('msemen-farci-poulet', '15 cm', 6.999, 'piece'),
      v('msemen-farci-poulet', '18 cm', 7.999, 'piece'),
    ],
  },
  {
    id: 3,
    public_id: 'msemen-farci-thon',
    name: 'Msemen farci au thon',
    slug: 'msemen-farci-thon',
    category: 'snacks',
    category_id: 1,
    taste: 'Farci',
    description: 'Thon, mozzarella traditionnelle et harissa 100 % maison en option.',
    ingredients: 'Pâte à msemen, thon, mozzarella, harissa maison (option).',
    allergens: 'Gluten, lait, poisson.',
    is_available: true,
    // Pas de photo dédiée : image du msemen farci poulet — à confirmer
    image_to_confirm: true,
    images: img(3, 'msemen-farci-poulet-harissa.jpg', 'Msemen farci au thon'),
    variants: [
      v('msemen-farci-thon', '6 cm', 1.999, 'piece', { toConfirm: true }),
      v('msemen-farci-thon', '10 cm', 3.499, 'piece', { isDefault: true }),
      v('msemen-farci-thon', '15 cm', 6.999, 'piece'),
      v('msemen-farci-thon', '18 cm', 7.999, 'piece'),
    ],
  },

  // Prix des briouates et de la harcha estimés — à confirmer
  {
    id: 4,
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
    images: img(4, 'briouates-poulet-amandes.jpg', 'Briouates poulet-amandes'),
    variants: [
      v('briouates-poulet-amandes', 'Pièce', 1.5, 'piece', { toConfirm: true }),
      v('briouates-poulet-amandes', 'Boîte de 6', 8.5, 'piece', { isDefault: true, toConfirm: true }),
      v('briouates-poulet-amandes', 'Boîte de 12', 16, 'piece', { toConfirm: true }),
    ],
  },
  {
    id: 5,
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
    images: img(5, 'harcha-beurre-miel.jpg', 'Harcha beurre et miel'),
    variants: [
      v('harcha-beurre-miel', 'Pièce', 1.2, 'piece', { isDefault: true, toConfirm: true }),
      v('harcha-beurre-miel', 'Lot de 6', 6.5, 'piece', { toConfirm: true }),
    ],
  },
  // ───────────── 2. Plats : tajines (prix estimés — à confirmer) ─────────────
  {
    id: 6,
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
    images: img(6, 'tajine-poulet-citron-olives.jpg', 'Tajine poulet citron olives'),
    variants: [
      v('tajine-poulet-citron-olives', '1 personne', 18, 'personne', { isDefault: true, toConfirm: true }),
      v('tajine-poulet-citron-olives', '4 personnes', 65, 'personne', { toConfirm: true }),
    ],
  },
  {
    id: 7,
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
    images: img(7, 'tajine-agneau-pruneaux-abricots.jpg', 'Tajine agneau pruneaux abricots'),
    variants: [
      v('tajine-agneau-pruneaux-abricots', '1 personne', 28, 'personne', { isDefault: true, toConfirm: true }),
      v('tajine-agneau-pruneaux-abricots', '4 personnes', 105, 'personne', { toConfirm: true }),
    ],
  },
  // ───────────── 3. Salades cuites (prix estimés — à confirmer) ─────────────
  {
    id: 8,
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
    images: img(8, 'zaalouk-aubergine-poivron.jpg', 'Zaalouk aubergine poivron'),
    variants: [
      v('zaalouk-aubergine-poivron', 'Barquette 250 g', 6.5, 'piece', { isDefault: true, toConfirm: true }),
      v('zaalouk-aubergine-poivron', 'Barquette 500 g', 12, 'piece', { toConfirm: true }),
    ],
  },
  {
    id: 9,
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
    images: img(9, 'taktouka-tomate-poivron.jpg', 'Taktouka tomate poivron'),
    variants: [
      v('taktouka-tomate-poivron', 'Barquette 250 g', 6.5, 'piece', { isDefault: true, toConfirm: true }),
      v('taktouka-tomate-poivron', 'Barquette 500 g', 12, 'piece', { toConfirm: true }),
    ],
  },
  {
    id: 10,
    public_id: 'salade-carottes-charmoula',
    name: 'Salade de carottes à la charmoula',
    slug: 'salade-carottes-charmoula',
    category: 'salades',
    category_id: 3,
    taste: 'Salade cuite',
    description: 'Carottes fondantes marinées à la charmoula : ail, cumin, coriandre et citron.',
    ingredients: 'Carotte, ail, cumin, paprika, coriandre, persil, citron, huile d’olive.',
    allergens: '—',
    is_available: true,
    images: img(10, 'salade-carottes-charmoula.jpg', 'Salade de carottes charmoula'),
    variants: [
      v('salade-carottes-charmoula', 'Barquette 250 g', 5.5, 'piece', { isDefault: true, toConfirm: true }),
      v('salade-carottes-charmoula', 'Barquette 500 g', 10, 'piece', { toConfirm: true }),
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

const SIGNATURE_SLUGS = ['msemen-farci-poulet', 'tajine-agneau-pruneaux-abricots', 'briouates-poulet-amandes'];

export function getSignatureProducts(): Product[] {
  return SIGNATURE_SLUGS.map((slug) => getStaticProductBySlug(slug)).filter(
    (p): p is Product => p !== null,
  );
}

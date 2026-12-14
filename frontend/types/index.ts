export interface Category {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  image_url?: string | null;
  sort_order: number;
}

export interface ProductVariant {
  id: number;
  public_id: string;
  name: string;
  price: number;
  unit: string;
  is_available: boolean;
  is_default?: boolean;
  sort_order?: number;
  stock_quantity?: number;
  track_stock?: boolean;
  in_stock?: boolean;
  discounted_price?: number;
  /** Prix estimé ou historique, à valider */
  price_to_confirm?: boolean;
  /** Farce choisie (produits à farce au choix, ex. msemen) */
  filling?: string | null;
  legacy_cart_id?: string | null;
}

/** Farce proposée pour un produit (ex. msemen nature, poulet, thon). */
export interface ProductFilling {
  name: string;
  description?: string | null;
}

export interface ProductImage {
  id: number;
  image_url?: string | null;
  alt_text?: string | null;
  sort_order?: number;
  is_main?: boolean;
}

export interface Product {
  id: number;
  public_id: string;
  name: string;
  slug: string;
  description?: string | null;
  category?: string | null;
  taste?: string | null;
  discount_percent?: number;
  video_url?: string | null;
  ingredients?: string | null;
  allergens?: string | null;
  preorder_delay_days?: number | null;
  is_available: boolean;
  category_id?: number | null;
  category_slug?: string | null;
  /** Image provisoire (photo la plus proche), à remplacer */
  image_to_confirm?: boolean;
  images: ProductImage[];
  /** Farces au choix : chaque variante porte alors `filling` + sa taille dans `name` */
  fillings?: ProductFilling[];
  variants: ProductVariant[];
}

export type ProductUnit = 'piece' | 'kilo' | 'personne';

export interface AdminProduct extends Omit<Product, 'discount_percent' | 'variants'> {
  is_active: boolean;
  is_available: boolean;
  sort_order: number;
  discount_percent: string;
  variants: AdminProductVariant[];
}

export interface AdminProductVariant extends Omit<ProductVariant, 'price' | 'discounted_price'> {
  price: string;
  discounted_price: string;
  is_default: boolean;
  sort_order: number;
  stock_quantity: number;
  track_stock: boolean;
}

export interface DeliveryZone {
  id: number;
  name: string;
  fee: number;
  minimum_order?: number;
}

export interface CartItem {
  variantId: string;
  productSlug: string;
  productName: string;
  variantName: string;
  unit: string;
  unitPrice: number;
  quantity: number;
  imageUrl?: string;
  maxQuantity?: number;
}

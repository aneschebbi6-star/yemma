export interface Category {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  image_url?: string;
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
}

export interface ProductImage {
  id: number;
  image_url?: string | null;
  alt_text?: string;
  sort_order?: number;
  is_main?: boolean;
}

export interface Product {
  id: number;
  public_id: string;
  name: string;
  slug: string;
  description?: string;
  category?: string | null;
  taste?: string | null;
  discount_percent?: number;
  video_url?: string | null;
  ingredients?: string | null;
  allergens?: string | null;
  preorder_delay_days?: number | null;
  is_available: boolean;
  category_id?: number;
  /** Image provisoire (photo la plus proche), à remplacer */
  image_to_confirm?: boolean;
  images: ProductImage[];
  variants: ProductVariant[];
}

export type ProductUnit = 'piece' | 'kilo' | 'personne';

export interface AdminProduct extends Product {
  is_active: boolean;
  is_available: boolean;
  sort_order: number;
  variants: AdminProductVariant[];
}

export interface AdminProductVariant extends ProductVariant {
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
}

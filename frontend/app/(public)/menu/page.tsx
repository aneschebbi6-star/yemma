'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { Category, Product } from '@/types';
import { resolveProductImageUrl } from '@/lib/media';
import { fetchCategories, fetchDisplayProducts, getSignatureProducts, hasPriceToConfirm, mainProductImage, SIGNATURE_SLUGS } from '@/lib/catalog';
import { useCatalogResource } from '@/lib/use-catalog';
import {
  ArrowRight,
  Search,
  X,
  Clock,
  Star,
  ChefHat,
  Truck,
  ShoppingBag,
  MousePointerClick,
  MessageCircle,
} from 'lucide-react';

const ILLUSTRATED_CATEGORIES = ['snacks', 'plats', 'salades'];
const CATEGORY_LABELS = new Map([['dessert', 'Desserts'], ['packs', 'Packs'], ['sans-categorie', 'Autres spécialités']]);

const STEPS = [
  { icon: MousePointerClick, title: 'Choisissez', text: 'Un plat, sa farce, sa taille ou son format.' },
  { icon: ShoppingBag, title: 'Commandez', text: 'Ajoutez au panier et indiquez la date souhaitée.' },
  { icon: Truck, title: 'Savourez', text: 'Préparé à la commande, livré dans le Grand Tunis.' },
];

function minPrice(p: Product): number {
  return Math.min(...p.variants.map((variant) => variant.discounted_price ?? variant.price));
}

function categorySlug(product: Product): string {
  const category = product.category ?? product.category_slug ?? 'sans-categorie';
  return category === 'plat' ? 'plats' : category;
}

function menuCategories(categories: Category[], products: Product[]) {
  const groups = new Map(categories.map(({ slug, ...category }) => [slug, { ...category, slug }]));
  for (const product of products) {
    const slug = categorySlug(product);
    if (!groups.has(slug)) {
      groups.set(slug, { slug, id: product.category_id ?? product.id, name: CATEGORY_LABELS.get(slug) ?? slug, sort_order: Number.MAX_SAFE_INTEGER });
    }
  }
  return Array.from(groups.values()).filter((category) =>
    ILLUSTRATED_CATEGORIES.includes(category.slug) || products.some((product) => categorySlug(product) === category.slug),
  ).sort((a, b) => a.sort_order - b.sort_order);
}

/** Petit texte d'aide sous le prix : farces, formats ou unité. */
function optionsHint(p: Product): string | null {
  if (p.fillings?.length) return `${p.fillings.length} farces au choix`;
  if (p.variants.length > 1) return `${p.variants.length} formats`;
  return null;
}

function priceSuffix(p: Product): string {
  return p.variants.length === 1 && p.variants[0].unit === 'kilo' ? ' / kg' : '';
}

function ProductCard({ p }: { p: Product }) {
  const available =
    p.is_available && p.variants.some((variant) => variant.is_available && variant.in_stock !== false);
  const image = mainProductImage(p);
  const hint = optionsHint(p);

  return (
    <Link
      href={`/produits/${p.slug}`}
      className="group flex flex-col overflow-hidden rounded-3xl bg-white border border-yemma-gold/15 shadow-card hover:shadow-luxury hover:-translate-y-1 transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yemma-gold"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-yemma-green/10">
        <img
          src={resolveProductImageUrl(image)}
          alt={p.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
        />
        {p.taste && (
          <span className="absolute top-3 left-3 rounded-full bg-white/90 backdrop-blur px-3 py-1 text-[11px] font-semibold text-yemma-green">
            {p.taste}
          </span>
        )}
        {SIGNATURE_SLUGS.includes(p.slug) && (
          <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-yemma-gold px-3 py-1 text-[11px] font-bold text-yemma-dark shadow">
            <Star className="w-3 h-3 fill-current" />
            Signature
          </span>
        )}
        {!available && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-white text-xs font-bold uppercase tracking-widest">
            Indisponible
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <h3 className="font-serif text-xl font-bold leading-snug text-yemma-green group-hover:text-yemma-terracotta transition-colors">
          {p.name}
        </h3>
        <p className="mt-2 text-sm text-yemma-dark/65 font-light leading-relaxed line-clamp-2">
          {p.description}
        </p>

        {p.preorder_delay_days ? (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-yemma-dark/55">
            <Clock className="w-3.5 h-3.5 text-yemma-gold" />
            À commander {p.preorder_delay_days} jour{p.preorder_delay_days > 1 ? 's' : ''} avant
          </p>
        ) : null}

        <div className="mt-auto pt-5 flex items-end justify-between gap-3">
          <div>
            <span className="block text-[11px] text-yemma-dark/50">
              {p.variants.length > 1 ? 'À partir de' : 'Prix'}
            </span>
            <span className="text-lg font-bold text-yemma-terracotta">
              {p.variants.length ? `${minPrice(p).toFixed(3)} TND` : 'Indisponible'}
              <span className="text-xs font-semibold text-yemma-dark/50">{priceSuffix(p)}</span>
            </span>
            {(hint || hasPriceToConfirm(p)) && (
              <span className="block text-[11px] text-yemma-dark/50">
                {[hint, hasPriceToConfirm(p) ? 'prix à confirmer' : null].filter(Boolean).join(' · ')}
              </span>
            )}
          </div>
          <span
            aria-hidden
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-yemma-green text-yemma-gold transition-transform group-hover:translate-x-0.5"
          >
            <ArrowRight className="w-4 h-4" />
          </span>
        </div>
      </div>
    </Link>
  );
}

function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {products.map((p) => (
        <ProductCard key={p.id} p={p} />
      ))}
    </div>
  );
}

export default function MenuPage() {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const listRef = useRef<HTMLDivElement>(null);
  const { data, loading, error, retry } = useCatalogResource(fetchDisplayProducts, "products");
  const { data: categoryData } = useCatalogResource(fetchCategories, "categories");
  const products = data ?? [];
  const categories = menuCategories(categoryData ?? [], products);
  const categoryRanks = new Map(categories.map((category, index) => [category.slug, index]));
  const categoryFilters = [{ value: 'all', label: 'Tout' }, ...categories.map(({ slug, name }) => ({ value: slug, label: name }))];
  const FEATURED = getSignatureProducts(products)[0];
  const activeCategory = categoryRanks.has(selectedCategory) ? selectedCategory : 'all';
  const countFor = (value: string) => value === 'all'
    ? products.length
    : products.filter((product) => categorySlug(product) === value).length;

  const query = searchQuery.trim().toLowerCase();
  const filteredProducts = products.filter((p) => {
    if (activeCategory !== 'all' && categorySlug(p) !== activeCategory) return false;
    if (!query) return true;
    return (
      p.name.toLowerCase().includes(query) ||
      (p.description ?? '').toLowerCase().includes(query) ||
      (p.ingredients ?? '').toLowerCase().includes(query)
    );
  }).sort((a, b) => (categoryRanks.get(categorySlug(a)) ?? 0) - (categoryRanks.get(categorySlug(b)) ?? 0)
    || minPrice(a) - minPrice(b));

  // Vue « Tout » sans recherche : la carte est rangée par catégorie
  const groupByCategory = activeCategory === 'all' && !query;
  const groups = categories.map((category) => ({
    category,
    products: filteredProducts.filter((p) => categorySlug(p) === category.slug),
  })).filter((group) => group.products.length > 0);

  const resetFilters = () => {
    setSelectedCategory('all');
    setSearchQuery('');
  };

  // Tuile de catégorie : filtre puis descend jusqu'à la liste
  const showCategory = (value: string) => {
    setSelectedCategory(value);
    setSearchQuery('');
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div>
      {/* Bannière */}
      <section className="relative overflow-hidden bg-yemma-green-dark text-yemma-ivory">
        <img
          src="/images/hero-festin-marocain.webp"
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-r from-yemma-green-dark via-yemma-green-dark/85 to-yemma-green-dark/30"
        />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <p className="inline-flex items-center gap-3 text-yemma-gold text-xs font-semibold uppercase tracking-[0.25em]">
            <span aria-hidden className="h-px w-8 bg-yemma-gold/70" />
            La carte
          </p>
          <h1 className="mt-5 max-w-2xl font-serif text-4xl sm:text-6xl font-bold tracking-tight leading-[1.05]">
            Notre carte, <span className="text-yemma-gold italic font-normal">faite maison.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base sm:text-lg text-yemma-ivory/75 font-light leading-relaxed">
            Snacks, plats mijotés et salades cuites, préparés à la commande avec des produits frais.
          </p>
          <ul className="mt-8 flex flex-wrap gap-3 text-sm">
            {[
              { icon: ChefHat, text: data ? `${products.length} spécialités maison` : "Spécialités maison" },
              { icon: Clock, text: 'Précommande 24–48 h' },
              { icon: Truck, text: 'Livraison Grand Tunis' },
            ].map(({ icon: Icon, text }) => (
              <li
                key={text}
                className="inline-flex items-center gap-2 rounded-full border border-yemma-ivory/15 bg-white/5 backdrop-blur px-4 py-2"
              >
                <Icon className="w-4 h-4 text-yemma-gold" />
                {text}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="max-w-6xl mx-auto">
          {/* Catégories illustrées */}
          <div className="grid grid-cols-3 gap-3 sm:gap-6">
            {categories.filter((category) => ILLUSTRATED_CATEGORIES.includes(category.slug)).map((category) => (
              <button
                key={category.slug}
                type="button"
                onClick={() => showCategory(category.slug)}
                className="group relative aspect-[3/4] sm:aspect-[4/3] overflow-hidden rounded-2xl sm:rounded-3xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yemma-gold"
              >
                <img
                  src={resolveProductImageUrl(category.image_url)}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <span
                  aria-hidden
                  className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent"
                />
                <span className="absolute inset-x-0 bottom-0 p-3 sm:p-6 text-white">
                  <span className="block font-serif text-lg sm:text-3xl font-bold">{category.name}</span>
                  <span className="mt-0.5 hidden sm:block text-sm text-white/75">{category.description}</span>
                  <span className="mt-1 sm:mt-3 inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-yemma-gold">
                    {countFor(category.slug)} plats
                    <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </span>
              </button>
            ))}
          </div>

          {/* Coup de cœur */}
          {FEATURED && (
            <Link
              href={`/produits/${FEATURED.slug}`}
              className="group mt-10 sm:mt-14 grid grid-cols-1 md:grid-cols-2 overflow-hidden rounded-3xl bg-white border border-yemma-gold/20 shadow-card hover:shadow-luxury transition-shadow"
            >
              <div className="relative aspect-[4/3] md:aspect-auto md:min-h-[340px] overflow-hidden">
                <img
                  src={resolveProductImageUrl(mainProductImage(FEATURED))}
                  alt={FEATURED.name}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
              </div>
              <div className="p-7 sm:p-10 flex flex-col justify-center">
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-yemma-gold/15 px-3 py-1 text-xs font-bold text-yemma-terracotta">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  Le coup de cœur de la maison
                </span>
                <h2 className="mt-4 font-serif text-3xl sm:text-4xl font-bold text-yemma-green">
                  {FEATURED.name}
                </h2>
                <p className="mt-3 text-sm sm:text-base text-yemma-dark/70 font-light leading-relaxed line-clamp-3">
                  {FEATURED.description}
                </p>
                {FEATURED.fillings?.length ? (
                  <div className="mt-5 flex flex-wrap gap-2">
                    {FEATURED.fillings.map((filling) => (
                      <span
                        key={filling.name}
                        className="rounded-full border border-yemma-gold/30 px-3 py-1 text-xs font-semibold text-yemma-green"
                      >
                        {filling.name}
                      </span>
                    ))}
                  </div>
                ) : null}
                <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
                  <span>
                    <span className="block text-xs text-yemma-dark/50">À partir de</span>
                    <span className="text-2xl font-bold text-yemma-terracotta">
                      {FEATURED.variants.length ? `${minPrice(FEATURED).toFixed(3)} TND` : 'Indisponible'}
                    </span>
                  </span>
                  <span className="inline-flex h-12 items-center gap-2 rounded-full bg-yemma-green px-6 text-sm font-bold text-yemma-gold group-hover:bg-yemma-green-light transition-colors">
                    {FEATURED.fillings?.length ? 'Composer le mien' : 'Commander'}
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </Link>
          )}

          {/* Filtres + recherche */}
          <div
            ref={listRef}
            className="scroll-mt-28 mt-14 sm:mt-16 flex flex-col-reverse gap-4 md:flex-row md:items-center md:justify-between"
          >
            <div
              role="group"
              aria-label="Filtrer par catégorie"
              className="-mx-4 px-4 flex gap-2 overflow-x-auto md:mx-0 md:px-0 [scrollbar-width:none]"
            >
              {categoryFilters.map((category) => {
                const isSelected = activeCategory === category.value;
                return (
                  <button
                    key={category.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedCategory(category.value)}
                    className={`flex-shrink-0 h-10 rounded-full px-5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yemma-gold ${
                      isSelected
                        ? 'bg-yemma-green text-yemma-ivory'
                        : 'bg-white text-yemma-dark/70 border border-yemma-gold/20 hover:border-yemma-gold/60'
                    }`}
                  >
                    {category.label}
                    <span className={`ml-1.5 text-xs ${isSelected ? 'text-yemma-gold' : 'text-yemma-dark/40'}`}>
                      {countFor(category.value)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-yemma-dark/40 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Rechercher un plat"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un plat, un ingrédient…"
                className="w-full h-11 pl-11 pr-10 rounded-full border border-yemma-gold/25 bg-white text-sm focus:outline-none focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-yemma-dark/40 hover:text-yemma-dark"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Plats */}
          <div className="mt-10">
            {loading ? (
              <div role="status" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                <span className="sr-only">Chargement du catalogue. Le serveur peut prendre quelques instants à démarrer.</span>
                {[0, 1, 2].map(index => <div key={index} aria-hidden="true" className="h-72 rounded-3xl bg-yemma-gold/10 motion-safe:animate-pulse" />)}
              </div>
            ) : error && !data ? (
              <div className="py-16 text-center rounded-3xl bg-white border border-yemma-gold/15">
                <p className="font-serif text-xl font-bold text-yemma-green" role={error ? 'alert' : 'status'}>
                  {error ? 'Impossible de charger la carte.' : 'Chargement de la carte…'}
                </p>
                {error && (
                  <button type="button" onClick={retry} className="mt-6 h-10 px-6 rounded-full bg-yemma-green text-yemma-ivory text-sm font-semibold">
                    Réessayer
                  </button>
                )}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="py-16 text-center rounded-3xl bg-white border border-yemma-gold/15">
                <h2 className="font-serif text-xl font-bold text-yemma-green">Aucun plat trouvé</h2>
                <p className="mt-2 text-sm text-yemma-dark/60">
                  {products.length ? "Essayez un autre mot ou une autre catégorie." : "Le catalogue est momentanément vide."}
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-6 h-10 px-6 rounded-full bg-yemma-green text-yemma-ivory text-sm font-semibold"
                >
                  Voir toute la carte
                </button>
              </div>
            ) : groupByCategory ? (
              <div className="space-y-14">
                {groups.map(({ category, products }) => (
                  <section key={category.slug} aria-labelledby={`cat-${category.slug}`}>
                    <div className="mb-6 flex items-end justify-between gap-4 border-b border-yemma-gold/20 pb-4">
                      <div>
                        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-yemma-gold">
                          {products.length} plat{products.length > 1 ? 's' : ''}
                        </span>
                        <h2
                          id={`cat-${category.slug}`}
                          className="mt-1 font-serif text-2xl sm:text-3xl font-bold text-yemma-green"
                        >
                          {category.name}
                        </h2>
                      </div>
                      {category.description && (
                        <p className="hidden sm:block text-sm text-yemma-dark/55">{category.description}</p>
                      )}
                    </div>
                    <ProductGrid products={products} />
                  </section>
                ))}
              </div>
            ) : (
              <>
                <p className="mb-6 text-sm text-yemma-dark/55" role="status">
                  {filteredProducts.length} plat{filteredProducts.length > 1 ? 's' : ''}
                </p>
                <ProductGrid products={filteredProducts} />
              </>
            )}
          </div>

          {/* Comment commander */}
          <section className="mt-20 rounded-3xl bg-yemma-green-dark text-yemma-ivory p-8 sm:p-12">
            <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-yemma-gold">
                  Comment commander
                </p>
                <h2 className="mt-3 font-serif text-3xl font-bold">Simple comme 1, 2, 3</h2>
                <a
                  href="https://wa.me/21693080722"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#25D366] px-5 text-sm font-bold text-white hover:brightness-95"
                >
                  <MessageCircle className="w-4 h-4" />
                  Une question ? WhatsApp
                </a>
              </div>
              <ol className="grid flex-1 grid-cols-1 sm:grid-cols-3 gap-4 lg:max-w-2xl">
                {STEPS.map(({ icon: Icon, title, text }, index) => (
                  <li key={title} className="rounded-2xl bg-white/5 border border-yemma-ivory/10 p-5">
                    <span className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-yemma-gold text-yemma-dark">
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="font-serif text-3xl font-bold text-yemma-ivory/15">0{index + 1}</span>
                    </span>
                    <span className="mt-4 block font-bold">{title}</span>
                    <span className="mt-1 block text-sm text-yemma-ivory/65">{text}</span>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

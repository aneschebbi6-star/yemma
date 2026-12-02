'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Product } from '@/types';
import { resolveProductImageUrl } from '@/lib/media';
import { CATEGORY_ORDER, STATIC_PRODUCTS, hasPriceToConfirm } from '@/lib/catalog';
import { ArrowRight, Search, AlertCircle } from 'lucide-react';

const CATEGORY_FILTERS = [
  { value: 'all', label: 'Tous les produits' },
  { value: 'snacks', label: 'Snacks' },
  { value: 'plats', label: 'Plats' },
  { value: 'salades', label: 'Salades' },
] as const;

type CategoryFilter = (typeof CATEGORY_FILTERS)[number]['value'];

function minPrice(p: Product): number {
  return Math.min(...p.variants.map((variant) => variant.discounted_price ?? variant.price));
}

function categoryRank(p: Product): number {
  return CATEGORY_ORDER[p.category ?? ''] ?? 99;
}

function countFor(value: CategoryFilter): number {
  return value === 'all'
    ? STATIC_PRODUCTS.length
    : STATIC_PRODUCTS.filter((p) => p.category === value).length;
}

export default function MenuPage() {
  const products: Product[] = STATIC_PRODUCTS;
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const loading = false;
  const loadError: string | null = null;

  const filteredProducts = products
    .filter((p) => {
    if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      p.name.toLowerCase().includes(query) ||
      (p.description && p.description.toLowerCase().includes(query))
    );
    })
    .sort((a, b) => categoryRank(a) - categoryRank(b) || minPrice(a) - minPrice(b));
  const hasActiveFilters = selectedCategory !== 'all' || searchQuery.length > 0;

  return (
    <div className="py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-12">
      {/* Header Banner */}
      <div className="text-center max-w-3xl mx-auto space-y-4">
        <div className="inline-flex items-center space-x-2 text-yemma-gold text-xs font-bold uppercase tracking-[0.2em]">
          <span>۞</span>
          <span>Carte Gastronomique & Prix Officiels</span>
        </div>
        <h1 className="font-serif text-4xl sm:text-6xl font-bold text-yemma-green">
          Le Menu de la Maison
        </h1>
        <div className="gold-divider w-28 mx-auto my-3" />
        <p className="text-sm sm:text-base text-yemma-dark/80 font-light leading-relaxed">
          Chaque plat est confectionné sur commande avec des ingrédients frais du jour. Choisissez vos mets préférés pour votre repas ou réception.
        </p>
      </div>

      {/* Recherche */}
      <div className="space-y-6">
        {/* Barre de Recherche */}
        <div className="max-w-md mx-auto relative">
          <Search className="w-4 h-4 text-yemma-dark/40 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher une pastilla, un tajine, un ingrédient..."
            className="w-full pl-11 pr-4 py-3 rounded-full border border-yemma-gold/30 bg-white focus:outline-none focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 text-xs sm:text-sm shadow-sm transition-all"
          />
        </div>
        <div
          role="group"
          aria-label="Filtrer les produits par catégorie"
          className="flex flex-wrap items-center justify-center gap-2.5"
        >
          {CATEGORY_FILTERS.map((category) => {
            const isSelected = selectedCategory === category.value;

            return (
              <button
                key={category.value}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedCategory(category.value)}
                className={`rounded-full border px-5 py-2.5 text-xs font-bold tracking-wider uppercase transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yemma-gold ${
                  isSelected
                    ? 'bg-yemma-green text-yemma-gold shadow-luxury-gold border-yemma-gold/60 scale-105'
                    : 'bg-white text-yemma-dark/75 hover:bg-yemma-ivory border-yemma-gold/20'
                }`}
              >
                {category.label} ({countFor(category.value)})
              </button>
            );
          })}
        </div>
      </div>

      {/* Grille des Plats */}
      {loading ? (
        <div className="py-24 text-center space-y-3">
          <div className="w-8 h-8 border-2 border-yemma-gold border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="font-serif text-lg text-yemma-green">
            Préparation de la carte en cours...
          </p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="py-20 text-center bg-white rounded-2xl border border-yemma-gold/20 p-8 space-y-3">
          <AlertCircle className="w-8 h-8 text-yemma-terracotta mx-auto" />
          <h3 className="font-serif text-xl font-bold text-yemma-green">
            {loadError ? 'Menu indisponible' : 'Aucun plat ne correspond à votre recherche'}
          </h3>
          <p className="text-xs text-yemma-dark/60 font-light">
            {loadError ||
              (hasActiveFilters
                ? 'Aucun produit ne correspond à votre sélection. Essayez une autre catégorie ou recherche.'
                : 'Aucun produit n’est disponible pour le moment.')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredProducts.map((p) => {
            const defaultVariant =
              p.variants.find((variant) => variant.is_default) || p.variants[0];
            const availableVariants = p.variants.filter(
              (variant) => variant.is_available && variant.in_stock !== false,
            );
            const displayPrice = Math.min(
              ...p.variants.map((variant) => variant.discounted_price ?? variant.price),
            );
            const mainImage =
              p.images?.find((image) => image.is_main && image.image_url)?.image_url ||
              p.images?.find((image) => image.image_url)?.image_url;

            return (
              <div
                key={p.id}
                className="bg-white rounded-2xl border border-yemma-gold/25 overflow-hidden shadow-luxury hover:shadow-luxury-hover hover:-translate-y-1 transition-all duration-300 flex flex-col group"
              >
                {/* Image */}
                <div className="h-64 bg-yemma-green/10 relative overflow-hidden">
                  <img
                    src={resolveProductImageUrl(mainImage)}
                    alt={p.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                  {(!p.is_available || availableVariants.length === 0) && (
                    <span className="absolute inset-0 bg-black/65 backdrop-blur-[2px] flex items-center justify-center text-white text-xs font-bold tracking-widest uppercase px-4 text-center">
                      Momentanément indisponible
                    </span>
                  )}
                  {hasPriceToConfirm(p) && (
                    <span className="absolute top-3 right-3 bg-yemma-terracotta/90 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm">
                      Prix à confirmer
                    </span>
                  )}
                  {p.variants && p.variants.length > 1 && (
                    <span className="absolute bottom-3 left-3 bg-white/90 backdrop-blur-md text-yemma-green text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm">
                      {p.fillings?.length
                        ? `${p.fillings.length} farces au choix`
                        : `${p.variants.length} formats disponibles`}
                    </span>
                  )}
                </div>

                {/* Content */}
                <div className="p-7 flex-grow flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <h3 className="font-serif text-2xl font-bold text-yemma-green group-hover:text-yemma-terracotta transition-colors leading-snug">
                      {p.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-yemma-dark/70 line-clamp-3 leading-relaxed font-light">
                      {p.description}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-yemma-ivory-dark flex items-center justify-between">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-yemma-dark/50 block font-light">
                        {p.variants.length > 1 ? 'À partir de' : 'Prix'}
                      </span>
                      <span className="text-lg font-bold text-yemma-terracotta">
                        {Number(displayPrice).toFixed(3)}{' '}
                        <span className="text-xs font-semibold">TND</span>
                      </span>
                      {p.discount_percent ? (
                        <span className="block text-xs text-yemma-dark/50 line-through">
                          {Number(defaultVariant?.price || 0).toFixed(3)} TND
                        </span>
                      ) : null}
                    </div>

                    <Link
                      href={`/produits/${p.slug}`}
                      className="px-5 py-2.5 rounded-full bg-yemma-green hover:bg-yemma-green-light text-yemma-gold text-xs font-bold uppercase tracking-wider transition-colors flex items-center space-x-1.5 shadow-sm"
                    >
                      <span>Commander</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

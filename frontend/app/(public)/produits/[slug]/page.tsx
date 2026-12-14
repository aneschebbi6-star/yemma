'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Product } from '@/types';
import { addToCart } from '@/lib/cart';
import { resolveProductImageUrl } from '@/lib/media';
import { fetchProduct, mainProductImage, variantLabel, variantQuantityLimit } from '@/lib/catalog';
import { useCatalogResource } from '@/lib/use-catalog';
import {
  ShoppingBag,
  ArrowLeft,
  CheckCircle2,
  ShieldAlert,
  Clock,
  Sparkles,
  Heart,
} from 'lucide-react';
import Link from 'next/link';

export default function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  return <ProductResource key={slug} slug={slug} />;
}

function ProductResource({ slug }: { slug: string }) {
  const load = useCallback((signal: AbortSignal) => fetchProduct(slug, signal), [slug]);
  const { data: product, loading, error, retry } = useCatalogResource(load, `product:${slug}`);

  if (loading) {
    return (
      <div className="py-32 text-center space-y-4">
        <div className="w-8 h-8 border-2 border-yemma-gold border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="font-serif text-xl text-yemma-green" role="status">
          Chargement de la fiche. Le serveur peut prendre quelques instants à démarrer.
        </p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="py-24 text-center space-y-4 max-w-md mx-auto">
        <h1 className="font-serif text-3xl font-bold text-yemma-green">{error ? 'Fiche indisponible' : 'Plat introuvable'}</h1>
        <p className="text-xs text-yemma-dark/60 font-light">
          {error ? 'Impossible de charger cette fiche. Réessayez dans un instant.' : 'Cette création culinaire n’est plus disponible ou l’adresse a été modifiée.'}
        </p>
        {error ? (
          <button type="button" onClick={retry} className="inline-block px-6 py-2.5 rounded-full bg-yemma-green text-yemma-gold font-bold text-xs uppercase tracking-wider shadow">
            Réessayer
          </button>
        ) : <Link
          href="/menu"
          className="inline-block px-6 py-2.5 rounded-full bg-yemma-green text-yemma-gold font-bold text-xs uppercase tracking-wider shadow"
        >
          Retourner au menu
        </Link>}
      </div>
    );
  }

  return <ProductDetail product={product} />;
}

function ProductDetail({ product }: { product: Product }) {
  const orderable = product.variants.filter((variant) => variantQuantityLimit(variant) > 0);
  const defaultVariant = orderable.find((variant) => variant.is_default) ?? orderable[0] ?? product.variants[0];
  const [selectedVariantId, setSelectedVariantId] = useState<number | undefined>();
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [chosenFilling, setChosenFilling] = useState<string | null>(null);
  const [requestedQuantity, setQuantity] = useState(1);
  const [cartNotice, setCartNotice] = useState<'added' | 'limit' | null>(null);

  useEffect(() => {
    if (cartNotice !== 'added') return;
    const timer = setTimeout(() => setCartNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [cartNotice]);

  const fillings = product.fillings?.filter((filling) => product.variants.some((variant) => variant.filling === filling.name)) ?? [];
  const selectedFilling = fillings.some((filling) => filling.name === chosenFilling)
    ? chosenFilling : defaultVariant?.filling ?? fillings[0]?.name;
  const shownVariants = product.variants.filter((variant) => !selectedFilling || !variant.filling || variant.filling === selectedFilling);
  const selectedVariant = shownVariants.find((variant) => variant.id === selectedVariantId)
    ?? shownVariants.find((variant) => variant.id === defaultVariant?.id)
    ?? orderable.find((variant) => variant.filling === selectedFilling)
    ?? shownVariants[0];
  const mainImage = product.images.find((image) => image.image_url === selectedImage)?.image_url ?? mainProductImage(product);

  const selectedPrice = selectedVariant?.discounted_price ?? selectedVariant?.price ?? 0;
  const maxQuantity = selectedVariant ? variantQuantityLimit(selectedVariant) : 0;
  const quantity = Math.min(requestedQuantity, Math.max(1, maxQuantity));
  const lineTotal = selectedPrice * quantity;
  const hasAvailableVariant = orderable.length > 0;
  const canOrder = product.is_available && maxQuantity > 0;

  function chooseFilling(filling: string) {
    setChosenFilling(filling);
    const sameFilling = orderable.filter((variant) => variant.filling === filling);
    setSelectedVariantId((sameFilling.find((variant) => variant.name === selectedVariant?.name) ?? sameFilling[0])?.id);
    setCartNotice(null);
  }

  function handleAddToCart() {
    if (!canOrder || !selectedVariant) return;
    const added = addToCart({
      variantId: selectedVariant.public_id,
      productSlug: product.slug,
      productName: product.name,
      variantName: variantLabel(selectedVariant),
      unit: selectedVariant.unit,
      unitPrice: selectedPrice,
      quantity,
      maxQuantity,
      imageUrl: resolveProductImageUrl(mainImage),
    });
    setCartNotice(added ? 'added' : 'limit');
  }

  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-8">
      {/* Breadcrumb / Back Link */}
      <Link
        href="/menu"
        className="inline-flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-yemma-green hover:text-yemma-terracotta transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Retour à la carte des spécialités</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 bg-white p-6 sm:p-12 rounded-3xl border border-yemma-gold/25 shadow-luxury">
        {/* Galerie Photo */}
        <div className="space-y-4">
          <div className="h-80 sm:h-[420px] rounded-2xl overflow-hidden bg-yemma-green/10 relative shadow-inner">
            <img
              src={resolveProductImageUrl(mainImage)}
              alt={product.name}
              className="w-full h-full object-cover"
            />
            {product.is_available && hasAvailableVariant ? (
              <span className="absolute top-4 left-4 bg-yemma-green-dark/90 backdrop-blur-md text-yemma-gold border border-yemma-gold/40 text-[11px] font-semibold tracking-wider uppercase px-3.5 py-1 rounded-full shadow">
                Fait Maison à la Commande
              </span>
            ) : (
              <span className="absolute inset-0 bg-black/65 backdrop-blur-[2px] flex items-center justify-center text-white text-xs font-bold tracking-widest uppercase">
                Actuellement Indisponible
              </span>
            )}
          </div>
          {product.images.filter((image) => image.image_url).length > 1 && (
            <div className="flex flex-wrap gap-2">
              {product.images.map((image) => {
                if (!image.image_url) return null;

                return (
                  <button
                    key={image.id}
                    type="button"
                    onClick={() => setSelectedImage(image.image_url ?? null)}
                    aria-label={`Afficher ${image.alt_text || product.name}`}
                    className={`h-16 w-16 overflow-hidden rounded-lg border-2 ${
                      mainImage === image.image_url
                        ? 'border-yemma-gold'
                        : 'border-transparent'
                    }`}
                  >
                    <img
                      src={resolveProductImageUrl(image.image_url)}
                      alt={image.alt_text || product.name}
                      className="h-full w-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          )}
          {product.image_to_confirm && (
            <p className="text-[11px] text-yemma-dark/60 italic">
              Photo indicative, à confirmer.
            </p>
          )}
          {product.video_url && (
            <a
              href={product.video_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-semibold text-yemma-terracotta underline"
            >
              Voir la vidéo du produit
            </a>
          )}

          {/* Délai & Information de Fraîcheur */}
          {product.preorder_delay_days && (
            <div className="flex items-center space-x-3 text-xs text-yemma-dark/80 bg-yemma-ivory p-4 rounded-xl border border-yemma-gold/20">
              <Clock className="w-5 h-5 text-yemma-gold flex-shrink-0" />
              <span>
                Délai de préparation recommandé :{' '}
                <strong className="text-yemma-green">{product.preorder_delay_days} jour(s) à l’avance</strong> afin de garantir un mijotage parfait.
              </span>
            </div>
          )}

          {/* Garanties */}
          <div className="grid grid-cols-2 gap-3 pt-2 text-[11px] text-yemma-dark/70">
            <div className="flex items-center space-x-2 bg-yemma-ivory/60 p-2.5 rounded-lg border border-yemma-gold/15">
              <CheckCircle2 className="w-4 h-4 text-yemma-gold flex-shrink-0" />
              <span>Préparé à la commande</span>
            </div>
            <div className="flex items-center space-x-2 bg-yemma-ivory/60 p-2.5 rounded-lg border border-yemma-gold/15">
              <Heart className="w-4 h-4 text-yemma-terracotta flex-shrink-0" />
              <span>Recette Chérifienne</span>
            </div>
          </div>
        </div>

        {/* Détails du Plat & Configuration */}
        <div className="flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="inline-flex items-center space-x-1.5 text-yemma-gold text-xs font-bold uppercase tracking-widest">
                <span>۞</span>
                <span>Spécialité Traiteur</span>
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl font-bold text-yemma-green leading-tight">
                {product.name}
              </h1>
            </div>

            <p className="text-sm sm:text-base text-yemma-dark/80 font-light leading-relaxed">
              {product.description}
            </p>

            {/* Sélecteur de farce */}
            {fillings.length > 0 && (
              <div className="pt-4 border-t border-yemma-ivory-dark space-y-3">
                <span className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
                  Choisissez votre farce :
                </span>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Farce">
                  {fillings.map((filling) => {
                    const prices = product.variants
                      .filter((variant) => variant.filling === filling.name)
                      .map((variant) => Number(variant.discounted_price ?? variant.price));
                    const active = selectedFilling === filling.name;
                    return (
                      <button
                        key={filling.name}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => chooseFilling(filling.name)}
                        className={`p-3 rounded-xl border text-sm text-center transition-all duration-200 ${
                          active
                            ? 'border-yemma-gold bg-yemma-ivory text-yemma-green font-bold shadow-sm ring-1 ring-yemma-gold'
                            : 'border-yemma-ivory-dark hover:border-yemma-gold/50 text-yemma-dark/80'
                        }`}
                      >
                        <span className="block">{filling.name}</span>
                        {prices.length > 0 && (
                          <span className="block text-[11px] font-normal text-yemma-dark/60">
                            dès {Math.min(...prices).toFixed(3)} TND
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {fillings.find((filling) => filling.name === selectedFilling)?.description && (
                  <p className="text-xs text-yemma-dark/70 font-light">
                    {fillings.find((filling) => filling.name === selectedFilling)?.description}
                  </p>
                )}
              </div>
            )}

            {/* Sélecteur de Variantes / Formats */}
            <div className="pt-4 border-t border-yemma-ivory-dark space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
                {fillings.length > 0 ? 'Choisissez votre taille :' : 'Choisissez votre format :'}
              </label>
              <div className="grid grid-cols-1 gap-2.5">
                {shownVariants.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => { setSelectedVariantId(v.id); setCartNotice(null); }}
                    disabled={variantQuantityLimit(v) === 0}
                    className={`flex items-center justify-between p-3.5 rounded-xl border text-sm transition-all duration-200 ${
                      selectedVariant?.id === v.id
                        ? 'border-yemma-gold bg-yemma-ivory text-yemma-green font-bold shadow-sm ring-1 ring-yemma-gold'
                        : 'border-yemma-ivory-dark hover:border-yemma-gold/50 text-yemma-dark/80'
                    } disabled:cursor-not-allowed disabled:opacity-50`}
                  >
                    <div className="flex items-center space-x-2.5">
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                          selectedVariant?.id === v.id
                            ? 'border-yemma-gold bg-yemma-green'
                            : 'border-yemma-dark/30'
                        }`}
                      >
                        {selectedVariant?.id === v.id && (
                          <span className="w-1.5 h-1.5 rounded-full bg-yemma-gold" />
                        )}
                      </span>
                      <span>{v.name}</span>
                    </div>
                    <span className="text-right">
                      <span className="block font-bold text-yemma-terracotta">
                        {Number(v.discounted_price ?? v.price).toFixed(3)} TND
                      </span>
                      {product.discount_percent ? (
                        <span className="block text-xs text-yemma-dark/50 line-through">
                          {Number(v.price).toFixed(3)} TND
                        </span>
                      ) : null}
                      {v.price_to_confirm && (
                        <span className="block text-[10px] font-semibold text-yemma-terracotta/80">
                          Prix à confirmer
                        </span>
                      )}
                      {v.track_stock && (
                        <span className="block text-[10px] text-yemma-dark/60">
                          {v.in_stock ? `${v.stock_quantity} en stock` : 'Épuisé'}
                        </span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Ingrédients & Allergènes */}
            {(product.ingredients || product.allergens) && (
              <div className="pt-4 border-t border-yemma-ivory-dark space-y-2.5 text-xs text-yemma-dark/80">
                {product.ingredients && (
                  <div>
                    <strong className="text-yemma-green font-semibold">Ingrédients :</strong>{' '}
                    <span className="font-light">{product.ingredients}</span>
                  </div>
                )}
                {product.allergens && (
                  <div className="flex items-start space-x-1.5 text-yemma-terracotta">
                    <ShieldAlert className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    <span>
                      <strong>Allergènes connus :</strong> {product.allergens}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Stepper Quantité & Action Panier */}
          <div className="pt-6 border-t border-yemma-gold/25 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-yemma-dark">
                Quantité souhaitée :
              </span>
              <div className="flex items-center border border-yemma-gold/40 rounded-full bg-yemma-ivory p-1">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-yemma-gold/20 text-yemma-dark font-bold transition-colors"
                  aria-label="Diminuer la quantité"
                >
                  -
                </button>
                <span className="px-4 font-bold text-sm text-yemma-green">{quantity}</span>
                <button
                  onClick={() => setQuantity(quantity + 1)}
                  disabled={quantity >= maxQuantity}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-yemma-gold/20 text-yemma-dark font-bold transition-colors"
                  aria-label="Augmenter la quantité"
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                onClick={handleAddToCart}
                disabled={!canOrder}
                className="flex-1 py-4 px-6 rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark text-yemma-dark font-bold text-xs uppercase tracking-widest shadow-luxury-gold hover:scale-102 active:scale-98 transition-all flex items-center justify-center space-x-2.5 disabled:opacity-50"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  {canOrder
                    ? `Ajouter au panier • ${lineTotal.toFixed(3)} TND`
                    : 'Actuellement indisponible'}
                </span>
              </button>

              <Link
                href="/panier"
                className="py-4 px-6 rounded-full bg-yemma-green hover:bg-yemma-green-light text-yemma-ivory font-bold text-xs uppercase tracking-wider transition-colors flex items-center justify-center text-center shadow"
              >
                Accéder au panier
              </Link>
            </div>

            {cartNotice === 'added' && (
              <div className="flex items-center space-x-2 text-xs text-green-800 bg-green-50 p-3 rounded-xl border border-green-200 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0" />
                <span>Spécialité ajoutée au panier avec succès !</span>
              </div>
            )}
            {cartNotice === 'limit' && <p className="text-xs text-yemma-terracotta" role="status">Cette quantité dépasse la limite disponible pour ce format.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

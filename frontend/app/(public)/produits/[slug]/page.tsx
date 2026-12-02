'use client';

import React, { useState } from 'react';
import { useParams } from 'next/navigation';
import { Product, ProductVariant } from '@/types';
import { addToCart } from '@/lib/cart';
import { resolveProductImageUrl } from '@/lib/media';
import { getStaticProductBySlug } from '@/lib/catalog';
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
  const params = useParams();
  const slug = params?.slug as string;

  const product: Product | null = slug ? getStaticProductBySlug(slug) : null;
  const orderableVariants =
    product?.variants.filter((variant) => variant.is_available && variant.in_stock !== false) ?? [];
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(
    orderableVariants.find((variant) => variant.is_default) ||
      orderableVariants[0] ||
      product?.variants[0] ||
      null,
  );
  const [selectedImage, setSelectedImage] = useState<string | null>(
    product?.images?.find((image) => image.is_main && image.image_url)?.image_url ||
      product?.images?.find((image) => image.image_url)?.image_url ||
      null,
  );
  const fillings = product?.fillings ?? [];
  const [selectedFilling, setSelectedFilling] = useState<string | null>(
    fillings.length > 0 ? selectedVariant?.filling ?? fillings[0].name : null,
  );
  // Tailles proposées pour la farce choisie (toutes les variantes si pas de farce)
  const shownVariants =
    product?.variants.filter((variant) => !selectedFilling || variant.filling === selectedFilling) ??
    [];

  const chooseFilling = (filling: string) => {
    if (!product) return;
    setSelectedFilling(filling);
    const sameFilling = product.variants.filter(
      (variant) =>
        variant.filling === filling && variant.is_available && variant.in_stock !== false,
    );
    // Garde la même taille si elle existe pour la nouvelle farce
    setSelectedVariant(
      sameFilling.find((variant) => variant.name === selectedVariant?.name) ||
        sameFilling[0] ||
        null,
    );
  };

  const [quantity, setQuantity] = useState<number>(1);
  const [addedNotice, setAddedNotice] = useState<boolean>(false);
  const loading = false;

  const handleAddToCart = () => {
    if (!product || !selectedVariant) return;

    addToCart({
      variantId: selectedVariant.public_id,
      productSlug: product.slug,
      productName: product.name,
      variantName: selectedVariant.filling
        ? `${selectedVariant.filling} · ${selectedVariant.name}`
        : selectedVariant.name,
      unit: selectedVariant.unit,
      unitPrice: selectedPrice,
      quantity: quantity,
      imageUrl: resolveProductImageUrl(
        selectedImage || product.images?.find((image) => image.image_url)?.image_url,
      ),
    });

    setAddedNotice(true);
    setTimeout(() => setAddedNotice(false), 3500);
  };

  if (loading) {
    return (
      <div className="py-32 text-center space-y-4">
        <div className="w-8 h-8 border-2 border-yemma-gold border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="font-serif text-xl text-yemma-green">
          Chargement de la fiche gastronomique...
        </p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="py-24 text-center space-y-4 max-w-md mx-auto">
        <h1 className="font-serif text-3xl font-bold text-yemma-green">Plat introuvable</h1>
        <p className="text-xs text-yemma-dark/60 font-light">
          Cette création culinaire n’est plus disponible ou l’adresse a été modifiée.
        </p>
        <Link
          href="/menu"
          className="inline-block px-6 py-2.5 rounded-full bg-yemma-green text-yemma-gold font-bold text-xs uppercase tracking-wider shadow"
        >
          Retourner au menu
        </Link>
      </div>
    );
  }

  const mainImage =
    selectedImage ||
    product.images?.find((image) => image.is_main && image.image_url)?.image_url ||
    product.images?.find((image) => image.image_url)?.image_url;

  const selectedPrice = Number(
    selectedVariant?.discounted_price ?? selectedVariant?.price ?? 0,
  );
  const lineTotal = selectedPrice * quantity;
  const hasAvailableVariant = product.variants.some(
    (variant) => variant.is_available && variant.in_stock !== false,
  );
  const canOrder =
    product.is_available &&
    Boolean(selectedVariant?.is_available) &&
    selectedVariant?.in_stock !== false;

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
                    onClick={() => setSelectedVariant(v)}
                    disabled={!v.is_available || v.in_stock === false}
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

            {addedNotice && (
              <div className="flex items-center space-x-2 text-xs text-green-800 bg-green-50 p-3 rounded-xl border border-green-200 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0" />
                <span>Spécialité ajoutée au panier avec succès !</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

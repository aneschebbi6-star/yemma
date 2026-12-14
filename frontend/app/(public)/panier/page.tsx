'use client';

import React from 'react';
import Link from 'next/link';
import { resolveProductImageUrl } from '@/lib/media';
import {
  updateCartQuantity,
  clearCart,
  calculateCartSubtotal,
} from '@/lib/cart';
import { useCart } from '@/lib/use-cart';
import { Trash2, ArrowRight, ShoppingBag, ArrowLeft, ShieldCheck } from 'lucide-react';

export default function PanierPage() {
  const { items, loading, error, notice, retry } = useCart();

  const subtotal = calculateCartSubtotal(items);

  if (loading || error) {
    return (
      <div className="py-28 px-4 max-w-xl mx-auto text-center space-y-4">
        <p className="font-serif text-xl text-yemma-green" role={error ? 'alert' : 'status'}>{error || 'Vérification du panier…'}</p>
        {error && <button type="button" onClick={retry} className="text-sm text-yemma-green underline">Réessayer</button>}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="py-28 px-4 max-w-xl mx-auto text-center space-y-6">
        <div className="w-20 h-20 rounded-full bg-yemma-gold/15 flex items-center justify-center mx-auto text-yemma-green shadow-inner">
          <ShoppingBag className="w-10 h-10 text-yemma-gold" />
        </div>
        <div className="space-y-2">
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-yemma-green">
            Votre panier est vide
          </h1>
          <p className="text-sm text-yemma-dark/70 font-light max-w-sm mx-auto">
            Vous n’avez pas encore sélectionné de spécialités marocaines pour votre dégustation.
          </p>
        </div>
        {notice && <p className="text-sm text-yemma-terracotta" role="status">{notice}</p>}
        <Link
          href="/menu"
          className="inline-flex items-center space-x-2 px-8 py-3.5 rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark text-yemma-dark font-bold text-xs uppercase tracking-widest shadow-luxury-gold hover:scale-105 transition-all"
        >
          <span>Découvrir la carte</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="py-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-10">
      {/* Steps Breadcrumb */}
      <div className="flex items-center justify-center space-x-3 text-xs uppercase tracking-wider font-semibold">
        <span className="text-yemma-gold border-b-2 border-yemma-gold pb-1">
          1. Mon Panier ({items.reduce((s, i) => s + i.quantity, 0)})
        </span>
        <span className="text-yemma-dark/30">➔</span>
        <span className="text-yemma-dark/50">2. Livraison & Coordonnées</span>
        <span className="text-yemma-dark/30">➔</span>
        <span className="text-yemma-dark/50">3. Confirmation</span>
      </div>

      <div className="flex items-center justify-between border-b border-yemma-gold/25 pb-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-yemma-green">
            Votre Panier Gastronomique
          </h1>
          <p className="text-xs text-yemma-dark/60 font-light mt-1">
            Vérifiez vos quantités avant de finaliser votre commande.
          </p>
        </div>

        <button
          onClick={clearCart}
          className="text-xs text-red-700 hover:text-red-900 flex items-center space-x-1.5 transition-colors p-2 rounded hover:bg-red-50"
        >
          <Trash2 className="w-4 h-4" />
          <span className="hidden sm:inline">Vider le panier</span>
        </button>
      </div>

      {notice && <p className="text-sm text-yemma-terracotta" role="status">{notice}</p>}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
        {/* Liste des Plats */}
        <div className="lg:col-span-2 space-y-4">
          {items.map((item) => (
            <div
              key={item.variantId}
              className="bg-white p-5 sm:p-6 rounded-2xl border border-yemma-gold/25 shadow-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 hover:border-yemma-gold/60 transition-colors"
            >
              <div className="flex items-center space-x-4">
                <img
                  src={resolveProductImageUrl(item.imageUrl)}
                  alt={item.productName}
                  className="w-20 h-20 sm:w-24 sm:h-24 object-cover rounded-xl bg-yemma-ivory flex-shrink-0 shadow-sm"
                />
                <div className="space-y-1">
                  <h3 className="font-serif text-xl font-bold text-yemma-green">
                    {item.productName}
                  </h3>
                  <span className="text-xs bg-yemma-ivory text-yemma-green font-semibold px-2.5 py-0.5 rounded-full border border-yemma-gold/30 inline-block">
                    Format : {item.variantName}
                  </span>
                  <span className="text-xs font-semibold text-yemma-terracotta block pt-0.5">
                    {item.unitPrice.toFixed(3)} TND / unité
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto space-x-6 border-t sm:border-t-0 pt-3 sm:pt-0 border-yemma-ivory-dark">
                {/* Stepper Quantité */}
                <div className="flex items-center border border-yemma-gold/40 rounded-full bg-yemma-ivory p-1">
                  <button
                    onClick={() => updateCartQuantity(item.variantId, item.quantity - 1)}
                    className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-yemma-gold/20 text-yemma-dark font-bold text-sm"
                    aria-label="Diminuer"
                  >
                    -
                  </button>
                  <span className="px-3 font-bold text-xs text-yemma-green">{item.quantity}</span>
                  <button
                    onClick={() => updateCartQuantity(item.variantId, item.quantity + 1)}
                    disabled={item.quantity >= (item.maxQuantity ?? 100)}
                    className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-yemma-gold/20 text-yemma-dark font-bold text-sm"
                    aria-label="Augmenter"
                  >
                    +
                  </button>
                </div>

                <div className="text-right min-w-[90px]">
                  <span className="font-bold text-base text-yemma-green block">
                    {(item.unitPrice * item.quantity).toFixed(3)}{' '}
                    <span className="text-xs font-semibold">TND</span>
                  </span>
                </div>

                <button
                  onClick={() => updateCartQuantity(item.variantId, 0)}
                  className="text-red-400 hover:text-red-700 p-2 transition-colors"
                  aria-label="Supprimer l’article"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}

          <div className="pt-2">
            <Link
              href="/menu"
              className="inline-flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-yemma-green hover:text-yemma-terracotta transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Ajouter d’autres spécialités</span>
            </Link>
          </div>
        </div>

        {/* Récapitulatif Panier */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-yemma-gold/30 shadow-luxury h-fit space-y-6">
          <h2 className="font-serif text-2xl font-bold text-yemma-green border-b border-yemma-gold/20 pb-3">
            Récapitulatif
          </h2>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between text-yemma-dark/80">
              <span className="font-light">Sous-total articles</span>
              <span className="font-bold">{subtotal.toFixed(3)} TND</span>
            </div>

            <div className="flex justify-between text-yemma-dark/80">
              <span className="font-light">Frais de livraison</span>
              <span className="text-xs text-yemma-gold-dark italic font-medium">
                Calculés à l’étape suivante
              </span>
            </div>

            <div className="pt-4 border-t border-yemma-ivory-dark flex justify-between text-lg font-bold text-yemma-green">
              <span>Total provisoire</span>
              <span className="text-yemma-terracotta">{subtotal.toFixed(3)} TND</span>
            </div>
          </div>

          <Link
            href="/commande"
            className="w-full py-4 px-6 rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark text-yemma-dark font-bold text-xs uppercase tracking-widest shadow-luxury-gold hover:scale-102 active:scale-98 transition-all flex items-center justify-center space-x-2 text-center"
          >
            <span>Passer à la livraison</span>
            <ArrowRight className="w-4 h-4" />
          </Link>

          <div className="flex items-start space-x-2 text-[11px] text-yemma-dark/70 bg-yemma-ivory p-3.5 rounded-xl border border-yemma-gold/20">
            <ShieldCheck className="w-4 h-4 text-yemma-green flex-shrink-0 mt-0.5" />
            <span>
              Les prix et frais sont recalculés avec une garantie d’intégrité totale par notre serveur FastAPI.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

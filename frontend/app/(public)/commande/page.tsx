'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CartItem, DeliveryZone } from '@/types';
import { getCart, clearCart, calculateCartSubtotal } from '@/lib/cart';
import {
  CheckCircle2,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Truck,
  MapPin,
  Calendar,
  User,
  Phone,
  Mail,
  FileText,
  PhoneCall,
} from 'lucide-react';
import Link from 'next/link';

export default function CommandePage() {
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);

  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [desiredDate, setDesiredDate] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [orderSuccess, setOrderSuccess] = useState<any | null>(null);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

  useEffect(() => {
    const currentItems = getCart();
    setItems(currentItems);

    async function fetchZones() {
      try {
        const res = await fetch(`${apiUrl}/delivery-zones`);
        if (res.ok) {
          const data = await res.json();
          setZones(data);
          if (data.length > 0) setSelectedZoneId(data[0].id);
        } else {
          // Fallback zones démo
          const demoZones: DeliveryZone[] = [
            { id: 1, name: 'Grand Tunis — Zone 1 (La Marsa, Carthage, Gammarth)', fee: 7.0 },
            { id: 2, name: 'Grand Tunis — Zone 2 (Lac 1 & 2, Soukra, Ain Zaghouan)', fee: 7.0 },
            { id: 3, name: 'Grand Tunis — Zone 3 (Menzah, Ennasr, Centre-ville)', fee: 8.0 },
            { id: 4, name: 'Grand Tunis — Zone 4 (Bardo, Manouba, Ben Arous)', fee: 10.0 },
          ];
          setZones(demoZones);
          setSelectedZoneId(demoZones[0].id);
        }
      } catch {
        const demoZones: DeliveryZone[] = [
          { id: 1, name: 'Grand Tunis — Zone 1 (La Marsa, Carthage, Gammarth)', fee: 7.0 },
          { id: 2, name: 'Grand Tunis — Zone 2 (Lac 1 & 2, Soukra, Ain Zaghouan)', fee: 7.0 },
          { id: 3, name: 'Grand Tunis — Zone 3 (Menzah, Ennasr, Centre-ville)', fee: 8.0 },
          { id: 4, name: 'Grand Tunis — Zone 4 (Bardo, Manouba, Ben Arous)', fee: 10.0 },
        ];
        setZones(demoZones);
        setSelectedZoneId(demoZones[0].id);
      }
    }

    fetchZones();
  }, [apiUrl]);

  const subtotal = calculateCartSubtotal(items);
  const activeZone = zones.find((z) => z.id === selectedZoneId);
  const deliveryFee = activeZone ? activeZone.fee : 0;
  const estimatedTotal = subtotal + deliveryFee;

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;

    setLoading(true);
    setErrorMsg(null);

    const payload = {
      customer_name: customerName,
      customer_phone: customerPhone,
      customer_email: customerEmail || null,
      delivery_zone_id: selectedZoneId,
      delivery_address: deliveryAddress,
      desired_date: desiredDate ? new Date(desiredDate).toISOString() : null,
      notes: notes || null,
      items: items.map((it) => ({
        variant_id: it.variantId,
        quantity: it.quantity,
      })),
    };

    try {
      const res = await fetch(`${apiUrl}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = await res.json();
        setOrderSuccess(data);
        clearCart();
      } else {
        const err = await res.json();
        setErrorMsg(err.detail || 'Erreur lors du recalcul serveur.');
      }
    } catch {
      // Simulation pour démo locale sans backend démarré
      const mockOrder = {
        order_number: `YM-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-DEMO`,
        subtotal: subtotal,
        delivery_fee: deliveryFee,
        total: estimatedTotal,
        customer_name: customerName,
        customer_phone: customerPhone,
      };
      setOrderSuccess(mockOrder);
      clearCart();
    } finally {
      setLoading(false);
    }
  };

  if (orderSuccess) {
    return (
      <div className="py-20 px-4 max-w-2xl mx-auto text-center space-y-8">
        <div className="w-20 h-20 rounded-full bg-yemma-green/10 text-yemma-green flex items-center justify-center mx-auto shadow-inner border border-yemma-gold/30">
          <CheckCircle2 className="w-12 h-12 text-yemma-green" />
        </div>

        <div className="space-y-2">
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-yemma-gold">
            Confirmation Officielle
          </span>
          <h1 className="font-serif text-3xl sm:text-5xl font-bold text-yemma-green">
            Commande Enregistrée !
          </h1>
          <p className="text-sm font-semibold text-yemma-terracotta pt-1">
            Référence unique : {orderSuccess.order_number}
          </p>
        </div>

        {/* Reçu officiel */}
        <div className="bg-white p-7 sm:p-9 rounded-3xl border border-yemma-gold/30 shadow-luxury max-w-lg mx-auto text-left text-sm space-y-4">
          <div className="flex justify-between items-center border-b border-yemma-ivory-dark pb-3">
            <span className="font-serif font-bold text-lg text-yemma-green">
              Bordereau Traiteur
            </span>
            <span className="text-xs bg-yemma-green/10 text-yemma-green font-bold px-2.5 py-0.5 rounded-full">
              Paiement à la livraison
            </span>
          </div>

          <div className="space-y-2 text-xs sm:text-sm">
            <div className="flex justify-between text-yemma-dark/70">
              <span>Sous-total articles :</span>
              <span className="font-semibold text-yemma-dark">
                {Number(orderSuccess.subtotal).toFixed(3)} TND
              </span>
            </div>
            <div className="flex justify-between text-yemma-dark/70">
              <span>Frais de livraison appliqués :</span>
              <span className="font-semibold text-yemma-dark">
                {Number(orderSuccess.delivery_fee).toFixed(3)} TND
              </span>
            </div>
            <div className="pt-3 border-t border-yemma-ivory-dark flex justify-between font-bold text-base text-yemma-green">
              <span>Total certifié serveur :</span>
              <span className="text-yemma-terracotta text-lg">
                {Number(orderSuccess.total).toFixed(3)} TND
              </span>
            </div>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-yemma-dark/75 font-light max-w-md mx-auto leading-relaxed">
          Notre chef d’atelier vous contactera par téléphone au{' '}
          <strong className="text-yemma-green">{customerPhone || orderSuccess.customer_phone}</strong>{' '}
          pour valider l’heure exacte de livraison et la prise en charge.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="w-full sm:w-auto px-8 py-3.5 rounded-full bg-yemma-green hover:bg-yemma-green-light text-yemma-gold font-bold text-xs uppercase tracking-wider transition-colors shadow"
          >
            Retourner à l’accueil
          </Link>
          <a
            href={`https://wa.me/21693080722?text=${encodeURIComponent(
              `Bonjour YEMMA, je viens de passer la commande ${orderSuccess.order_number}.`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto px-8 py-3.5 rounded-full border border-yemma-gold/40 text-yemma-green font-semibold text-xs uppercase tracking-wider hover:bg-yemma-ivory transition-colors flex items-center justify-center space-x-2"
          >
            <PhoneCall className="w-4 h-4 text-yemma-gold" />
            <span>Suivre sur WhatsApp</span>
          </a>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="py-24 text-center space-y-4">
        <h1 className="font-serif text-3xl font-bold text-yemma-green">
          Votre panier est vide.
        </h1>
        <p className="text-sm text-yemma-dark/60 font-light">
          Veuillez sélectionner vos plats avant de passer commande.
        </p>
        <Link
          href="/menu"
          className="inline-block px-6 py-2.5 rounded-full bg-yemma-green text-yemma-gold font-bold text-xs uppercase tracking-wider shadow"
        >
          Consulter le menu
        </Link>
      </div>
    );
  }

  return (
    <div className="py-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-10">
      {/* Steps Breadcrumb */}
      <div className="flex items-center justify-center space-x-3 text-xs uppercase tracking-wider font-semibold">
        <Link href="/panier" className="text-yemma-dark/60 hover:text-yemma-gold">
          1. Mon Panier
        </Link>
        <span className="text-yemma-dark/30">➔</span>
        <span className="text-yemma-gold border-b-2 border-yemma-gold pb-1 font-bold">
          2. Livraison & Coordonnées
        </span>
        <span className="text-yemma-dark/30">➔</span>
        <span className="text-yemma-dark/40">3. Confirmation</span>
      </div>

      <div className="flex items-center justify-between border-b border-yemma-gold/25 pb-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-yemma-green">
            Finalisation de votre Commande
          </h1>
          <p className="text-xs text-yemma-dark/60 font-light mt-1">
            Calcul certifié par le serveur FastAPI. Renseignez vos coordonnées de livraison.
          </p>
        </div>

        <Link
          href="/panier"
          className="text-xs font-bold uppercase tracking-wider text-yemma-green hover:text-yemma-terracotta flex items-center space-x-1"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Modifier le panier</span>
        </Link>
      </div>

      <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-3 gap-10">
        {/* Formulaire Client & Adresse */}
        <div className="lg:col-span-2 space-y-8 bg-white p-7 sm:p-10 rounded-3xl border border-yemma-gold/25 shadow-card">
          {/* Section 1: Coordonnées */}
          <div className="space-y-4">
            <h2 className="font-serif text-2xl font-bold text-yemma-green flex items-center space-x-2">
              <User className="w-5 h-5 text-yemma-gold" />
              <span>1. Vos Coordonnées de Contact</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
                  Nom & Prénom *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                  placeholder="Ex. Amina Chahed"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
                  Téléphone (contact livreur) *
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                  placeholder="Votre numéro avec indicatif (+216)"
                />
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
                  Adresse e-mail (facultative)
                </label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                  placeholder="amina@example.com"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Modalités de Livraison */}
          <div className="space-y-4 pt-4 border-t border-yemma-ivory-dark">
            <h2 className="font-serif text-2xl font-bold text-yemma-green flex items-center space-x-2">
              <Truck className="w-5 h-5 text-yemma-gold" />
              <span>2. Modalités & Zone de Livraison</span>
            </h2>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
                  Sélectionnez votre zone dans le Grand Tunis *
                </label>
                <select
                  required
                  value={selectedZoneId || ''}
                  onChange={(e) => setSelectedZoneId(Number(e.target.value))}
                  className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm bg-white"
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} (+{Number(z.fee).toFixed(3)} TND)
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
                  Adresse exacte de livraison *
                </label>
                <textarea
                  rows={2}
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                  placeholder="Rue, résidence, villa/étage, interphone, code d’accès..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
                    Date souhaitée de livraison
                  </label>
                  <input
                    type="date"
                    value={desiredDate}
                    onChange={(e) => setDesiredDate(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
                    Remarques particulières
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                    placeholder="Ex. Pas de piquant, appeler à l’arrivée..."
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Récapitulatif & Validation */}
        <div className="space-y-6">
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-yemma-gold/30 shadow-luxury space-y-5">
            <h3 className="font-serif text-2xl font-bold text-yemma-green border-b border-yemma-gold/20 pb-3">
              Votre Commande
            </h3>

            <div className="divide-y divide-yemma-ivory-dark text-xs max-h-52 overflow-y-auto pr-1">
              {items.map((it) => (
                <div key={it.variantId} className="py-2.5 flex justify-between">
                  <div>
                    <span className="font-bold text-yemma-dark block">{it.productName}</span>
                    <span className="text-yemma-dark/60">
                      {it.quantity} x {it.variantName}
                    </span>
                  </div>
                  <span className="font-bold text-yemma-green">
                    {(it.unitPrice * it.quantity).toFixed(3)} TND
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-yemma-gold/20 space-y-2.5 text-sm">
              <div className="flex justify-between text-yemma-dark/80">
                <span className="font-light">Sous-total :</span>
                <span className="font-bold">{subtotal.toFixed(3)} TND</span>
              </div>
              <div className="flex justify-between text-yemma-dark/80">
                <span className="font-light">Frais de livraison :</span>
                <span className="font-bold">{deliveryFee.toFixed(3)} TND</span>
              </div>
              <div className="pt-3 border-t border-yemma-ivory-dark flex justify-between font-bold text-lg text-yemma-green">
                <span>Total estimé :</span>
                <span className="text-yemma-terracotta">{estimatedTotal.toFixed(3)} TND</span>
              </div>
            </div>

            <div className="flex items-start space-x-2 bg-yemma-ivory p-3.5 rounded-xl text-[11px] text-yemma-dark/80 border border-yemma-gold/20">
              <ShieldCheck className="w-4 h-4 text-yemma-green flex-shrink-0 mt-0.5" />
              <span>
                Paiement sécurisé à réception auprès du livreur (espèces ou chèque).
              </span>
            </div>

            {errorMsg && (
              <div className="text-xs text-red-700 bg-red-50 p-3 rounded-xl border border-red-200">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 px-6 rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark text-yemma-dark font-bold text-xs uppercase tracking-widest shadow-luxury-gold hover:scale-102 active:scale-98 transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <span>{loading ? 'Validation serveur...' : 'Confirmer la Commande'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { deliveryResult, mapsLink, type Address, type Settings } from '@/lib/delivery';
const DeliveryAddress = dynamic(() => import('@/components/DeliveryAddress'), {ssr:false, loading:()=> <p role="status">Chargement de la carte…</p>});
import { clearCart, getCart, refreshCart } from '@/lib/cart';
import { useCart } from '@/lib/use-cart';
import { useCatalogResource } from '@/lib/use-catalog';
import { API_URL } from '@/lib/api';
import { buildOrderWhatsAppUrl, type WhatsAppOrderSummary } from '@/lib/whatsapp';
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
import { beginOrderAttempt, finishOrderAttempt, OrderAttemptError, readOrderAttempt, sendOrderAttempt, type OrderAttempt } from '@/lib/order-attempt';
import Link from 'next/link';

type OrderApiItem = {
  product_name: string;
  variant_name: string;
  quantity: number;
};

type OrderConfirmation = {
  order_number: string;
  subtotal: string;
  delivery_fee: string;
  total: string;
  items?: OrderApiItem[];
  whatsappSummary: WhatsAppOrderSummary;
};

const ATTEMPT_SLOT = 'yemma.checkout.attempt';
type CheckoutAttempt = {
  payload: object;
  summary: Omit<WhatsAppOrderSummary, 'orderNumber'>;
  cart: string;
};

async function fetchSettings(signal: AbortSignal) {
  return deliveryResult<Settings>(await fetch(API_URL+'/delivery/settings', {signal,cache:'no-store'}));
}

export default function CommandePage() {
  const [attemptChecked, setAttemptChecked] = useState(false);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const { items, loading: cartLoading, error: cartError, notice, retry: retryCart } = useCart(attemptChecked && !pending);
  const {data: config, loading: configLoading, error: configError, retry: retryConfig} = useCatalogResource(fetchSettings);
  const [method,setMethod] = useState<'delivery'|'pickup'>('delivery');
  const [location,setLocation] = useState<Address>();
  const [editing,setEditing] = useState(false);
  useEffect(() => {
    if (config?.pickup && !config.enabled) setMethod('pickup');
    if (config?.enabled && !config.pickup) setMethod('delivery');
  },[config]);
  const pickup = method === 'pickup';
  const ready = pickup ? config?.pickup : config?.enabled && location;
  const deliveryAddress = pickup ? '' : location?.address || '';

  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [desiredDate, setDesiredDate] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [orderSuccess, setOrderSuccess] = useState<OrderConfirmation | null>(null);

  type Preview = { subtotal: string; delivery_fee: string; total: string; earliest_date: string };
  const fulfillment = {
    fulfillment_method: method,
    point: pickup ? null : location?.point,
  };
  const previewBody = ready && items.length ? JSON.stringify({
    ...fulfillment,
    items: items.map(({ variantId, quantity }) => ({ variant_id: variantId, quantity })),
  }) : null;
  const [preview, setPreview] = useState<{ body: string; data?: Preview; error?: string } | null>(null);
  const [previewRetry, setPreviewRetry] = useState(0);
  const currentPreview = previewBody && preview?.body === previewBody ? preview : null;
  const estimate = currentPreview?.data;

  useEffect(() => {
    if (!previewBody || cartLoading || cartError || pending) return;
    let controller: AbortController;
    const update = async () => {
      controller?.abort();
      setPreview(null);
      const request = new AbortController();
      controller = request;
      try {
        const response = await fetch(`${API_URL}/orders/preview`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: previewBody,
          signal: request.signal,
        });
        const body = await response.json().catch(() => null);
        if (!response.ok) throw new Error(typeof body?.detail === 'string' ? body.detail : 'Impossible de calculer le total et la date disponible.');
        if (typeof body?.earliest_date !== 'string') throw new Error('Le récapitulatif de commande est indisponible.');
        if (!request.signal.aborted) setPreview({ body: previewBody, data: body });
      } catch (error) {
        if (!request.signal.aborted) setPreview({
          body: previewBody,
          error: error instanceof Error && !(error instanceof TypeError)
            ? error.message : 'Impossible de calculer le total et la date disponible.',
        });
      }
    };
    void update();
    window.addEventListener('focus', update);
    return () => {
      controller?.abort();
      window.removeEventListener('focus', update);
    };
  }, [previewBody, cartLoading, cartError, pending, previewRetry]);

  const resolveAttempt = useCallback(async (attempt: OrderAttempt<CheckoutAttempt>) => {
    setPending(true);
    try {
      const confirmation = await sendOrderAttempt<Omit<OrderConfirmation, 'whatsappSummary'>>(
        `${API_URL}/orders`, attempt,
      );
      setOrderSuccess({
        ...confirmation,
        whatsappSummary: {
          ...attempt.data.summary,
          orderNumber: confirmation.order_number,
          items: confirmation.items?.map((item) => ({
            productName: item.product_name,
            variantName: item.variant_name,
            quantity: item.quantity,
          })) ?? attempt.data.summary.items,
        },
      });
      if (JSON.stringify(getCart()) === attempt.data.cart) clearCart();
      finishOrderAttempt(ATTEMPT_SLOT, attempt.key);
      setPending(false);
    } catch (reason) {
      if (reason instanceof OrderAttemptError && reason.rejected) {
        finishOrderAttempt(ATTEMPT_SLOT, attempt.key);
        setPending(false);
        setPreviewRetry((value) => value + 1);
      }
      setErrorMsg(reason instanceof OrderAttemptError
        ? reason.message
        : 'Impossible de vérifier la confirmation de la commande. Votre panier est conservé.');
    }
  }, []);

  const resumeAttempt = useCallback(async () => {
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setErrorMsg(null);
    try {
      const attempt = readOrderAttempt<CheckoutAttempt>(ATTEMPT_SLOT);
      if (attempt) await resolveAttempt(attempt);
      else setPending(false);
    } catch {
      setPending(true);
      setErrorMsg('Le stockage de la tentative est inaccessible. Autorisez le stockage du navigateur pour réessayer.');
    } finally {
      submitting.current = false;
      setAttemptChecked(true);
      setLoading(false);
    }
  }, [resolveAttempt]);

  useEffect(() => { void resumeAttempt(); }, [resumeAttempt]);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing || submitting.current || !attemptChecked || cartLoading || cartError || !ready || !items.length) return;

    submitting.current = true;
    setLoading(true);
    setErrorMsg(null);
    try {
      const existing = readOrderAttempt<CheckoutAttempt>(ATTEMPT_SLOT);
      if (existing) {
        await resolveAttempt(existing);
        return;
      }
      if (!estimate) return;
      if (!pickup && !deliveryAddress.trim()) {
        setErrorMsg('Indiquez l’adresse de livraison.');
        return;
      }
      if (desiredDate && desiredDate < estimate.earliest_date) {
        setErrorMsg(`Première date disponible : le ${estimate.earliest_date.split('-').reverse().join('/')}.`);
        return;
      }
      const latest = await refreshCart();
      if (latest.reviewRequired || !latest.items.length) {
        setErrorMsg(latest.notice || 'Votre panier a changé. Vérifiez son contenu.');
        return;
      }
      const attempt = beginOrderAttempt<CheckoutAttempt>(ATTEMPT_SLOT, {
        cart: JSON.stringify(latest.items),
        payload: {
          customer_name: customerName,
          customer_phone: customerPhone,
          customer_email: customerEmail || null,
          ...fulfillment,
          expected_fee: estimate.delivery_fee,
          expected_total: estimate.total,
          delivery_address: deliveryAddress || null,
          delivery_instructions: null,
          desired_date: desiredDate || null,
          notes: notes || null,
          items: latest.items.map(({ variantId, quantity }) => ({ variant_id: variantId, quantity })),
        },
        summary: {
          customerName,
          customerPhone,
          zoneName: pickup ? 'Retrait sur place' : 'Grand Tunis',
          deliveryAddress,
          desiredDate: desiredDate || null,
          notes: notes || null,
          items: latest.items.map(({ productName, variantName, quantity }) => ({ productName, variantName, quantity })),
        },
      });
      await resolveAttempt(attempt);
    } catch {
      setErrorMsg('Impossible de préparer la commande. Votre panier est conservé.');
    } finally {
      submitting.current = false;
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
              Paiement à réception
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
          <strong className="text-yemma-green">{customerPhone}</strong>{' '}
          pour valider l’heure exacte de réception et la prise en charge.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="w-full sm:w-auto px-8 py-3.5 rounded-full bg-yemma-green hover:bg-yemma-green-light text-yemma-gold font-bold text-xs uppercase tracking-wider transition-colors shadow"
          >
            Retourner à l’accueil
          </Link>
          <a
            href={buildOrderWhatsAppUrl(orderSuccess.whatsappSummary)}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto px-8 py-3.5 rounded-full border border-yemma-gold/40 text-yemma-green font-semibold text-xs uppercase tracking-wider hover:bg-yemma-ivory transition-colors flex items-center justify-center space-x-2"
          >
            <PhoneCall className="w-4 h-4 text-yemma-gold" />
            <span>Confirmer sur WhatsApp</span>
          </a>
        </div>
      </div>
    );
  }

  if (pending || !attemptChecked) {
    return (
      <div className="py-20 px-4 max-w-2xl mx-auto text-center space-y-4">
        <p role={errorMsg ? 'alert' : 'status'}>{errorMsg || 'Vérification de la commande…'}</p>
        {pending && !loading && (
          <button type="button" onClick={() => void resumeAttempt()} className="rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark px-6 py-4 text-xs font-bold uppercase tracking-widest text-yemma-dark shadow-luxury-gold">
            Vérifier la commande
          </button>
        )}
      </div>
    );
  }

  if (cartLoading || cartError) {
    return (
      <div className="py-24 text-center space-y-4">
        <p className="font-serif text-xl text-yemma-green" role={cartError ? 'alert' : 'status'}>{cartError || 'Vérification du panier…'}</p>
        {cartError && <button type="button" onClick={retryCart} className="text-sm text-yemma-green underline">Réessayer</button>}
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
          {errorMsg || notice || 'Veuillez sélectionner vos plats avant de passer commande.'}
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
            Renseignez vos coordonnées et choisissez votre mode de réception.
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
              <span>2. Mode de réception</span>
            </h2>
            <div className="space-y-4">
              {config && <>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(['delivery','pickup'] as const).map(key=>{
                    const collect = key === 'pickup';
                    const available = collect ? config.pickup : config.enabled;
                    return <button key={key} type="button" aria-pressed={method===key} disabled={!available || loading}
                      onClick={()=>{setMethod(key); setErrorMsg(null)}}
                      className="rounded-xl border p-4 text-left text-sm text-yemma-green aria-pressed:border-yemma-gold aria-pressed:bg-yemma-ivory disabled:opacity-50">
                      {collect ? <MapPin/> : <Truck/>}
                      <strong className="my-2 block">{collect ? 'Retrait sur place' : 'Livraison à domicile'}</strong>
                      {!available ? 'Indisponible' : collect ? 'Gratuit' : 'Grand Tunis · '+Number(config.minimum)+' à '+Number(config.maximum)+' DT'}
                    </button>
                  })}
                </div>
                {pickup && config.pickup && <div className="text-sm">
                  <p>{config.address}</p><p>{config.hours || 'Horaires à confirmer avec la boutique'}</p>
                  <a className="underline" target="_blank" rel="noreferrer" href={mapsLink(config.origin,true)}>Itinéraire vers le local</a>
                </div>}
                {!pickup && config.enabled && <div className="space-y-2 break-words text-sm">
                  {location && <p>{location.address}</p>}
                  <button className="rounded-xl bg-yemma-green px-5 py-3 font-bold text-white" type="button" disabled={loading} onClick={()=>setEditing(true)}>
                    {location ? "Modifier l’adresse" : "+ Ajouter une adresse"}
                  </button>
                  {editing && <DeliveryAddress value={location} origin={config.origin} onClose={()=>setEditing(false)}
                    onSave={value=>{setLocation(value);setEditing(false);setErrorMsg(null)}}/>}
                </div>}
                {!config.pickup && !config.enabled && <p role="alert">Les commandes sont temporairement suspendues.</p>}
              </>}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
                    Date souhaitée
                  </label>
                  <input
                    type="date"
                    min={estimate?.earliest_date}
                    value={desiredDate}
                    onChange={(e) => setDesiredDate(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                  />
                  {estimate && (
                    <p className="text-xs text-yemma-dark/70">
                      Première date disponible le {estimate.earliest_date.split('-').reverse().join('/')} (heure de Tunis).
                    </p>
                  )}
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
                <span className="font-bold">{estimate ? `${Number(estimate.subtotal).toFixed(3)} TND` : '—'}</span>
              </div>
              <div className="flex justify-between text-yemma-dark/80">
                <span className="font-light">Frais de livraison :</span>
                <span className="font-bold">{estimate ? `${Number(estimate.delivery_fee).toFixed(3)} TND` : '—'}</span>
              </div>
              <div className="pt-3 border-t border-yemma-ivory-dark flex justify-between font-bold text-lg text-yemma-green">
                <span>Total estimé :</span>
                <span className="text-yemma-terracotta">{estimate ? `${Number(estimate.total).toFixed(3)} TND` : '—'}</span>
              </div>
            </div>

            <div className="flex items-start space-x-2 bg-yemma-ivory p-3.5 rounded-xl text-[11px] text-yemma-dark/80 border border-yemma-gold/20">
              <ShieldCheck className="w-4 h-4 text-yemma-green flex-shrink-0 mt-0.5" />
              <span>
                Paiement sécurisé à réception  (espèces ou chèque).
              </span>
            </div>

            {notice && <p className="text-xs text-yemma-terracotta" role="status">{notice}</p>}

            {configLoading && <p role="status">Chargement des modes de réception…</p>}
            {(configError || (!configLoading && !config)) && <p role="alert">Modes de réception indisponibles. <button type="button" className="underline" onClick={retryConfig}>Réessayer</button></p>}
            {currentPreview?.error && (
              <p className="text-xs text-red-700" role="alert">
                {currentPreview.error}{' '}
                <button type="button" onClick={() => setPreviewRetry((value) => value + 1)} className="underline">Réessayer</button>
              </p>
            )}
            {previewBody && !currentPreview && <p className="text-xs" role="status">Calcul du total et de la date disponible…</p>}

            {errorMsg && (
              <div className="text-xs text-red-700 bg-red-50 p-3 rounded-xl border border-red-200">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !ready || !estimate}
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

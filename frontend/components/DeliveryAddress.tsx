'use client';

import { useEffect, useRef, useState } from 'react';
import AdminDialog from './AdminDialog';
import DeliveryMap from './DeliveryMap';
import { API_URL } from '@/lib/api';
import { deliveryResult, type Address, type Point, type Quote } from '@/lib/delivery';

export default function DeliveryAddress({origin, value, onClose, onSave}: {
  origin: Point; value?: Address; onClose: () => void; onSave: (address:Address) => void;
}) {
  const [address,setAddress] = useState(value?.address || '');
  const [point,setPoint] = useState(value?.point);
  const [estimate,setEstimate] = useState<{point:Point; quote?:Quote; error?:string}>();
  const [retry,setRetry] = useState(0);
  const [addressLoading,setAddressLoading] = useState(false);
  const addressRequest = useRef<AbortController>();
  const current = estimate?.point === point ? estimate : undefined;

  useEffect(() => () => addressRequest.current?.abort(), []);

  async function changePoint(nextPoint: Point) {
    addressRequest.current?.abort();
    const controller = new AbortController();
    addressRequest.current = controller;
    setPoint(nextPoint);
    setAddressLoading(true);
    try {
      const response = await fetch(API_URL+'/delivery/reverse', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(nextPoint),
        signal:controller.signal,
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) throw Error(typeof data.detail === 'string' ? data.detail : 'Adresse indisponible.');
      if (typeof data.address === 'string') setAddress(data.address);
    } catch {
      if (!controller.signal.aborted) setAddress('');
    } finally {
      if (!controller.signal.aborted) setAddressLoading(false);
    }
  }

  useEffect(() => {
    if (!point) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const quote = await deliveryResult<Quote>(await fetch(API_URL+'/delivery/quote', {
          method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(point), signal:controller.signal,
        }));
        if (!controller.signal.aborted) setEstimate({point,quote});
      } catch (e) {
        if (!controller.signal.aborted) setEstimate({point,error:e instanceof Error && !(e instanceof TypeError) ? e.message : 'Calcul indisponible.'});
      }
    },250);
    return () => { clearTimeout(timer); controller.abort(); };
  },[point,retry]);

  return <AdminDialog labelledBy="address-title" onClose={onClose}
    className="delivery-dialog m-auto max-h-[92dvh] w-[min(94vw,620px)] rounded-2xl bg-white text-[#123328] backdrop:bg-black/40">
    <div onKeyDown={e=>{if(e.key==='Enter' && e.target instanceof HTMLInputElement) e.preventDefault()}} className="space-y-4 p-4 sm:p-6">
      <header className="flex items-center justify-between gap-2">
        <h2 id="address-title" className="font-serif text-2xl font-bold">Où souhaitez-vous être livré ?</h2>
        <button type="button" aria-label="Fermer" className="min-w-11 h-11 text-2xl" onClick={onClose}>×</button>
      </header>
      <p className="text-sm">Touchez la carte ou déplacez le repère jusqu’à votre entrée.</p>
      <DeliveryMap point={point} origin={origin} onChange={changePoint}/>
      <label className="block text-sm">Adresse complète *
        <input className="mt-1 w-full rounded-xl border p-3" value={addressLoading ? 'Recherche de l’adresse…' : address} readOnly autoComplete="street-address" maxLength={500} placeholder="Déplacez le repère sur la carte"/>
      </label>
      <div role="status" className="text-sm font-semibold">
        {current?.error ? <p className="text-red-700">{current.error} <button type="button" className="underline" onClick={()=>{setEstimate(undefined);setRetry(v=>v+1)}}>Réessayer</button></p>
          : current?.quote ? 'Livraison · '+Number(current.quote.fee)+' DT' : point ? 'Calcul en cours…' : 'Sélectionnez une position.'}
      </div>
      <button type="button" className="w-full rounded-xl bg-[#123328] p-3 font-semibold text-white disabled:opacity-50"
        disabled={!point || !current?.quote || !address.trim()} onClick={()=>point && onSave({point,address:address.trim()})}>
        Confirmer cette adresse
      </button>
    </div>
  </AdminDialog>;
}

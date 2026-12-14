'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import AdminDialog from '@/components/AdminDialog';
import { adminFetch } from '@/lib/admin-api';
import { deliveryResult, type Settings, type Point, type Quote } from '@/lib/delivery';

const DeliveryMap = dynamic(()=>import('@/components/DeliveryMap'), {ssr:false});
const fields = {
  minimum:'Tarif minimum (DT)', maximum:'Tarif maximum (DT)', included:'Distance incluse (km)',
  rate:'DT par km supplémentaire', factor:'Coefficient routier', step:'Arrondi supérieur (DT)',
  minimum_order:'Commande minimum (DT)',
};
const keys = Object.keys(fields) as (keyof typeof fields)[];
const url = '/api/v1/admin/delivery/';
const button = 'rounded-xl bg-[#123328] px-5 py-3 font-semibold text-white disabled:opacity-50';
const input = 'mt-1 w-full rounded-xl border p-3';
function message(e: unknown) {
  return e instanceof Error && !(e instanceof TypeError) ? e.message : 'Service indisponible. Réessayez.';
}

export default function Livraison() {
  const [config,setConfig] = useState<Settings>();
  const [draft,setDraft] = useState<Settings>();
  const [point,setPoint] = useState<Point>();
  const [status,setStatus] = useState('');
  const [error,setError] = useState('');
  const [saving,setSaving] = useState(false);
  async function load() {
    setError('');
    try {setConfig(await deliveryResult<Settings>(await adminFetch(url+'settings')))}
    catch(e){setError(message(e))}
  }
  useEffect(()=>{void load()},[]);
  useEffect(()=>{
    if (!point || !config) return;
    const controller = new AbortController();
    setStatus('Calcul en cours…');
    adminFetch(url+'simulate',{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({point,config})})
      .then(deliveryResult<Quote>).then(q=>{
        if (!controller.signal.aborted) setStatus('Zone desservie · '+q.direct+' km à vol d’oiseau · '+q.distance+' km estimés · '+Number(q.fee)+' DT');
      }).catch(e=>{if (!controller.signal.aborted) setStatus(message(e))});
    return ()=>controller.abort();
  },[config,point]);

  async function save() {
    if (saving || !draft) return;
    setSaving(true);
    setError('');
    try {
      setConfig(await deliveryResult<Settings>(await adminFetch(url+'settings',{
        method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft),
      })));
      setDraft(undefined);
    } catch(e){setError(message(e))}
    finally {setSaving(false)}
  }
  return <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 text-sm text-[#123328] sm:px-8">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="font-serif text-4xl">Livraison</h1>
      {config && <button className={button} onClick={()=>setDraft(config)}>Modifier les paramètres</button>}
    </header>
    {!config ? error ? <p role="alert">{error} <button className="underline" onClick={load}>Réessayer</button></p> : <p>Chargement…</p> :
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-3 rounded-2xl border bg-white p-5">
          <h2 className="font-serif text-2xl">Point de départ et retrait</h2>
          <p>{config.address} · {config.origin.latitude}, {config.origin.longitude}</p>
          <p>{config.hours || 'Horaires à confirmer'}</p>
          <p>Livraison {config.enabled?'active':'désactivée'} · Retrait {config.pickup?'actif':'désactivé'}</p>
          <dl>{keys.map(k=><div key={k} className="flex justify-between gap-3 border-t py-3"><dt>{fields[k]}</dt><dd className="font-bold">{Number(config[k])}</dd></div>)}</dl>
        </section>
        <section className="space-y-4 rounded-2xl border bg-white p-5">
          <h2 className="font-serif text-2xl">Simuler une livraison</h2>
          <DeliveryMap origin={config.origin} point={point} onChange={setPoint}/>
          <p role="status" className="rounded-xl bg-[#FAF7F2] p-4">{status || 'Sélectionnez une destination sur la carte.'}</p>
        </section>
      </div>}
    {draft && config && <AdminDialog labelledBy="delivery-title" className="admin-form-dialog" busy={saving} onClose={()=>{setDraft(undefined);setError('')}}>
      <form onSubmit={e=>{e.preventDefault();void save()}} className="max-h-[92dvh] w-full max-w-2xl space-y-4 overflow-auto rounded-2xl bg-white p-5 text-left">
        <h2 id="delivery-title" className="font-serif text-2xl">Paramètres de livraison</h2>
        <DeliveryMap origin={config.origin} point={draft.origin} onChange={origin=>setDraft({...draft,origin})}/>
        <p>Déplacez le repère du local · {draft.origin.latitude}, {draft.origin.longitude}</p>
        <label className="block">Adresse du local<input required maxLength={200} className={input} value={draft.address} onChange={e=>setDraft({...draft,address:e.target.value})}/></label>
        <label className="block">Horaires de retrait<input maxLength={200} className={input} value={draft.hours} onChange={e=>setDraft({...draft,hours:e.target.value})}/></label>
        <div className="flex flex-wrap gap-4">
          <label><input type="checkbox" checked={draft.enabled} onChange={e=>setDraft({...draft,enabled:e.target.checked})}/> Livraison active</label>
          <label><input type="checkbox" checked={draft.pickup} onChange={e=>setDraft({...draft,pickup:e.target.checked})}/> Retrait actif</label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {keys.map(k=><label key={k}>{fields[k]}<input className={input} type="number" required step="0.001" min="0" value={draft[k]} onChange={e=>setDraft({...draft,[k]:e.target.value})}/></label>)}
        </div>
        <p>Les tarifs doivent rester entre 5 et 12 DT. Un minimum de commande de 0 désactive ce seuil.</p>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <div className="flex justify-end gap-4">
          <button type="button" disabled={saving} onClick={()=>{setDraft(undefined);setError('')}}>Annuler</button>
          <button className={button} disabled={saving}>{saving?'Enregistrement…':'Enregistrer'}</button>
        </div>
      </form>
    </AdminDialog>}
  </main>;
}

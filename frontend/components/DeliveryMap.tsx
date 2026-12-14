'use client';

import { useEffect, useRef, useState } from 'react';
import type { Map as LeafletMap, Marker } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { API_URL } from '@/lib/api';
import type { Point } from '@/lib/delivery';

export default function DeliveryMap({origin, point, onChange}: {
  origin: Point; point?: Point; onChange: (point: Point) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap>();
  const marker = useRef<Marker>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [search,setSearch] = useState('');
  const [searching,setSearching] = useState(false);
  const [results,setResults] = useState<{display_name:string; lat:string; lon:string}[]>([]);
  const provider = process.env.NEXT_PUBLIC_ADDRESS_SEARCH_URL;
  async function findAddress() {
    if (!provider || searching || !search.trim()) return;
    setSearching(true);
    setResults([]);
    try {
      const url = new URL(provider);
      url.search = new URLSearchParams({q:search.trim(), countrycodes:'tn', limit:'4', format:'jsonv2'}).toString();
      const response = await fetch(url,{signal:AbortSignal.timeout(8000)});
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!Array.isArray(data) || !data.length) throw Error();
      setResults(data);
      setError('');
    } catch {
      setError('Recherche infructueuse. Sélectionnez la position sur la carte.');
    } finally {setSearching(false)}
  }
  const [busy, setBusy] = useState(false);
  const latest = useRef({origin, point, onChange});
  latest.current = {origin, point, onChange};

  useEffect(() => {
    const controller = new AbortController();
    const fail = () => {
      if (!controller.signal.aborted) setError('Carte indisponible. Réessayez ou choisissez le retrait.');
    };
    async function init() {
      const L = await import('leaflet');
      if (!container.current || controller.signal.aborted) return;
      const {origin, point} = latest.current;
      const start = point || origin;
      const view = L.map(container.current).setView([start.latitude, start.longitude], point ? 16 : 12);
      map.current = view;
      L.tileLayer(process.env.NEXT_PUBLIC_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: process.env.NEXT_PUBLIC_TILE_ATTRIBUTION || '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · geoBoundaries',
        maxZoom: 19,
      }).on('tileerror', fail).addTo(view);
      const select = ({lat, lng}: {lat:number; lng:number}) => {
        latest.current.onChange({latitude: +lat.toFixed(7), longitude: +lng.toFixed(7)});
      };
      view.on('click', e => select(e.latlng));
      const pin = L.marker([start.latitude, start.longitude], {
        draggable: true, title: 'Position choisie',
        icon: L.divIcon({className:'', iconSize:[24,24], html:'<div style="height:24px;border:3px solid white;border-radius:50%;background:#123328;box-shadow:0 1px 6px #333"></div>'}),
      });
      marker.current = pin;
      pin.on('dragend', () => select(pin.getLatLng()));
      if (point) pin.addTo(view);
      const response = await fetch(API_URL + '/delivery/boundary', {signal: controller.signal});
      if (!response.ok) throw Error();
      const boundary = await response.json();
      if (!controller.signal.aborted) L.geoJSON(boundary, {interactive:false, style:{color:'#986728', weight:2, fillOpacity:0.045}}).addTo(view);
    }
    init().catch(fail);
    return () => {
      controller.abort();
      map.current?.remove();
      map.current = undefined;
      marker.current = undefined;
    };
  }, [retry]);

  useEffect(() => {
    if (!point || !map.current || !marker.current) return;
    const pos: [number,number] = [point.latitude, point.longitude];
    marker.current.setLatLng(pos).addTo(map.current);
    map.current.panTo(pos);
  }, [point]);

  function locate() {
    setBusy(true);
    const fail = () => { setBusy(false); setError('GPS indisponible. Sélectionnez votre position sur la carte.'); };
    if (!navigator.geolocation) return fail();
    navigator.geolocation.getCurrentPosition(({coords}) => {
      setBusy(false);
      setError('');
      onChange({latitude:coords.latitude, longitude:coords.longitude});
      map.current?.setView([coords.latitude,coords.longitude], 17);
    }, fail, {timeout:10000, enableHighAccuracy:true});
  }

  return <div className="space-y-2 text-sm">
    {provider && <>
      <div className="flex gap-2">
        <input className="min-w-0 flex-1 rounded-xl border p-2" value={search} placeholder="Rechercher une adresse" aria-label="Rechercher une adresse"
          onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void findAddress()}}}/>
        <button type="button" disabled={searching} onClick={findAddress}>{searching?'Recherche…':'Chercher'}</button>
      </div>
      {results.map((r,i)=><button key={i} type="button" className="block text-left underline" onClick={()=>{
        onChange({latitude:Number(r.lat),longitude:Number(r.lon)});
        map.current?.setView([Number(r.lat),Number(r.lon)],16);
        setResults([]);
      }}>{r.display_name}</button>)}
    </>}
    <div className="flex flex-wrap gap-3 font-semibold underline">
      <button type="button" disabled={busy} onClick={locate}>{busy ? 'Localisation…' : 'Utiliser ma position actuelle'}</button>
      <button type="button" onClick={() => map.current?.setView([origin.latitude,origin.longitude],12)}>Recentrer sur le local</button>
    </div>
    <div ref={container} aria-label="Carte du Grand Tunis" className="isolate h-[min(38dvh,340px)] min-h-48 rounded-xl" />
    <button type="button" className="underline" onClick={() => {
      const center = map.current?.getCenter();
      if (center) onChange({latitude:center.lat, longitude:center.lng});
    }}>Choisir le centre de la carte</button>
    {error && <p role="alert" className="text-red-700">{error} <button type="button" className="underline" onClick={() => {setError(''); setRetry(v=>v+1)}}>Réessayer</button></p>}
  </div>;
}

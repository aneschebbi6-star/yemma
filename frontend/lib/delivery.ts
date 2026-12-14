export type Point = { latitude: number; longitude: number };
export type Address = { point: Point; address: string };
export type Settings = {
  origin: Point; address: string; hours: string; enabled: boolean; pickup: boolean;
  minimum: string; maximum: string; included: string; rate: string; factor: string; step: string; minimum_order: string;
};
export type Quote = {direct: string; distance: string; fee: string};
export function mapsLink(p: Point, route=false) {
  return 'https://www.google.com/maps/' + (route ? 'dir/?api=1&destination=' : 'search/?api=1&query=') + p.latitude + ',' + p.longitude;
}
export async function deliveryResult<T>(res: Response): Promise<T> {
  const data = await res.json();
  if (!res.ok) throw Error(typeof data.detail === 'string' ? data.detail : 'Vérifiez les coordonnées et les paramètres de livraison.');
  return data;
}

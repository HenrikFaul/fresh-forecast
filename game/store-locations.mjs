/** Geographic labels only; no actual premises, retailer affiliation, coordinates or measured data. */
export const STORE_LOCATIONS=Object.freeze({
  'FF-07':'Budapest – Örs vezér tere',
  'FF-12':'Budapest – Gazdagrét',
  'FF-19':'Budapest – Váci út',
  'FF-23':'Dunakeszi – Fóti út',
  'FF-25':'Budapest – Kelenföld',
  'FF-26':'Budapest – Újpest-központ',
});
export function storeLocation(id){
 const key=String(id).toUpperCase();
 if(!Object.hasOwn(STORE_LOCATIONS,key))throw new RangeError('Unknown illustrative store');
 return STORE_LOCATIONS[key];
}

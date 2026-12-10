import type { Customer, LatLng } from "./customer";

// Solo lo que se usa de Google Maps
export type Place = { address_components?: { long_name: string; short_name: string; types: string[] }[]; geometry?: { location?: { lat(): number; lng(): number } } };
type Listener = { addListener(event: string, fn: (e: { latLng?: { lat(): number; lng(): number } }) => void): void };
export type GMap = Listener & { panTo(p: LatLng): void; setZoom(z: number): void; getZoom(): number };
export type GMarker = Listener & { setPosition(p: LatLng): void; setVisible(v: boolean): void };
export type Geocoder = { geocode(req: { location: LatLng }): Promise<{ results: Place[] }> };
export type Maps = {
  Map: new (el: HTMLElement, o: object) => GMap;
  Marker: new (o: object) => GMarker;
  Geocoder: new () => Geocoder;
  places: { Autocomplete: new (input: HTMLInputElement, o: object) => Listener & { getPlace(): Place } };
};
declare global {
  interface Window {
    google?: { maps: Maps };
    aborigenMaps?: () => void;
    gm_authFailure?: () => void;
  }
}

let loading: Promise<Maps> | null = null;

/** onDenied: Google avisa después de cargar si la clave no vale para esta web. */
export function loadMaps(onDenied: () => void): Promise<Maps> {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
  if (!key) return Promise.reject(new Error("Falta NEXT_PUBLIC_GOOGLE_MAPS_KEY en .env.local"));
  window.gm_authFailure = onDenied;
  loading ??= new Promise<Maps>((ok, fail) => {
    window.aborigenMaps = () => ok(window.google!.maps);
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${key}&libraries=places&language=es&region=ES&loading=async&callback=aborigenMaps`;
    s.async = true;
    s.onerror = () => {
      loading = null;
      fail(new Error("No se pudo cargar Google Maps"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** Google puede devolver primero una estación o un barrio: se prefiere un portal y, si no, una calle. */
export const bestPlace = (results: Place[]): Place | undefined => {
  const has = (p: Place, type: string) => p.address_components?.some((c) => c.types.includes(type));
  return results.find((p) => has(p, "street_number") && has(p, "route")) ?? results.find((p) => has(p, "route")) ?? results[0];
};

export type AddressParts = Pick<Customer, "calle" | "cp" | "ciudad" | "provincia">;

/** Saca la dirección de un resultado de Google. null si no está en España. */
export function addressFrom(place: Place | undefined): AddressParts | null {
  const find = (...types: string[]) => {
    for (const t of types) {
      const c = place?.address_components?.find((x) => x.types.includes(t));
      if (c) return c;
    }
  };
  if (find("country")?.short_name !== "ES") return null;
  const name = (...types: string[]) => find(...types)?.long_name ?? "";
  return {
    calle: [name("route"), name("street_number")].filter(Boolean).join(" "),
    cp: name("postal_code"),
    ciudad: name("locality", "postal_town", "administrative_area_level_4"),
    provincia: name("administrative_area_level_2", "administrative_area_level_1"),
  };
}

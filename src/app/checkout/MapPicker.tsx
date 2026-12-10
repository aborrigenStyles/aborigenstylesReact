"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import Image from "next/image";
import type { LatLng } from "@/lib/customer";
import { addressFrom, bestPlace, loadMaps, type AddressParts, type Geocoder, type GMap, type GMarker } from "@/lib/maps";

const SPAIN = { lat: 40.2, lng: -3.7 };
type Point = { at: LatLng; address: AddressParts | null };

type Props = {
  start: LatLng | null;
  onAccept: (p: Point) => void;
  onManual: () => void;
  onClose: () => void;
};

/** Mapa a pantalla completa, como el de la app. No es un <dialog> porque taparía las sugerencias de Google. */
export function MapPicker({ start, onAccept, onManual, onClose }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const g = useRef<{ map: GMap; marker: GMarker; geocoder: Geocoder } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [point, setPoint] = useState<Point | null>(null);
  const [msg, setMsg] = useState("");
  const [finding, setFinding] = useState(false);

  const show = (p: Point) => {
    setPoint(p);
    const m = g.current;
    if (!m) return;
    m.marker.setPosition(p.at);
    m.marker.setVisible(true);
    m.map.panTo(p.at);
    if (m.map.getZoom() < 15) m.map.setZoom(18);
  };

  // Del punto del mapa a la dirección escrita
  const locate = async (at: LatLng) => {
    if (!g.current) return;
    setMsg("");
    try {
      const { results } = await g.current.geocoder.geocode({ location: at });
      const address = addressFrom(bestPlace(results));
      if (!address) return setMsg("Solo enviamos a España. Elige una dirección de aquí.");
      show({ at, address });
      if (search.current) search.current.value = `${address.calle}, ${address.ciudad}`;
    } catch (e) {
      console.error(e);
      show({ at, address: null });
      setMsg("Hemos guardado el punto. Al aceptar tendrás que escribir la dirección.");
    }
  };

  const onPoint = useEffectEvent(locate);
  const onPlace = useEffectEvent(show);
  const onEscape = useEffectEvent(onClose);
  const first = useEffectEvent(() => start && locate(start));

  useEffect(() => {
    const input = search.current;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onEscape();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", key);
    input?.focus();

    let alive = true;
    loadMaps(() => alive && setState("error"))
      .then((maps) => {
        if (!alive || !box.current || !input) return;
        const map = new maps.Map(box.current, { center: SPAIN, zoom: 6, disableDefaultUI: true, zoomControl: true, clickableIcons: false, gestureHandling: "greedy" });
        const marker = new maps.Marker({ map, draggable: true, visible: false, title: "Ubicación de entrega" });
        g.current = { map, marker, geocoder: new maps.Geocoder() };
        const pick = (e: { latLng?: { lat(): number; lng(): number } }) => e.latLng && onPoint({ lat: e.latLng.lat(), lng: e.latLng.lng() });
        map.addListener("click", pick);
        marker.addListener("dragend", pick);

        const auto = new maps.places.Autocomplete(input, { componentRestrictions: { country: "es" }, fields: ["address_components", "geometry"], types: ["address"] });
        auto.addListener("place_changed", () => {
          const place = auto.getPlace();
          const at = place.geometry?.location;
          if (!at) return setMsg("Elige una dirección de la lista.");
          setMsg("");
          onPlace({ at: { lat: at.lat(), lng: at.lng() }, address: addressFrom(place) });
        });
        setState("ready");
        first();
      })
      .catch((e) => {
        console.error(e);
        if (alive) setState("error");
      });
    return () => {
      alive = false;
      g.current = null;
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", key);
      document.querySelectorAll(".pac-container").forEach((n) => n.remove());
    };
  }, []);

  const findMe = () => {
    setFinding(true);
    setMsg("");
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        await locate({ lat: p.coords.latitude, lng: p.coords.longitude });
        setFinding(false);
      },
      () => {
        setMsg("No hemos podido saber dónde estás. Busca tu dirección o toca el mapa.");
        setFinding(false);
      },
      { timeout: 10_000, enableHighAccuracy: true },
    );
  };

  return (
    <div className="mapper" role="dialog" aria-modal="true" aria-label="Ubicación de entrega">
      <div ref={box} className="mapper-map" />
      <div className="mapper-top">
        <input ref={search} className="mapper-search" placeholder="Ubicación de entrega" aria-label="Buscar dirección" />
        <button type="button" className="mapper-close" onClick={onClose} aria-label="Cerrar el mapa"><Image src="/images/iconos/cerrar.svg" alt="" width={64} height={64} unoptimized /></button>
      </div>
      <div className="mapper-foot">
        {state === "loading" && <p className="mapper-msg" role="status">Cargando el mapa…</p>}
        {state === "error" && <p className="mapper-msg" role="alert">El mapa no está disponible ahora. Escribe tu dirección a mano.</p>}
        {msg && <p className="mapper-msg" role="alert">{msg}</p>}
        {point?.address && !msg && <p className="mapper-msg" role="status">{[point.address.calle, point.address.cp, point.address.ciudad].filter(Boolean).join(", ")}</p>}
        <div className="mapper-links">
          <button type="button" disabled={state !== "ready" || finding} onClick={findMe}>{finding ? "Buscándote…" : "Mi ubicación actual"}</button>
          <button type="button" onClick={onManual}>Escribirla a mano</button>
        </div>
        <button type="button" className="pill" disabled={!point} onClick={() => point && onAccept(point)}>Aceptar</button>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { sizeLabel } from "@/lib/catalog";
import { drawText, FONTS, FONTS_URL, readImage, toBlob } from "@/lib/designer/artwork";
import { garmentWidth, referenceSize } from "@/lib/designer/measures";
import type { ShirtEngine } from "@/lib/designer/engine";
import { layerHeight, type Layer, type View } from "@/lib/designer/types";
import { uploadDesign } from "@/lib/designer/upload";
import { Icon } from "@/components/Icon";
import { Price } from "@/components/Price";
import { WHATSAPP } from "@/lib/site";
import type { Product } from "@/lib/types";
import { useCart } from "@/store/cart-store";

const MAX_LAYERS = 8;
const TEXT_COLORS = ["#ffffff", "#000000", "#3880ff", "#e53935", "#f9a825"];
const VIEWS: { id: View; label: string }[] = [
  { id: "frente", label: "Delante" },
  { id: "espalda", label: "Detrás" },
  { id: "lateral", label: "Lateral" },
];
const cm = (n: number) => n.toLocaleString("es-ES", { maximumFractionDigits: 0 });
const isDark = (hex: string) => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255) < 140;
};

export function Designer({ product, modelUrl }: { product: Product; modelUrl: string }) {
  const add = useCart((s) => s.add);
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const engine = useRef<ShirtEngine | null>(null);
  const colors = product.colors.length ? product.colors : ["#ffffff"];
  const acid = /acid/i.test(product.name);

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [progress, setProgress] = useState(0);
  const [color, setColor] = useState(colors[0]);
  const [layers, setLayers] = useState<Layer[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<View>("frente");
  const [size, setSize] = useState<string | null>(product.sizes.length === 1 ? product.sizes[0] : null);
  const [body, setBody] = useState(37); // ancho del cuerpo en el modelo 3D
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [textOpen, setTextOpen] = useState(false); // editor de texto sobre la prenda
  const [adding, setAdding] = useState<string | null>(null); // aviso mientras se prepara una imagen o un texto
  // Límites del ancho de un diseño, en unidades del modelo. El motor los lee al pellizcar
  const limits = useRef({ min: 1, max: 40 });

  // Al entrar desde otra página, Next deja la prenda pegada al borde de arriba y la cabecera fija tapa sus botones.
  // Se vuelve arriba del todo: cabecera y prenda enteras a la vista
  useEffect(() => {
    const t = setTimeout(() => window.scrollTo({ top: 0 }), 0);
    return () => clearTimeout(t);
  }, []);

  // Three.js solo se descarga al entrar en el diseñador
  useEffect(() => {
    let alive = true;
    let e: ShirtEngine | null = null;
    (async () => {
      try {
        const { ShirtEngine } = await import("@/lib/designer/engine");
        if (!alive || !box.current) return;
        e = new ShirtEngine(box.current, {
          onSelect: setSelected,
          onMove: (id, placement) => setLayers((ls) => ls.map((l) => (l.id === id ? { ...l, placement } : l))),
          onTransform: (id, width, rotation) => {
            const w = Math.min(limits.current.max, Math.max(limits.current.min, width));
            setLayers((ls) => ls.map((l) => (l.id === id ? { ...l, width: w, rotation } : l)));
          },
        });
        await e.load(modelUrl, (r) => alive && setProgress(r));
        if (!alive) return;
        engine.current = e;
        setBody(e.bodyWidth);
        setStatus("ready");
      } catch (err) {
        console.error(err);
        if (alive) setStatus("error");
      }
    })();
    return () => {
      alive = false;
      engine.current = null;
      e?.dispose();
    };
  }, [modelUrl]);

  useEffect(() => {
    engine.current?.sync(layers, selected, { color, acid });
  }, [layers, selected, color, acid, status]);

  // El diseño ocupa siempre la misma parte de la prenda: en una talla mayor, mide más centímetros
  const shownSize = size ?? referenceSize(product.sizes);
  const maxCm = garmentWidth(product, shownSize);
  const scale = maxCm / body; // cm reales por unidad del modelo
  useEffect(() => {
    limits.current = { min: 3 / scale, max: maxCm / scale };
  }, [scale, maxCm]);
  const lowRes = (l: Layer) => l.kind === "image" && l.pixels / ((l.width * scale) / 2.54) < 100;

  const layer = layers.find((l) => l.id === selected);
  const editingText = textOpen && layer?.kind === "text";
  const patch = (id: string, p: Partial<Layer>) => setLayers((ls) => ls.map((l) => (l.id === id ? { ...l, ...p } : l)));

  const addLayer = (data: Pick<Layer, "kind" | "name" | "source" | "file" | "pixels" | "text" | "font" | "fill">) => {
    const placement = engine.current?.placementInView();
    if (!placement) return setMsg("No se pudo colocar el diseño. Gira la prenda y prueba otra vez.");
    const ratio = data.source.width / data.source.height;
    const id = crypto.randomUUID();
    setLayers((ls) => [...ls, { ...data, id, placement, width: Math.min(body * 0.6, body * 0.65 * ratio), rotation: 0 }]);
    setSelected(id);
    // En el móvil la prenda queda arriba: se sube para ver el diseño recién puesto y editarlo ahí mismo
    if (window.matchMedia("(max-width: 799px)").matches && stage.current) {
      // Justo debajo de la cabecera fija, para que se vean los botones de arriba (Imagen, Texto)
      const header = (document.querySelector(".header") ?? document.querySelector("header"))?.getBoundingClientRect().height ?? 0;
      const top = stage.current.getBoundingClientRect().top;
      if (top < header || top > header + 8) window.scrollTo({ top: window.scrollY + top - header, behavior: "smooth" });
    }
  };

  /** Botones sobre la prenda: más grande, más pequeño, girar. */
  const resize = (l: Layer, factor: number) => patch(l.id, { width: Math.min(maxCm / scale, Math.max(3 / scale, l.width * factor)) });
  const turn = (l: Layer, deg: number) => patch(l.id, { rotation: ((l.rotation + deg + 540) % 360) - 180 });

  const addImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMsg("");
    setAdding("Cargando tu imagen…");
    try {
      addLayer({ kind: "image", name: file.name, file, text: "", font: "", fill: "", ...(await readImage(file)) });
    } catch (err) {
      setMsg((err as Error).message);
    }
    setAdding(null);
  };

  const addText = async () => {
    const [text, font, fill] = ["Tu texto", FONTS[0], isDark(color) ? "#ffffff" : "#000000"];
    setAdding("Preparando el texto…");
    // La primera vez hay que descargar las letras
    await document.fonts?.load(`48px "${font}"`).catch(() => {});
    setAdding(null);
    addLayer({ kind: "text", name: "Texto", file: null, pixels: 0, text, font, fill, source: await drawText(text, font, fill) });
    setTextOpen(true);
  };

  const editText = async (l: Layer, p: Partial<Pick<Layer, "text" | "font" | "fill">>) => {
    const next = { text: l.text, font: l.font, fill: l.fill, ...p };
    patch(l.id, p);
    const source = await drawText(next.text, next.font, next.fill);
    // Se ignora si mientras tanto el cliente ha seguido escribiendo. La altura se mantiene: cambia el ancho
    setLayers((ls) => ls.map((x) => {
      if (x.id !== l.id || x.text !== next.text || x.font !== next.font || x.fill !== next.fill) return x;
      return { ...x, source, width: Math.min(body, (layerHeight(x) * source.width) / source.height) };
    }));
  };

  const remove = (id: string) => {
    setLayers((ls) => ls.filter((l) => l.id !== id));
    setSelected(null);
  };

  const look = (v: View) => {
    setView(v);
    engine.current?.setView(v);
  };

  const submit = async () => {
    setMsg("");
    if (!layers.length) return setMsg("Añade una imagen o un texto a la prenda.");
    if (product.sizes.length && !size) return setMsg("Elige una talla para añadirla al carrito.");
    if (!engine.current) return;
    setSaving(true);
    try {
      const views = await engine.current.capture();
      // Para imprimir: el archivo original del cliente, o el texto en grande y sin fondo
      const art = await Promise.all(layers.map(async (l) => l.file ?? toBlob(await drawText(l.text, l.font, l.fill, 500))));
      const measures = layers.map((l, i) => `${i + 1}. ${l.kind === "text" ? `Texto "${l.text}" (${l.font})` : l.name}: ${cm(l.width * scale)} × ${cm(layerHeight(l) * scale)} cm aprox. en talla ${sizeLabel(shownSize)}, ${l.placement.zone}, giro ${l.rotation}°`);
      const design = await uploadDesign(views, art, [notes.trim(), ...measures].filter(Boolean).join("\n"));
      add({ productId: product.id, slug: product.slug, name: product.name, image: design.vistas[0], size, color, price: product.price, design });
    } catch (err) {
      console.error(err);
      const isFirebase = (err as { code?: string }).code; // sus mensajes vienen en inglés
      setMsg(err instanceof Error && !isFirebase && !(err instanceof TypeError) ? err.message : "No se pudo guardar el diseño. Revisa tu conexión e inténtalo de nuevo.");
    }
    setSaving(false);
  };

  return (
    <div className="designer">
      <link rel="stylesheet" href={FONTS_URL} precedence="default" />
      <div className="stage" ref={stage}>
        <div ref={box} className="stage-canvas" role="img" aria-label={`${product.name} en 3D con tu diseño`} />
        {status === "loading" && <p className="stage-msg" role="status"><Image src="/images/iconos/cargando.svg" alt="" width={150} height={150} unoptimized />Cargando la prenda… {progress > 0 && `${Math.round(progress * 100)} %`}</p>}
        {status === "error" && (
          <p className="stage-msg" role="alert">
            No se pudo cargar la prenda en 3D. <a href={WHATSAPP}>Pídela por WhatsApp</a> o recarga la página.
          </p>
        )}
        {adding && (
          <p className="stage-loading" role="status"><span className="spinner" aria-hidden="true" />{adding}</p>
        )}
        {status === "ready" && (
          <>
            <div className="stage-views" role="group" aria-label="Girar la prenda">
              {VIEWS.map((v) => <button key={v.id} type="button" className="chip" aria-pressed={view === v.id} onClick={() => look(v.id)}>{v.label}</button>)}
            </div>
            {layers.length < MAX_LAYERS && (
              <div className="stage-add" aria-busy={!!adding}>
                <label className="stage-btn">
                  <Icon name="imagen" /> Imagen
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="visually-hidden" onChange={addImage} />
                </label>
                <button type="button" className="stage-btn" onClick={addText}><Icon name="texto" /> Texto</button>
              </div>
            )}
            {editingText && layer && (
              <div className="stage-text" role="group" aria-label="Editar el texto">
                <input value={layer.text} maxLength={40} aria-label="Texto" placeholder="Escribe tu texto" onChange={(e) => editText(layer, { text: e.target.value })} />
                <div className="stage-text-row">
                  <select value={layer.font} aria-label="Letra" style={{ fontFamily: `"${layer.font}"` }} onChange={(e) => editText(layer, { font: e.target.value })}>
                    {FONTS.map((f) => <option key={f} style={{ fontFamily: `"${f}"` }}>{f}</option>)}
                  </select>
                  <div className="stage-colors" role="group" aria-label="Color del texto">
                    {TEXT_COLORS.map((c) => (
                      <button key={c} type="button" className="stage-color" style={{ background: c }} aria-label={`Color ${c}`} aria-pressed={layer.fill.toLowerCase() === c} onClick={() => editText(layer, { fill: c })} />
                    ))}
                    <label className="stage-color stage-color-more" aria-label="Otro color">
                      <input type="color" value={layer.fill} onChange={(e) => editText(layer, { fill: e.target.value })} />
                    </label>
                  </div>
                </div>
              </div>
            )}
            {layer && (
              <div className="stage-tools" role="toolbar" aria-label="Editar el diseño">
                {layer.kind === "text" && (
                  <button type="button" aria-label="Editar texto, letra y color" aria-pressed={editingText} onClick={() => setTextOpen(!editingText)}><Glyph d="M4 7V5h16v2M9 19h6M12 5v14" /></button>
                )}
                <button type="button" aria-label="Más pequeño" onClick={() => resize(layer, 1 / 1.12)}><Glyph d="M5 12h14" /></button>
                <span className="stage-size" aria-hidden="true">Tamaño</span>
                <button type="button" aria-label="Más grande" onClick={() => resize(layer, 1.12)}><Glyph d="M12 5v14M5 12h14" /></button>
                <span className="stage-sep" aria-hidden="true" />
                <button type="button" aria-label="Girar a la izquierda" onClick={() => turn(layer, -15)}><Glyph d="M4 4v6h6M4.5 15a8 8 0 1 0 1.9-8.3L4 10" /></button>
                <button type="button" aria-label="Girar a la derecha" onClick={() => turn(layer, 15)}><Glyph d="M20 4v6h-6M19.5 15a8 8 0 1 1-1.9-8.3L20 10" /></button>
                <button type="button" aria-label={`Quitar ${layer.name}`} onClick={() => remove(layer.id)}><Icon name="papelera" /></button>
                <button type="button" className="stage-done" aria-label="Listo" onClick={() => { setSelected(null); setTextOpen(false); }}><span className="done-text">Listo</span><span className="done-icon"><Glyph d="M5 13l4 4L19 7" /></span></button>
              </div>
            )}
            {layer && !editingText && <p className="stage-hint">Arrastra para moverlo · dos dedos para tamaño y giro</p>}
            <div className="stage-zoom">
              <button type="button" aria-label="Acercar" onClick={() => engine.current?.zoom(0.85)}>+</button>
              <button type="button" aria-label="Alejar" onClick={() => engine.current?.zoom(1.18)}>−</button>
            </div>
          </>
        )}
      </div>

      <div className="designer-panel">
        <h1>{product.name}</h1>
        <p className="product-price"><Price product={product} /></p>

        <div className="buy">
          <fieldset>
            <legend>Color</legend>
            <div className="swatches">
              {colors.map((c) => <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`Color ${c}`} aria-pressed={c === color} onClick={() => setColor(c)} />)}
            </div>
          </fieldset>

          {product.sizes.length > 0 && (
            <fieldset>
              <legend>{size ? `Talla ${sizeLabel(size)}` : "Elige tu talla"}</legend>
              <div className="sizes">
                {product.sizes.map((s) => <button key={s} type="button" className="size" aria-pressed={s === size} onClick={() => setSize(s)}>{sizeLabel(s)}</button>)}
              </div>
            </fieldset>
          )}

          <fieldset disabled={status !== "ready" || layers.length >= MAX_LAYERS}>
            <legend>Tu diseño</legend>
            <div className="design-add">
              <label className="button button-line">
                <Icon name="imagen" /> Subir imagen
                <input type="file" accept="image/png,image/jpeg,image/webp" className="visually-hidden" onChange={addImage} />
              </label>
              <button type="button" className="button button-line" onClick={addText}><Icon name="texto" /> Añadir texto</button>
            </div>
            <p className="muted">{layers.length ? "Toca un diseño para editarlo sobre la prenda: arrástralo para moverlo y usa los botones o dos dedos para el tamaño y el giro. Arrastra el fondo para girar la prenda." : "Aparecerá en la parte de la prenda que estés viendo."}</p>
          </fieldset>

          {layers.length > 0 && (
            <ul className="layers">
              {layers.map((l) => (
                <li key={l.id}>
                  <button type="button" className="layer" aria-pressed={l.id === selected} onClick={() => setSelected(l.id)}>{l.kind === "text" ? l.text || "Texto" : l.name}</button>
                  <button type="button" className="link-button" onClick={() => remove(l.id)} aria-label={`Quitar ${l.name}`}><Icon name="papelera" /></button>
                </li>
              ))}
            </ul>
          )}

          {layer && (
            <div className="layer-edit">
              {layer.kind === "text" && (
                <>
                  <label>Texto<input value={layer.text} maxLength={40} onChange={(e) => editText(layer, { text: e.target.value })} /></label>
                  <div className="layer-row">
                    <label>Letra
                      <select value={layer.font} style={{ fontFamily: `"${layer.font}"` }} onChange={(e) => editText(layer, { font: e.target.value })}>
                        {FONTS.map((f) => <option key={f}>{f}</option>)}
                      </select>
                    </label>
                    <label>Color<input type="color" value={layer.fill} onChange={(e) => editText(layer, { fill: e.target.value })} /></label>
                  </div>
                </>
              )}
              <label>Tamaño
                <input type="range" min={3} max={maxCm} step={0.5} value={layer.width * scale} onChange={(e) => patch(layer.id, { width: Number(e.target.value) / scale })} />
                <span className="hint">Como mucho, el ancho de la prenda.</span>
              </label>
              <label>Giro: {layer.rotation}°
                <input type="range" min={-180} max={180} value={layer.rotation} onChange={(e) => patch(layer.id, { rotation: Number(e.target.value) })} />
              </label>
              {lowRes(layer) && <p className="error">A este tamaño puede imprimirse borrosa. Hazla más pequeña o sube una imagen con más resolución.</p>}
            </div>
          )}

          <label className="notes">Indicaciones (opcional)
            <textarea value={notes} maxLength={500} rows={3} onChange={(e) => setNotes(e.target.value)} />
          </label>

          {msg && <p role="alert" className="error">{msg}</p>}
          <button type="button" className="button button-wide" disabled={status !== "ready" || saving} onClick={submit}>
            {saving ? "Guardando tu diseño…" : <><Icon name="carrito" /> Añadir al carrito</>}
          </button>
        </div>
      </div>
    </div>
  );
}

function Glyph({ d }: { d: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

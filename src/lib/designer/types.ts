/** Dónde está pegado un diseño sobre la prenda. */
export type Placement = {
  u: number;
  v: number;
  /** Cuánto cambian (u, v) por cada cm hacia la derecha y hacia arriba: [du/dx, du/dy, dv/dx, dv/dy]. */
  a: [number, number, number, number];
  /** Pieza de tela (isla UV) para no manchar las demás. */
  island: number;
  zone: "delante" | "detrás" | "lateral";
};

export type Layer = {
  id: string;
  kind: "image" | "text";
  name: string;
  /** Lo que se dibuja en la prenda. */
  source: HTMLCanvasElement;
  /** Archivo original del cliente, para imprimir (solo imágenes). */
  file: File | null;
  /** Ancho real en píxeles del original, para avisar si tiene poca resolución. */
  pixels: number;
  placement: Placement;
  width: number; // en unidades del modelo 3D; los cm reales dependen de la talla (ver measures.ts)
  rotation: number; // grados
  text: string;
  font: string;
  fill: string;
};

export type View = "frente" | "espalda" | "lateral";

/** Lo que se guarda en el carrito y llega al pedido. */
export type Design = { vistas: string[]; estampados: string[]; notas: string };

export const layerHeight = (l: Layer) => (l.width * l.source.height) / l.source.width;

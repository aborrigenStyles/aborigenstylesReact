// Calcula lo que se cobra usando SIEMPRE los precios de Firestore. El precio que mande el navegador se ignora.

/** Diseño del cliente en una prenda personalizada. */
export interface Design {
  vistas: string[];
  estampados: string[];
  notas: string;
}

export interface CartLine {
  productId: string;
  size: string | null;
  color: string | null;
  quantity: number;
  design: Design | null;
}

export interface PricedLine extends CartLine {
  name: string;
  unitCents: number;
  product: any;
}

/** Error que se puede enseñar tal cual al cliente. */
export class CheckoutError extends Error {}

const MAX_LINES = 50;
const MAX_QTY = 20;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, 500) : null);

// Solo se aceptan archivos subidos a nuestro Storage: estas direcciones se abren después desde el admin
const OWN_FILE = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/aborigen-99669\.(appspot\.com|firebasestorage\.app)\/o\/(vistas|estampados)%2F[^\s"'<>]{1,400}$/;
const files = (v: unknown): string[] =>
  (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string" && OWN_FILE.test(x)).slice(0, 20);

function parseDesign(vistas: unknown, estampados: unknown, notas: unknown): Design {
  const d = { vistas: files(vistas), estampados: files(estampados), notas: typeof notas === "string" ? notas.slice(0, 3000) : "" };
  if (!d.vistas.length) throw new CheckoutError("No encontramos tu diseño. Vuelve a crearlo, por favor.");
  return d;
}

/** Admite el formato de la web nueva ({ items: [...] }) y el de la tienda Ionic ({ items: { productos: [...] } }). */
export function parseLines(body: any): CartLine[] {
  const items = body?.items;
  let raw: any[] = [];
  if (Array.isArray(items)) {
    raw = items;
  } else if (items?.productos) {
    const productos: any[] = Array.isArray(items.productos) ? items.productos : [items.productos];
    raw = productos.flatMap((p: any) =>
      (Array.isArray(p?.cantidad) ? p.cantidad : []).map((v: any) => ({
        productId: p?.producto?.id,
        size: v?.talla,
        color: v?.color,
        quantity: v?.cantidad,
        design: p?.producto?.productoPersonalizado
          ? { vistas: p.producto.vistasUrl, estampados: p.producto.estampadosUrl, notas: p.producto.especificaciones }
          : null,
      })),
    );
  }

  if (!raw.length) throw new CheckoutError("El carrito está vacío");
  if (raw.length > MAX_LINES) throw new CheckoutError("Demasiados productos en el pedido");

  return raw.map((l: any) => {
    const quantity = Number(l?.quantity);
    if (typeof l?.productId !== "string" || !ID.test(l.productId)) throw new CheckoutError("Hay un producto no válido en el carrito");
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) throw new CheckoutError("Hay una cantidad no válida en el carrito");
    return { productId: l.productId, size: text(l.size), color: text(l.color), quantity, design: l.design ? parseDesign(l.design.vistas, l.design.estampados, l.design.notas) : null };
  });
}

function toCents(price: unknown): number {
  const n = typeof price === "string" ? Number(price.replace(",", ".")) : typeof price === "number" ? price : NaN;
  const cents = Math.round(n * 100);
  if (!Number.isFinite(cents) || cents < 50) throw new CheckoutError("Un producto no tiene un precio válido"); // Stripe exige 0,50 € como mínimo
  return cents;
}

/** products: documentos de "productos" por id. */
export function priceLines(lines: CartLine[], products: Map<string, any>): { lines: PricedLine[]; totalCents: number } {
  const priced = lines.map((line): PricedLine => {
    const product = products.get(line.productId);
    if (!product || product.oculto === true) throw new CheckoutError("Un producto de tu carrito ya no está disponible");
    const name = String(product.name ?? "Producto").trim();
    const sizes: string[] = Array.isArray(product.sizes) ? product.sizes.map((s: unknown) => String(s).toLowerCase()) : [];
    if (sizes.length && (!line.size || !sizes.includes(line.size.toLowerCase()))) {
      throw new CheckoutError(`Elige una talla disponible para ${name}`);
    }
    return { ...line, name, unitCents: toCents(product.price), product };
  });
  return { lines: priced, totalCents: priced.reduce((n, l) => n + l.unitCents * l.quantity, 0) };
}

/** Una prenda personalizada no se puede revender, así que no admite contra entrega. */
export const isCustom = (l: PricedLine) => l.design !== null || (Array.isArray(l.product.style) && l.product.style.includes("3d"));

/** Formato "productos" de los pedidos que ya usan la app y el admin: un producto con sus tallas dentro. */
export function toOrderProducts(lines: PricedLine[]) {
  const byId = new Map<string, { producto: any; cantidad: any[] }>();
  for (const l of lines) {
    // Cada diseño va aparte, aunque sea de la misma prenda. Se guarda como lo hacía la tienda Ionic
    const key = l.design ? `${l.productId}|${l.design.vistas[0]}` : l.productId;
    const custom = l.design && {
      productoPersonalizado: true,
      etiqueta: "prenda personalizada",
      color: l.color,
      vistasUrl: l.design.vistas,
      estampadosUrl: l.design.estampados,
      especificaciones: l.design.notas,
      image: l.design.vistas.map((url) => ({ url })), // así el admin enseña el diseño
    };
    const entry = byId.get(key) ?? { producto: { ...l.product, id: l.productId, ...custom }, cantidad: [] };
    entry.cantidad.push({ talla: l.size, cantidad: l.quantity, color: l.color });
    byId.set(key, entry);
  }
  return [...byId.values()];
}

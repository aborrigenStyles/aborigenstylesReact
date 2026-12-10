import type { Product, ProductImage } from "./types";

// Traduce los documentos de Firestore (formato REST) al producto que usa la tienda. Lógica pura, sin red.

type FsValue = Record<string, unknown>;
export type FsDoc = { name: string; fields?: Record<string, FsValue> };

export function decodeValue(v: FsValue): unknown {
  if ("arrayValue" in v) return ((v.arrayValue as { values?: FsValue[] }).values ?? []).map(decodeValue);
  if ("mapValue" in v) return decodeFields((v.mapValue as { fields?: Record<string, FsValue> }).fields ?? {});
  if ("integerValue" in v) return Number(v.integerValue);
  if ("nullValue" in v) return null;
  return Object.values(v)[0];
}

export const decodeFields = (fields: Record<string, FsValue>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, decodeValue(v)]));

const SIZE_ORDER = ["xxs", "xs", "s", "m", "l", "xl", "xxl", "xxxl", "unica"];
export function compareSizes(a: string, b: string): number {
  const ia = SIZE_ORDER.indexOf(a.toLowerCase());
  const ib = SIZE_ORDER.indexOf(b.toLowerCase());
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return Number(a) - Number(b);
}

export const sizeLabel = (s: string) => (s.toLowerCase() === "unica" ? "Única" : s.toUpperCase());

const PLURAL: Record<string, string> = { hombre: "hombres", mujer: "mujeres" };
const strings = (v: unknown): string[] =>
  (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.trim());
const genders = (v: unknown) => strings(v).map((g) => PLURAL[g.toLowerCase()] ?? g.toLowerCase());

// El precio puede estar guardado como número o como texto ("19,90")
const money = (v: unknown): number => {
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** El id va al final del slug ("doberman-1Cj8Op..."), así el enlace no se rompe si cambias el nombre. */
export const idFromSlug = (slug: string) => slug.slice(slug.lastIndexOf("-") + 1);

const cleanText = (s: string) =>
  s.replace(/⁠/g, "").replace(/\*/g, "").replace(/^[ \t]*•[ \t]*/gm, "• ").replace(/\n{3,}/g, "\n\n").trim();

function images(v: unknown): ProductImage[] {
  return (Array.isArray(v) ? v : [])
    .map((i) =>
      typeof i === "string"
        ? { url: i, genders: [] }
        : { url: String((i as Record<string, unknown>)?.url ?? ""), genders: genders((i as Record<string, unknown>)?.gender) },
    )
    .filter((i) => i.url.startsWith("https://"));
}

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Nombre que ve el cliente cuando no coincide con el guardado en Firestore
const CATEGORY_NAMES: Record<string, string> = { buzos: "sudaderas" };
export const categoryName = (c: string) => CATEGORY_NAMES[c] ?? c;

/** Categorías que tienen algún producto, de la que más tiene a la que menos. Una nueva aparece sola al añadir su primera prenda. */
export function categoriesOf(products: Product[]): string[] {
  const count = new Map<string, number>();
  for (const p of products) if (p.category) count.set(p.category, (count.get(p.category) ?? 0) + 1);
  return [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)! || a.localeCompare(b, "es"));
}

/** Devuelve null si el producto está oculto o le falta algo imprescindible para venderlo. */
export function toProduct(doc: FsDoc): Product | null {
  const id = doc.name.slice(doc.name.lastIndexOf("/") + 1);
  const d = decodeFields(doc.fields ?? {});
  const name = typeof d.name === "string" ? d.name.trim() : "";
  const price = money(d.price);
  const imgs = images(d.image);
  if (d.oculto === true || !name || !price || !imgs.length) return null;

  const styles = strings(d.style);
  const before = money(d.priceBefore);
  return {
    id,
    slug: `${slugify(name)}-${id}`,
    name: name.charAt(0).toUpperCase() + name.slice(1),
    description: cleanText(typeof d.description === "string" ? d.description : ""),
    category: typeof d.category === "string" ? d.category.trim().toLowerCase() : "",
    styles,
    genders: genders(d.gender),
    price,
    priceBefore: before > price ? before : null,
    images: imgs,
    sizes: strings(d.sizes).sort(compareSizes),
    colors: d.colors === true ? strings(d.availableColors) : [],
    customizable: styles.includes("3d"),
    widths: Object.fromEntries(Object.entries((d.anchos ?? {}) as Record<string, unknown>).map(([k, v]) => [k, money(v)] as const).filter(([, v]) => v > 0)),
    modelUrl: typeof d.objUrl === "string" && d.objUrl.startsWith("https://") ? d.objUrl : null,
    date: typeof d.date === "string" ? d.date : "",
  };
}

/** Primero las fotos del género que se está viendo; después el resto. */
export function imagesFor(p: Product, gender?: string): string[] {
  const own = (i: ProductImage) => (gender && i.genders.includes(gender) ? 0 : i.genders.includes("unisex") || !i.genders.length ? 1 : 2);
  return [...p.images].sort((a, b) => (gender ? own(a) - own(b) : 0)).map((i) => i.url);
}

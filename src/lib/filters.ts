import type { Product } from "./types";

export type Params = Record<string, string | string[] | undefined>;
export type Filters = { q: string; gender: string; category: string; style: string; size: string; sort: "" | "precio-asc" | "precio-desc" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Otras formas de buscar lo mismo
const SYNONYMS: Record<string, string> = { buzos: "sudaderas hoodies", chaquetas: "cazadoras abrigos" };

export function parseFilters(p: Params): Filters {
  const sort = first(p.orden);
  const gender = first(p.genero);
  const style = first(p.estilo);
  return {
    q: first(p.q).trim(),
    gender: gender === "hombres" || gender === "mujeres" ? gender : "",
    category: first(p.categoria).toLowerCase(),
    style: style === "todo" ? "" : style,
    size: first(p.talla),
    sort: sort === "precio-asc" || sort === "precio-desc" ? sort : "",
  };
}

export function filterProducts(products: Product[], f: Filters): Product[] {
  const q = norm(f.q);
  const out = products.filter(
    (p) =>
      (!q || norm(`${p.name} ${p.category} ${SYNONYMS[p.category] ?? ""} ${p.styles.join(" ")}`).includes(q)) &&
      (!f.gender || p.genders.includes(f.gender)) &&
      (!f.category || p.category === f.category) &&
      (!f.style || p.styles.includes(f.style)) &&
      (!f.size || p.sizes.includes(f.size)),
  );
  if (f.sort === "precio-asc") out.sort((a, b) => a.price - b.price);
  if (f.sort === "precio-desc") out.sort((a, b) => b.price - a.price);
  return out;
}

const KEYS = { q: "q", gender: "genero", category: "categoria", style: "estilo", size: "talla", sort: "orden" } as const;

/** URL del catálogo conservando los filtros actuales y cambiando solo los indicados. */
export function catalogHref(f: Partial<Filters>, change: Partial<Filters> = {}) {
  const sp = new URLSearchParams();
  const all = { ...f, ...change };
  for (const k of Object.keys(KEYS) as (keyof typeof KEYS)[]) if (all[k]) sp.set(KEYS[k], all[k]);
  const qs = sp.toString();
  return qs ? `/productos?${qs}` : "/productos";
}

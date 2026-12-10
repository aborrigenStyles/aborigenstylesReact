import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { capitalize, categoriesOf, categoryName, compareSizes, sizeLabel } from "@/lib/catalog";
import { catalogHref, filterProducts, parseFilters, type Filters, type Params } from "@/lib/filters";
import { getAllProducts } from "@/lib/products";

const STYLE: Record<string, string> = { "3d": "Personalizable" };

const title = (f: Filters) =>
  (f.category ? capitalize(categoryName(f.category)) : f.style === "3d" ? "Diseña tu prenda" : "Ropa") + (f.gender ? ` de ${f.gender === "mujeres" ? "mujer" : "hombre"}` : "");

type Props = { searchParams: Promise<Params> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return { title: title(parseFilters(await searchParams)) };
}

export default async function ProductosPage({ searchParams }: Props) {
  const f = parseFilters(await searchParams);
  const all = await getAllProducts();
  const result = filterProducts(all, f);
  const inGender = all.filter((p) => (!f.gender || p.genders.includes(f.gender)) && (!f.category || p.category === f.category));
  const categories = categoriesOf(all);
  const styles = [...new Set(inGender.flatMap((p) => p.styles))].sort();
  const sizes = [...new Set(inGender.flatMap((p) => p.sizes))].sort(compareSizes);

  const chip = (label: string, change: Partial<Filters>, on: boolean) => (
    <Link key={label} href={catalogHref(f, change)} className="chip" aria-current={on || undefined} scroll={false}>{label}</Link>
  );
  const active = Boolean(f.q || f.gender || f.category || f.style || f.size || f.sort);

  return (
    <div className="section">
      <h1 className="page-title">{title(f)}</h1>

      <div className="filters">
        <form action="/productos" className="search" role="search">
          {f.category && <input type="hidden" name="categoria" value={f.category} />}
          {f.gender && <input type="hidden" name="genero" value={f.gender} />}
          <input type="search" name="q" defaultValue={f.q} placeholder="Buscar" aria-label="Buscar prendas" />
          <button type="submit">Buscar</button>
        </form>
        {categories.length > 1 && (
          <div className="chips" role="group" aria-label="Prenda">
            {categories.map((c) => chip(capitalize(categoryName(c)), { category: f.category === c ? "" : c, size: "" }, f.category === c))}
          </div>
        )}
        <div className="chips" role="group" aria-label="Género">
          {chip("Mujer", { gender: f.gender === "mujeres" ? "" : "mujeres" }, f.gender === "mujeres")}
          {chip("Hombre", { gender: f.gender === "hombres" ? "" : "hombres" }, f.gender === "hombres")}
        </div>
        <div className="chips" role="group" aria-label="Estilo">
          {styles.map((s) => chip(STYLE[s] ?? capitalize(s), { style: f.style === s ? "" : s }, f.style === s))}
        </div>
        <div className="chips" role="group" aria-label="Talla">
          {sizes.map((s) => chip(sizeLabel(s), { size: f.size === s ? "" : s }, f.size === s))}
        </div>
        <div className="chips" role="group" aria-label="Ordenar">
          {chip("Más baratas", { sort: f.sort === "precio-asc" ? "" : "precio-asc" }, f.sort === "precio-asc")}
          {chip("Más caras", { sort: f.sort === "precio-desc" ? "" : "precio-desc" }, f.sort === "precio-desc")}
        </div>
      </div>

      <p className="count" role="status">
        {result.length} {result.length === 1 ? "prenda" : "prendas"}
        {f.q && <> para “{f.q}”</>}
        {active && <Link href="/productos">Quitar filtros</Link>}
      </p>

      {result.length > 0 ? (
        <div className="grid">
          {result.map((p) => <ProductCard key={p.id} product={p} gender={f.gender} />)}
        </div>
      ) : (
        <div className="empty">
          <p>No hay prendas con esos filtros.</p>
          <Link href="/productos" className="button">Ver todas</Link>
        </div>
      )}
    </div>
  );
}

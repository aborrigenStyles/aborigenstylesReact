import Image from "next/image";
import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { capitalize, categoriesOf, categoryName } from "@/lib/catalog";
import { catalogHref } from "@/lib/filters";
import { formatPrice } from "@/lib/format";
import { getAllProducts } from "@/lib/products";
import { HERO_PRODUCT_ID, SEASON } from "@/lib/site";

export const revalidate = 60;

export default async function Home() {
  const all = await getAllProducts();
  const ready = all.filter((p) => !p.customizable);
  const custom = all.filter((p) => p.customizable);
  const hero = ready.find((p) => p.id === HERO_PRODUCT_ID);

  // Primero la temporada y después el resto de categorías. Las que no tienen productos no salen
  const inCategories = (cs: string[]) => ready.filter((p) => cs.includes(p.category));
  const categories = categoriesOf(ready);
  const season = SEASON?.categories.filter((c) => categories.includes(c)) ?? [];
  const groups = [
    ...(SEASON && season.length ? [{ title: SEASON.title, categories: season, products: inCategories(season) }] : []),
    ...categories.filter((c) => !season.includes(c)).map((c) => ({ title: capitalize(categoryName(c)), categories: [c], products: inCategories([c]) })),
  ];

  return (
    <>
      {/* El cielo y el mar de la foto continúan en el panel: los colores del degradado salen de su borde izquierdo */}
      {hero && (
        <section className="hero">
          <div className="hero-panel">
            <h1 className="hero-title">
              {hero.name.split(" ").map((w, i) => <span key={i}>{w} </span>)}
            </h1>
            <div className="hero-buy">
              <Link href={`/producto/${hero.slug}`} className="button button-light">Comprar por {formatPrice(hero.price)}</Link>
            </div>
          </div>
          <Image src="/images/hero.jpg" alt={`Camiseta ${hero.name} vista por detrás, frente al mar`} width={1086} height={1060} className="hero-img" sizes="(min-width: 800px) 780px, 100vw" preload />
        </section>
      )}

      {groups.map((g) => (
        <section key={g.title} className="section">
          <div className="section-head">
            <h2>{g.title}</h2>
            <span className="section-links">
              {g.categories.map((c) => <Link key={c} href={catalogHref({ category: c })}>Ver {categoryName(c)}</Link>)}
            </span>
          </div>
          <div className="grid">
            {g.products.slice(0, 8).map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      ))}

      <section className="genders" aria-label="Comprar por género">
        <Link href="/productos?genero=mujeres" className="gender">
          <Image src="/images/mujeres.jpg" alt="" fill sizes="50vw" />
          <span>Mujer</span>
        </Link>
        <Link href="/productos?genero=hombres" className="gender">
          <Image src="/images/hombres.jpg" alt="" fill sizes="50vw" />
          <span>Hombre</span>
        </Link>
      </section>

      {custom.length > 0 && (
        <section className="section custom">
          <div className="section-head">
            <div>
              <h2>Diseña tu prenda</h2>
              <p>Elige la prenda, sube tu imagen y mírala en 3D antes de pedirla.</p>
            </div>
            <Link href="/productos?estilo=3d">Ver prendas</Link>
          </div>
          <div className="grid">
            {custom.slice(0, 4).map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}
    </>
  );
}

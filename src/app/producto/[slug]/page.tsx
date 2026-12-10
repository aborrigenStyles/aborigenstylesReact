import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCart } from "@/components/AddToCart";
import { OfferStamp, Price } from "@/components/Price";
import { ProductCard } from "@/components/ProductCard";
import { findProduct, getAllProducts } from "@/lib/products";
import { SITE_URL, WHATSAPP } from "@/lib/site";

export const revalidate = 60;
// Los productos nuevos del admin se generan la primera vez que alguien los visita
export const generateStaticParams = async () => (await getAllProducts()).map((p) => ({ slug: p.slug }));

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await findProduct((await params).slug);
  if (!p) return { title: "Producto no encontrado" };
  const description = p.description.replace(/\s+/g, " ").slice(0, 155);
  return {
    title: p.name,
    description,
    alternates: { canonical: `/producto/${p.slug}` },
    openGraph: { title: p.name, description, images: [p.images[0].url] },
  };
}

export default async function ProductoPage({ params }: Props) {
  const p = await findProduct((await params).slug);
  if (!p) notFound();

  const related = (await getAllProducts())
    .filter((x) => x.id !== p.id && !x.customizable && x.genders.some((g) => p.genders.includes(g)))
    .sort((a, b) => Number(b.category === p.category) - Number(a.category === p.category)) // primero, lo del mismo tipo
    .slice(0, 4);

  // Datos para que Google enseñe el precio en los resultados
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.description,
    image: p.images.map((i) => i.url),
    brand: { "@type": "Brand", name: "Aborigen Styles" },
    offers: { "@type": "Offer", price: p.price.toFixed(2), priceCurrency: "EUR", url: `${SITE_URL}/producto/${p.slug}` },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="product">
        <div className={`gallery${p.images.length === 1 ? " gallery-one" : ""}`}>
          {p.images.map((img, i) => (
            <div key={img.url} className="gallery-item">
              <Image src={img.url} alt={i === 0 ? p.name : `${p.name}, foto ${i + 1}`} fill sizes="(min-width: 800px) 32vw, 90vw" preload={i === 0} />
              {i === 0 && p.priceBefore && <OfferStamp />}
            </div>
          ))}
        </div>
        <div className="product-info">
          <h1>{p.name}</h1>
          <p className="product-price">
            <Price product={p} />
          </p>
          {p.customizable ? (
            <Link href={`/disena/${p.slug}`} className="button button-wide">Diseñar la mía</Link>
          ) : (
            <AddToCart product={p} />
          )}
          <p className="product-ask">
            ¿Dudas con la talla? <a href={WHATSAPP} target="_blank" rel="noreferrer">Escríbenos por WhatsApp</a>
          </p>
          {p.description && <p className="product-text">{p.description}</p>}
        </div>
      </div>
      {related.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Más prendas</h2><Link href="/productos">Ver todas</Link></div>
          <div className="grid">{related.map((x) => <ProductCard key={x.id} product={x} />)}</div>
        </section>
      )}
    </>
  );
}

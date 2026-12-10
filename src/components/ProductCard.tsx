import Image from "next/image";
import Link from "next/link";
import { imagesFor } from "@/lib/catalog";
import { OfferStamp, Price } from "./Price";
import type { Product } from "@/lib/types";

const SIZES = "(min-width: 1000px) 25vw, 50vw";

export function ProductCard({ product, gender }: { product: Product; gender?: string }) {
  const [main, hover] = imagesFor(product, gender);
  const inside = (
    <>
      <div className="card-media">
        <Image src={main} alt="" fill sizes={SIZES} className="card-img" />
        {hover && <Image src={hover} alt="" fill sizes={SIZES} className="card-img card-hover" />}
        {product.priceBefore && <OfferStamp />}
      </div>
      <h3 className="card-name">{product.name}</h3>
      <p className="card-price">
        <Price product={product} />
      </p>
    </>
  );
  return product.customizable ? (
    <Link href={`/disena/${product.slug}`} className="card">
      {inside}
      <span className="card-cta">Diseñar la tuya</span>
    </Link>
  ) : (
    <Link href={`/producto/${product.slug}`} className="card">{inside}</Link>
  );
}

import Image from "next/image";
import { formatPrice } from "@/lib/format";
import type { Product } from "@/lib/types";

/** Sello de promoción de la app, sobre la esquina de la foto. */
export const OfferStamp = () => <Image src="/images/oferta.png" alt="En oferta" width={900} height={758} sizes="120px" className="offer-stamp" />;

/** Precio. Si está de oferta, el anterior va encima, tachado y en rojo. */
export function Price({ product }: { product: Pick<Product, "price" | "priceBefore"> }) {
  return (
    <>
      {product.priceBefore && <s><span className="visually-hidden">Antes: </span>{formatPrice(product.priceBefore)}</s>}
      {formatPrice(product.price)}
    </>
  );
}

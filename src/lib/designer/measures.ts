import type { Product } from "@/lib/types";

// Ancho de la prenda en plano, en cm. Se usa en las tallas que no tengan su medida puesta en el panel.
// La M es la de las camisetas de la tienda (45 cm); el resto son orientativas, 3 cm más o menos por talla.
const DEFAULT_WIDTHS: Record<string, number> = { xxs: 36, xs: 39, s: 42, m: 45, l: 48, xl: 51, xxl: 54, xxxl: 57, unica: 50 };

/** Ancho real de la prenda en esa talla: es lo máximo que puede medir un estampado. */
export function garmentWidth(product: Pick<Product, "widths">, size: string): number {
  return product.widths[size] ?? DEFAULT_WIDTHS[size.toLowerCase()] ?? DEFAULT_WIDTHS.m;
}

/** Talla con la que se calculan los cm mientras el cliente no elige la suya. */
export const referenceSize = (sizes: string[]) => (sizes.includes("m") ? "m" : (sizes[Math.floor(sizes.length / 2)] ?? "m"));

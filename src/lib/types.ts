export type ProductImage = { url: string; genders: string[] };

export type Product = {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string; // "camisetas", "buzos", "chaquetas"...
  styles: string[];
  genders: string[]; // "hombres" | "mujeres"
  price: number; // euros
  priceBefore: number | null; // solo si es mayor que price
  images: ProductImage[];
  sizes: string[];
  colors: string[]; // hex
  customizable: boolean; // estilo "3d": se diseña, no va directa al carrito
  widths: Record<string, number>; // ancho en cm de cada talla
  modelUrl: string | null; // modelo .obj del diseñador
  date: string;
};

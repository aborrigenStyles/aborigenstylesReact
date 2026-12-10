import type { Design } from "./designer/types";

// Lógica pura del carrito (sin React ni Zustand) para poder testearla fácilmente.
export const MAX_QTY = 10;

export type CartItem = {
  key: string;
  productId: string;
  slug: string;
  name: string;
  image: string;
  size: string | null;
  color: string | null;
  price: number;
  design?: Design; // solo prendas personalizadas
  quantity: number;
};

export const itemKey = (productId: string, size: string | null, color: string | null, design?: Design) =>
  [productId, size ?? "", color ?? "", design?.vistas[0] ?? ""].join("|");

export function addItem(items: CartItem[], item: Omit<CartItem, "quantity" | "key">, qty = 1): CartItem[] {
  const key = itemKey(item.productId, item.size, item.color, item.design);
  if (!items.some((x) => x.key === key)) return [...items, { ...item, key, quantity: Math.min(qty, MAX_QTY) }];
  return items.map((x) => (x.key === key ? { ...x, ...item, quantity: Math.min(x.quantity + qty, MAX_QTY) } : x));
}

export function setQuantity(items: CartItem[], key: string, qty: number): CartItem[] {
  if (qty <= 0) return items.filter((x) => x.key !== key);
  return items.map((x) => (x.key === key ? { ...x, quantity: Math.min(qty, MAX_QTY) } : x));
}

export const countItems = (items: CartItem[]) => items.reduce((n, x) => n + x.quantity, 0);
export const subtotal = (items: CartItem[]) => items.reduce((n, x) => n + x.price * x.quantity, 0);

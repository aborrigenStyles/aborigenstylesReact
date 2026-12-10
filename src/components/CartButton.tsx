"use client";

import Image from "next/image";
import { countItems } from "@/lib/cart";
import { useCart } from "@/store/cart-store";

export function CartButton() {
  const open = useCart((s) => s.open);
  const count = useCart((s) => countItems(s.items));
  return (
    <button type="button" onClick={open} className="cart-button" aria-label={`Abrir el carrito (${count})`}>
      <Image src="/images/iconos/carrito.svg" alt="" width={44} height={44} unoptimized />
      {count > 0 && <span className="cart-count">{count}</span>}
    </button>
  );
}

"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { countItems, MAX_QTY, subtotal } from "@/lib/cart";
import { sizeLabel } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";
import { useCart } from "@/store/cart-store";

export function CartDrawer() {
  const { items, isOpen, close, setQty } = useCart();
  const ref = useRef<HTMLDialogElement>(null);

  // El carrito guardado se carga una sola vez, ya en el navegador
  useEffect(() => {
    useCart.persist.rehydrate();
  }, []);

  // <dialog> nativo: se encarga del foco, de Escape y de bloquear el fondo
  useEffect(() => {
    const d = ref.current;
    if (isOpen && !d?.open) d?.showModal();
    if (!isOpen && d?.open) d.close();
  }, [isOpen]);

  return (
    <dialog ref={ref} className="drawer" aria-label="Carrito" onClose={close} onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="drawer-in">
        <div className="drawer-head">
          <h2>Carrito ({countItems(items)})</h2>
          <button type="button" onClick={close} className="close-button" aria-label="Cerrar el carrito"><Image src="/images/iconos/cerrar.svg" alt="" width={60} height={60} unoptimized /></button>
        </div>
        {items.length === 0 ? (
          <div className="drawer-empty">
            <Image src="/images/iconos/carrito.svg" alt="" width={120} height={120} unoptimized />
            <p>Todavía no has añadido nada.</p>
            <Link href="/productos" onClick={close} className="button">Ver la ropa</Link>
          </div>
        ) : (
          <>
            <ul className="drawer-list">
              {items.map((i) => (
                <li key={i.key} className="line">
                  <div className="line-img">{i.image && <Image src={i.image} alt="" fill sizes="88px" />}</div>
                  <div className="line-body">
                    <Link href={`/${i.design ? "disena" : "producto"}/${i.slug}`} onClick={close} className="line-name">{i.name}</Link>
                    {i.size && <span className="muted">Talla {sizeLabel(i.size)}</span>}
                    {i.design && <span className="muted">Con tu diseño</span>}
                    <div className="line-row">
                      <div className="qty">
                        <button type="button" aria-label={i.quantity === 1 ? `Quitar ${i.name}` : "Quitar una unidad"} onClick={() => setQty(i.key, i.quantity - 1)}>−</button>
                        <span>{i.quantity}</span>
                        <button type="button" aria-label="Añadir una unidad" disabled={i.quantity >= MAX_QTY} onClick={() => setQty(i.key, i.quantity + 1)}>+</button>
                      </div>
                      <strong>{formatPrice(i.price * i.quantity)}</strong>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="drawer-foot">
              <p className="sum"><span>Subtotal</span><strong>{formatPrice(subtotal(items))}</strong></p>
              <Link href="/checkout" onClick={close} className="button button-wide">Finalizar compra</Link>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

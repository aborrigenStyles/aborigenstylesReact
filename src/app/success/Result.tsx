"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { API_URL, WHATSAPP } from "@/lib/site";
import { useCart } from "@/store/cart-store";

// Pregunta a Stripe (a través de la función) si el pago se completó: la URL por sí sola no demuestra nada.
export function Result({ sessionId }: { sessionId: string }) {
  const clear = useCart((s) => s.clear);
  const [state, setState] = useState<"wait" | "paid" | "unknown">("wait");

  useEffect(() => {
    let alive = true;
    (async () => {
      let paid = false;
      try {
        const res = await fetch(`${API_URL}/v2/checkout/${encodeURIComponent(sessionId)}`);
        paid = res.ok && (await res.json()).paid === true;
      } catch {
        /* sin conexión: se enseña "unknown" */
      }
      if (!alive) return;
      if (paid) {
        await useCart.persist.rehydrate(); // que no reaparezca el carrito guardado al recargar
        clear();
      }
      setState(paid ? "paid" : "unknown");
    })();
    return () => {
      alive = false;
    };
  }, [sessionId, clear]);

  if (state === "wait") return <h1 className="page-title" role="status">Comprobando el pago…</h1>;
  if (state === "paid")
    return (
      <>
        <h1 className="page-title">Pedido pagado</h1>
        <p>Gracias por tu compra. Ya estamos con tu pedido.</p>
        <Link href="/productos" className="button">Seguir comprando</Link>
      </>
    );
  return (
    <>
      <h1 className="page-title">No hemos podido confirmar el pago</h1>
      <p>Si ya te han cobrado, no pagues otra vez: <a href={WHATSAPP}>escríbenos por WhatsApp</a> y lo revisamos.</p>
      <Link href="/checkout" className="button">Volver al pedido</Link>
    </>
  );
}

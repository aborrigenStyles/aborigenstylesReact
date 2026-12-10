import type { Metadata } from "next";
import Link from "next/link";
import { Result } from "./Result";

export const metadata: Metadata = { title: "Tu compra", robots: { index: false } };

type Props = { searchParams: Promise<{ session_id?: string; contraentrega?: string }> };

export default async function SuccessPage({ searchParams }: Props) {
  const q = await searchParams;
  return (
    <div className="narrow">
      {q.contraentrega ? (
        <>
          <h1 className="page-title">Pedido recibido</h1>
          <p>Gracias por tu compra. Lo pagas cuando te lo entreguemos.</p>
          <Link href="/productos" className="button">Seguir comprando</Link>
        </>
      ) : (
        <Result sessionId={q.session_id ?? ""} />
      )}
    </div>
  );
}

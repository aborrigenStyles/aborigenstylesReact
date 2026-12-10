import Link from "next/link";

export default function NotFound() {
  return (
    <div className="narrow empty">
      <h1 className="page-title">Esta página no existe</h1>
      <Link href="/productos" className="button">Ver la ropa</Link>
    </div>
  );
}

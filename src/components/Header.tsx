import Image from "next/image";
import Link from "next/link";
import { capitalize, categoriesOf, categoryName } from "@/lib/catalog";
import { catalogHref } from "@/lib/filters";
import { getAllProducts } from "@/lib/products";
import { CartButton } from "./CartButton";
import { Icon } from "./Icon";

export async function Header() {
  // Si Firestore falla, la cabecera sale igualmente
  const products = await getAllProducts().catch(() => []);
  const categories = categoriesOf(products);
  return (
    <header className="header">
      <Link href="/" className="header-logo">
        <Image src="/images/iconos/arbol.svg" alt="" width={40} height={40} className="header-tree blue" unoptimized />
        <Image src="/images/logo-blanco.png" alt="Aborigen Styles" width={551} height={80} preload unoptimized />
      </Link>
      <nav className="header-nav" aria-label="Principal">
        <Link href="/productos?genero=hombres">Hombre</Link>
        <Link href="/productos?genero=mujeres">Mujer</Link>
        {categories.length > 1 && categories.map((c) => <Link key={c} href={catalogHref({ category: c })}>{capitalize(categoryName(c))}</Link>)}
        <Link href="/productos?estilo=3d">Personaliza</Link>
      </nav>
      <div className="header-actions">
        {/* Sin precarga: la cuenta trae Firebase entero y casi nadie la abre */}
        <Link href="/cuenta" prefetch={false} className="account-link" aria-label="Cuenta"><Icon name="persona" /><span>Cuenta</span></Link>
        <CartButton />
      </div>
    </header>
  );
}

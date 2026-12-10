"use client";

import { useState } from "react";
import { sizeLabel } from "@/lib/catalog";
import type { Product } from "@/lib/types";
import { Icon } from "./Icon";
import { useCart } from "@/store/cart-store";

export function AddToCart({ product }: { product: Product }) {
  const add = useCart((s) => s.add);
  const only = product.sizes.length === 1 ? product.sizes[0] : null;
  const [size, setSize] = useState<string | null>(only);
  const [color, setColor] = useState<string | null>(product.colors[0] ?? null);
  const [warn, setWarn] = useState(false);

  const submit = () => {
    if (product.sizes.length && !size) return setWarn(true);
    add({ productId: product.id, slug: product.slug, name: product.name, image: product.images[0].url, size, color, price: product.price });
  };

  return (
    <div className="buy">
      {product.colors.length > 0 && (
        <fieldset>
          <legend>Color</legend>
          <div className="swatches">
            {product.colors.map((c) => (
              <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`Color ${c}`} aria-pressed={c === color} onClick={() => setColor(c)} />
            ))}
          </div>
        </fieldset>
      )}
      {product.sizes.length > 0 && (
        <fieldset>
          <legend>{size ? `Talla ${sizeLabel(size)}` : "Elige tu talla"}</legend>
          <div className="sizes">
            {product.sizes.map((s) => (
              <button key={s} type="button" className="size" aria-pressed={s === size} onClick={() => { setSize(s); setWarn(false); }}>
                {sizeLabel(s)}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {warn && <p role="alert" className="error">Elige una talla para añadirla al carrito.</p>}
      <button type="button" className="button button-wide" onClick={submit}><Icon name="carrito" /> Añadir al carrito</button>
    </div>
  );
}

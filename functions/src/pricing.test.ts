import { describe, expect, it } from "vitest";
import { parseLines, priceLines, toOrderProducts } from "./pricing";

const catalog = new Map<string, any>([["abc", { name: "Techno", price: 25, sizes: ["m", "l"] }]]);

describe("precio del pedido", () => {
  it("ignora el precio que manda el navegador (tienda Ionic)", () => {
    const body = { items: { productos: [{ producto: { id: "abc", price: 0.01 }, cantidad: [{ talla: "m", cantidad: 2 }] }] } };
    expect(priceLines(parseLines(body), catalog).totalCents).toBe(5000);
  });
  it("ignora el precio que manda el navegador (web nueva)", () => {
    const body = { items: [{ productId: "abc", size: "L", quantity: 1, price: 0.01 }] };
    expect(priceLines(parseLines(body), catalog).totalCents).toBe(2500);
  });
  it("rechaza cantidades negativas, productos falsos y tallas inexistentes", () => {
    const run = (line: any) => () => priceLines(parseLines({ items: [{ productId: "abc", size: "m", quantity: 1, ...line }] }), catalog);
    expect(run({ quantity: -1 })).toThrow();
    expect(run({ quantity: 1.5 })).toThrow();
    expect(run({ productId: "nope" })).toThrow();
    expect(run({ productId: "../users/x" })).toThrow();
    expect(run({ size: "xxl" })).toThrow();
    expect(run({ size: null })).toThrow();
    expect(() => parseLines({ items: [] })).toThrow();
    expect(() => parseLines(undefined)).toThrow();
  });
  it("no vende productos ocultos", () => {
    const hidden = new Map<string, any>([["abc", { ...catalog.get("abc"), oculto: true }]]);
    expect(() => priceLines(parseLines({ items: [{ productId: "abc", size: "m", quantity: 1 }] }), hidden)).toThrow();
  });
  it("agrupa las tallas como espera el admin", () => {
    const { lines } = priceLines(parseLines({ items: [
      { productId: "abc", size: "m", quantity: 1 },
      { productId: "abc", size: "l", quantity: 3 },
    ] }), catalog);
    const out = toOrderProducts(lines);
    expect(out.length).toBe(1);
    expect(out[0].cantidad.map((c) => c.cantidad)).toEqual([1, 3]);
  });

  const url = (dir: string, n: number) => `https://firebasestorage.googleapis.com/v0/b/aborigen-99669.appspot.com/o/${dir}%2F${n}.png?alt=media&token=x`;
  it("guarda el diseño del cliente y no mezcla dos diseños distintos", () => {
    const line = (n: number) => ({ productId: "abc", size: "m", quantity: 1, design: { vistas: [url("vistas", n)], estampados: [url("estampados", n)], notas: "grande" } });
    const { lines } = priceLines(parseLines({ items: [line(1), line(2)] }), catalog);
    const out = toOrderProducts(lines);
    expect(out.length).toBe(2);
    expect(out[0].producto.estampadosUrl).toEqual([url("estampados", 1)]);
    expect(out[0].producto.price).toBe(25);
  });
  it("conserva el diseño de la tienda Ionic", () => {
    const producto = { id: "abc", productoPersonalizado: true, vistasUrl: [url("vistas", 1)], estampadosUrl: [], especificaciones: "x" };
    const [line] = parseLines({ items: { productos: [{ producto, cantidad: [{ talla: "m", cantidad: 1 }] }] } });
    expect(line.design!.vistas.length).toBe(1);
  });
  it("rechaza diseños con direcciones de otros sitios", () => {
    const bad = { productId: "abc", size: "m", quantity: 1, design: { vistas: ["https://malo.com/x.png"], estampados: [] } };
    expect(() => parseLines({ items: [bad] })).toThrow();
  });
});

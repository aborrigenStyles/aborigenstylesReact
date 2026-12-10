import { describe, expect, it } from "vitest";
import { garmentWidth } from "./designer/measures";
import { addItem, setQuantity, subtotal } from "./cart";
import { categoriesOf, idFromSlug, imagesFor, toProduct, type FsDoc } from "./catalog";
import { catalogHref, filterProducts, parseFilters } from "./filters";

const s = (v: string) => ({ stringValue: v });
const arr = (...values: Record<string, unknown>[]) => ({ arrayValue: { values } });
const img = (url: string, gender: Record<string, unknown>) => ({ mapValue: { fields: { url: s(url), gender } } });
const doc = (fields: Record<string, Record<string, unknown>> = {}): FsDoc => ({
  name: "projects/x/databases/(default)/documents/productos/7U8yxj",
  fields: {
    name: s("techno 4 life"),
    price: { integerValue: "25" },
    priceBefore: { nullValue: null },
    sizes: arr(s("xl"), s("m"), s("s")),
    gender: arr(s("mujeres"), s("hombres")),
    style: arr(s("urbano")),
    image: arr(img("https://a/h.jpg", arr(s("hombre"))), img("https://a/m.jpg", s("mujer"))),
    ...fields,
  },
});

describe("catálogo", () => {
  const p = toProduct(doc())!;
  it("traduce un producto de Firestore", () => {
    expect(p.name).toBe("Techno 4 life");
    expect(p.price).toBe(25);
    expect(p.priceBefore).toBe(null);
    expect(p.sizes).toEqual(["s", "m", "xl"]);
    expect(idFromSlug(p.slug)).toBe("7U8yxj");
    expect(idFromSlug("7U8yxj")).toBe("7U8yxj");
  });
  it("acepta precios guardados como texto", () => expect(toProduct(doc({ price: s("19,90") }))!.price).toBe(19.9));
  it("descarta productos sin precio o sin foto", () => {
    expect(toProduct(doc({ price: { integerValue: "0" } }))).toBe(null);
    expect(toProduct(doc({ image: { arrayValue: {} } }))).toBe(null);
  });
  it("pone primero las fotos del género elegido", () => expect(imagesFor(p, "mujeres")[0]).toBe("https://a/m.jpg"));
  it("marca los 3D como personalizables", () => expect(toProduct(doc({ style: arr(s("3d")) }))!.customizable).toBe(true));
  it("filtra por género, estilo, talla y texto", () => {
    const find = (q: Record<string, string>) => filterProducts([p], parseFilters(q)).length;
    expect(find({ genero: "mujeres", estilo: "urbano", talla: "m", q: "TÉCHNO" })).toBe(1);
    expect(find({ talla: "xxl" })).toBe(0);
    expect(find({ estilo: "todo" })).toBe(1);
  });
  it("una categoría nueva aparece y se filtra sola", () => {
    const hoodie = toProduct(doc({ category: s("Buzos") }))!;
    const shirts = [1, 2].map(() => toProduct(doc({ category: s("camisetas") }))!);
    expect(categoriesOf([hoodie, ...shirts])).toEqual(["camisetas", "buzos"]);
    expect(filterProducts([hoodie, ...shirts], parseFilters({ categoria: "buzos" }))).toEqual([hoodie]);
    expect(filterProducts([hoodie, ...shirts], parseFilters({ q: "sudadera" }))).toEqual([hoodie]);
  });
  it("no enseña los productos ocultos", () => expect(toProduct(doc({ oculto: { booleanValue: true } }))).toBe(null));
  it("conserva los filtros en los enlaces", () =>
    expect(catalogHref(parseFilters({ genero: "hombres", talla: "m" }), { size: "" })).toBe("/productos?genero=hombres"));
});

describe("medidas del diseñador", () => {
  it("usa la medida del panel y, si no hay, la orientativa", () => {
    const p = toProduct(doc({ anchos: { mapValue: { fields: { m: { integerValue: "58" }, l: s("60,5") } } } }))!;
    expect([garmentWidth(p, "m"), garmentWidth(p, "l"), garmentWidth(p, "xl")]).toEqual([58, 60.5, 51]);
  });
});

describe("carrito", () => {
  const base = { productId: "a", slug: "a", name: "A", image: "", color: null, price: 25 };
  it("junta la misma talla y separa las distintas", () => {
    let c = addItem([], { ...base, size: "m" });
    c = addItem(c, { ...base, size: "m" });
    c = addItem(c, { ...base, size: "l" });
    expect(c.map((x) => x.quantity)).toEqual([2, 1]);
    expect(subtotal(c)).toBe(75);
  });
  it("limita la cantidad y quita al llegar a cero", () => {
    const c = addItem([], { ...base, size: "m" }, 99);
    expect(c[0].quantity).toBe(10);
    expect(setQuantity(c, c[0].key, 0)).toEqual([]);
  });
});

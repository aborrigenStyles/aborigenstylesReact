import { CheckoutError } from "./pricing";

export interface Customer {
  nombre: string;
  email: string;
  telefono: string;
  calle: string;
  detalle: string;
  cp: string;
  ciudad: string;
  provincia: string;
  ubicacion: { lat: number; lng: number } | null;
}

const text = (v: unknown, max = 120) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Comprueba los datos de entrega. Son las mismas reglas que enseña la web (src/lib/customer.ts). */
export function parseCustomer(raw: any): Customer {
  const c: Customer = {
    nombre: text(raw?.nombre),
    email: text(raw?.email),
    telefono: text(raw?.telefono, 30),
    calle: text(raw?.calle),
    detalle: text(raw?.detalle, 200),
    cp: text(raw?.cp, 5),
    ciudad: text(raw?.ciudad),
    provincia: text(raw?.provincia),
    ubicacion: null,
  };
  const digits = c.telefono.replace(/\D/g, "");
  if (c.nombre.split(" ").length < 2) throw new CheckoutError("Escribe tu nombre y apellidos");
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(c.email)) throw new CheckoutError("El correo no es válido");
  if (digits.length < 9 || digits.length > 15) throw new CheckoutError("El teléfono no es válido");
  if (c.calle.length < 4 || !/\d|s\/n/i.test(c.calle)) throw new CheckoutError("Falta la calle o el número");
  if (!/^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(c.cp)) throw new CheckoutError("El código postal no es válido");
  if (c.ciudad.length < 2 || c.provincia.length < 2) throw new CheckoutError("Falta la ciudad o la provincia");

  const { lat, lng } = raw?.ubicacion ?? {};
  if (typeof lat === "number" && typeof lng === "number" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) c.ubicacion = { lat, lng };
  return c;
}

/** Contra entrega solo en la ciudad de Valencia (46000 a 46099). */
export const inValencia = (c: Customer) => /^460\d{2}$/.test(c.cp);

export const addressText = (c: Customer) => [c.calle, c.detalle, `${c.cp} ${c.ciudad}`, c.provincia].filter(Boolean).join(", ");

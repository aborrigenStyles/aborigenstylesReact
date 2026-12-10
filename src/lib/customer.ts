export type LatLng = { lat: number; lng: number };

export type Customer = {
  nombre: string;
  email: string;
  telefono: string;
  calle: string;
  detalle: string; // piso, puerta, indicaciones
  cp: string;
  ciudad: string;
  provincia: string;
  ubicacion: LatLng | null;
};

export const emptyCustomer: Customer = { nombre: "", email: "", telefono: "", calle: "", detalle: "", cp: "", ciudad: "", provincia: "", ubicacion: null };

/** Códigos postales de la ciudad de Valencia: 46000 a 46099. */
export const inValencia = (c: Pick<Customer, "cp">) => /^460\d{2}$/.test(c.cp.trim());

export type CustomerErrors = Partial<Record<keyof Customer, string>>;

/** Las mismas comprobaciones que hace el servidor (functions/src/customer.ts). */
export function checkCustomer(c: Customer): CustomerErrors {
  const e: CustomerErrors = {};
  const digits = c.telefono.replace(/\D/g, "");
  if (c.nombre.trim().split(/\s+/).length < 2) e.nombre = "Escribe tu nombre y apellidos.";
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(c.email.trim())) e.email = "Revisa el correo, no parece válido.";
  if (digits.length < 9 || digits.length > 15) e.telefono = "Escribe un teléfono de 9 cifras.";
  if (c.calle.trim().length < 4) e.calle = "Escribe la calle y el número.";
  else if (!/\d|s\/n/i.test(c.calle)) e.calle = "Falta el número. Si no tiene, escribe s/n.";
  if (!/^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(c.cp.trim())) e.cp = "Escribe un código postal de España.";
  if (c.ciudad.trim().length < 2) e.ciudad = "Escribe la ciudad.";
  if (c.provincia.trim().length < 2) e.provincia = "Escribe la provincia.";
  return e;
}

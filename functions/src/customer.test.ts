import { describe, expect, it } from "vitest";
import { addressText, inValencia, parseCustomer } from "./customer";

const good = { nombre: "Ana García", email: "ana@correo.es", telefono: "600 11 22 33", calle: "Calle Mayor 10", detalle: "2B", cp: "28013", ciudad: "Madrid", provincia: "Madrid", ubicacion: { lat: 40.4, lng: -3.7 } };

describe("datos de entrega", () => {
  it("acepta datos correctos", () => {
    expect(parseCustomer(good).ubicacion).toEqual({ lat: 40.4, lng: -3.7 });
    expect(addressText(parseCustomer(good))).toBe("Calle Mayor 10, 2B, 28013 Madrid, Madrid");
  });
  it("el punto del mapa es opcional y se descarta si es raro", () => {
    expect(parseCustomer({ ...good, ubicacion: undefined }).ubicacion).toBe(null);
    expect(parseCustomer({ ...good, ubicacion: { lat: "x", lng: 1 } }).ubicacion).toBe(null);
  });
  it("contra entrega: solo la ciudad de Valencia", () => {
    const at = (cp: string) => inValencia(parseCustomer({ ...good, cp }));
    expect([at("46001"), at("46026"), at("46100"), at("46900"), at("28013")]).toEqual([true, true, false, false, false]);
  });
  it("rechaza datos incompletos", () => {
    for (const bad of [{ nombre: "Ana" }, { email: "ana" }, { telefono: "123" }, { calle: "Calle Mayor" }, { cp: "99999" }, { ciudad: "" }]) {
      expect(() => parseCustomer({ ...good, ...bad })).toThrow();
    }
    expect(() => parseCustomer(undefined)).toThrow();
  });
});

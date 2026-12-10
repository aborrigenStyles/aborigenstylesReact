import { describe, expect, it } from "vitest";
import { insideLayer, placementAt, uvIslands } from "./geometry";

// Dos cuadrados de 10 cm mirando a +z; el segundo está aparte en la textura. 1 cm = 0,01 de u y 0,02 de v
const quad = (x: number, u: number) => {
  const p = [[0, 0], [10, 0], [10, 10], [0, 0], [10, 10], [0, 10]];
  return { pos: p.flatMap(([a, b]) => [x + a, b, 0]), uv: p.flatMap(([a, b]) => [u + a * 0.01, 0.1 + b * 0.02]) };
};
const a = quad(0, 0.1), b = quad(30, 0.6);
const uv = [...a.uv, ...b.uv];
const mesh = { pos: [...a.pos, ...b.pos], uv, nor: Array.from({ length: 12 }, () => [0, 0, 1]).flat(), islands: uvIslands(uv) };

describe("colocación sobre la prenda", () => {
  it("separa las piezas de tela", () => {
    expect(mesh.islands[0]).toBe(mesh.islands[1]);
    expect(mesh.islands[0] === mesh.islands[2]).toBe(false);
  });
  const p = placementAt(mesh, 0, [5, 5, 0], 0.15, 0.2)!;
  it("calcula la escala de la tela", () => {
    expect(p.a.map((n) => Math.round(n * 1000) / 1000 + 0)).toEqual([0.01, 0, 0, 0.02]);
    expect(p.zone).toBe("delante");
  });
  it("sabe si se toca el diseño, también girado", () => {
    expect(insideLayer(p, 6, 2, 0, 0.15 + 0.025, 0.2)).toBe(true); // 2,5 cm a la derecha
    expect(insideLayer(p, 6, 2, 0, 0.15, 0.2 + 0.05)).toBe(false); // 2,5 cm arriba
    expect(insideLayer(p, 6, 2, 90, 0.15, 0.2 + 0.05)).toBe(true);
  });
});

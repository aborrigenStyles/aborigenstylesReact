import type { Placement } from "./types";

type Vec = readonly [number, number, number];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Vec => {
  const n = Math.hypot(...a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};

/** Agrupa los triángulos que comparten vértices UV: cada grupo es una pieza del patrón (delantero, espalda, mangas...). */
export function uvIslands(uv: ArrayLike<number>): Int32Array {
  const faces = uv.length / 6;
  const parent = Int32Array.from({ length: faces }, (_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const seen = new Map<string, number>();
  for (let f = 0; f < faces; f++) {
    for (let k = 0; k < 3; k++) {
      const i = f * 6 + k * 2;
      const key = `${uv[i].toFixed(5)},${uv[i + 1].toFixed(5)}`;
      const other = seen.get(key);
      if (other === undefined) seen.set(key, f);
      else parent[find(f)] = find(other);
    }
  }
  return parent.map((_, i) => find(i));
}

export type MeshData = { pos: ArrayLike<number>; nor: ArrayLike<number>; uv: ArrayLike<number>; islands: Int32Array };

const RADIUS = 9; // cm alrededor del punto tocado

/**
 * Calcula cómo se deforma la tela alrededor de un punto, para que el diseño salga derecho y con su tamaño real
 * aunque el patrón esté girado, invertido o estirado en la textura.
 */
export function placementAt(m: MeshData, face: number, point: Vec, u: number, v: number): Placement | null {
  const island = m.islands[face];
  const near: number[] = [];
  let n: Vec = [0, 0, 0];
  const fi = face * 9;
  const faceN: Vec = [m.nor[fi], m.nor[fi + 1], m.nor[fi + 2]];
  for (let i = 0; i < m.pos.length / 3; i++) {
    if (m.islands[Math.floor(i / 3)] !== island) continue;
    const d = Math.hypot(m.pos[i * 3] - point[0], m.pos[i * 3 + 1] - point[1], m.pos[i * 3 + 2] - point[2]);
    const ni: Vec = [m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]];
    if (d > RADIUS || dot(ni, faceN) < 0.1) continue;
    near.push(i);
    n = [n[0] + ni[0], n[1] + ni[1], n[2] + ni[2]];
  }
  if (near.length < 6) return null;

  n = unit(n);
  const right = unit(cross([0, 1, 0], n));
  const up = cross(n, right);

  // Mínimos cuadrados: (du, dv) = A · (x, y)
  let xx = 0, xy = 0, yy = 0, xu = 0, yu = 0, xv = 0, yv = 0;
  for (const i of near) {
    const d: Vec = [m.pos[i * 3] - point[0], m.pos[i * 3 + 1] - point[1], m.pos[i * 3 + 2] - point[2]];
    const x = dot(d, right), y = dot(d, up), du = m.uv[i * 2] - u, dv = m.uv[i * 2 + 1] - v;
    xx += x * x; xy += x * y; yy += y * y;
    xu += x * du; yu += y * du; xv += x * dv; yv += y * dv;
  }
  const det = xx * yy - xy * xy;
  if (Math.abs(det) < 1e-6) return null;
  const a: Placement["a"] = [(xu * yy - yu * xy) / det, (yu * xx - xu * xy) / det, (xv * yy - yv * xy) / det, (yv * xx - xv * xy) / det];
  if (Math.abs(a[0] * a[3] - a[1] * a[2]) < 1e-9) return null;
  return { u, v, a, island, zone: n[2] > 0.45 ? "delante" : n[2] < -0.45 ? "detrás" : "lateral" };
}

/** ¿El punto (u, v) cae dentro de un diseño de w × h cm? */
export function insideLayer(p: Placement, w: number, h: number, rotation: number, u: number, v: number): boolean {
  const [a, b, c, d] = p.a;
  const det = a * d - b * c;
  const du = u - p.u, dv = v - p.v;
  const x = (d * du - b * dv) / det;
  const down = -(a * dv - c * du) / det;
  const r = (-rotation * Math.PI) / 180;
  const qx = x * Math.cos(r) - down * Math.sin(r);
  const qy = x * Math.sin(r) + down * Math.cos(r);
  return Math.abs(qx) <= w / 2 && Math.abs(qy) <= h / 2;
}

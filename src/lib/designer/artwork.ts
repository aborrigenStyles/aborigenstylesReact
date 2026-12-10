// Convierte lo que sube o escribe el cliente en algo que se puede pintar e imprimir.

export const FONTS = [
  "Anton", "Bebas Neue", "Oswald", "Alfa Slab One", "Black Ops One", "Righteous",
  "Pacifico", "Lobster", "Permanent Marker", "Dancing Script", "Poppins",
];
export const FONTS_URL = `https://fonts.googleapis.com/css2?${FONTS.map((f) => `family=${f.replace(/ /g, "+")}`).join("&")}&display=swap`;

const MAX_MB = 15;
const TYPES = ["image/png", "image/jpeg", "image/webp"];

export async function readImage(file: File): Promise<{ source: HTMLCanvasElement; pixels: number }> {
  if (!TYPES.includes(file.type)) throw new Error("Sube una imagen PNG, JPG o WebP.");
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`La imagen pesa más de ${MAX_MB} MB. Sube una más ligera.`);
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error("No se puede abrir esa imagen. Prueba con otra.");
  }
  const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const source = document.createElement("canvas");
  source.width = Math.max(1, Math.round(bmp.width * scale));
  source.height = Math.max(1, Math.round(bmp.height * scale));
  source.getContext("2d")!.drawImage(bmp, 0, 0, source.width, source.height);
  const pixels = bmp.width;
  bmp.close();
  return { source, pixels };
}

export async function drawText(text: string, font: string, fill: string, px = 220): Promise<HTMLCanvasElement> {
  const css = `${px}px "${font}", Impact, sans-serif`;
  try {
    await document.fonts.load(css, text);
  } catch {
    /* sin conexión con Google Fonts: se usa la tipografía de reserva */
  }
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  ctx.font = css;
  const m = ctx.measureText(text || " ");
  const pad = px * 0.08;
  c.width = Math.max(1, Math.min(8000, Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight + pad * 2)));
  c.height = Math.max(1, Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + pad * 2));
  ctx.font = css; // cambiar el tamaño del lienzo borra la configuración
  ctx.fillStyle = fill;
  ctx.fillText(text || " ", pad + m.actualBoundingBoxLeft, pad + m.actualBoundingBoxAscent);
  return c;
}

export const toBlob = (c: HTMLCanvasElement) =>
  new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("No se pudo crear la imagen"))), "image/png"));

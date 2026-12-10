import { API_URL } from "@/lib/site";
import type { Design } from "./types";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/webp": "webp", "image/png": "png" };
type Folder = "vistas" | "estampados";

/** Guarda las imágenes a través de la función, que no pide iniciar sesión. Devuelve null si la función aún no está publicada. */
async function viaApi(blob: Blob, folder: Folder): Promise<string | null> {
  const res = await fetch(`${API_URL}/v2/disenos/${folder}`, { method: "POST", headers: { "Content-Type": blob.type }, body: blob }).catch(() => null);
  if (!res || res.status === 404) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) throw new Error(data.error ?? "No se pudo guardar el diseño. Inténtalo de nuevo.");
  return data.url;
}

/** Alternativa mientras no se publique la función: directo a Storage, si sus reglas lo permiten. */
async function viaStorage(blob: Blob, folder: Folder): Promise<string> {
  const [{ auth, STORAGE_BUCKET }, { getDownloadURL, getStorage, ref, uploadBytes }] = await Promise.all([import("@/lib/firebase"), import("firebase/storage")]);
  const file = ref(getStorage(auth.app, `gs://${STORAGE_BUCKET}`), `${folder}/${crypto.randomUUID()}.${EXT[blob.type] ?? "png"}`);
  await uploadBytes(file, blob, { contentType: blob.type });
  return getDownloadURL(file);
}

export async function uploadDesign(views: Blob[], art: Blob[], notas: string): Promise<Design> {
  // La primera sola, para saber qué camino funciona
  const first = await viaApi(views[0], "vistas");
  const send = first ? async (b: Blob, f: Folder) => (await viaApi(b, f)) ?? viaStorage(b, f) : viaStorage;
  const [rest, estampados] = await Promise.all([
    Promise.all((first ? views.slice(1) : views).map((b) => send(b, "vistas"))),
    Promise.all(art.map((b) => send(b, "estampados"))),
  ]);
  return { vistas: first ? [first, ...rest] : rest, estampados, notas };
}

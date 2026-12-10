import { cache } from "react";
import type { Product } from "./types";
import { idFromSlug, toProduct, type FsDoc } from "./catalog";

const PROJECT = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "aborigen-99669";
const URL_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/productos`;

// Los cambios que hagas en el admin se ven en la tienda en un minuto como mucho.
// Si Firestore falla se lanza el error: Next sigue sirviendo la última versión buena de la página.
export const getAllProducts = cache(async (): Promise<Product[]> => {
  const docs: FsDoc[] = [];
  let token = "";
  do {
    const res = await fetch(`${URL_BASE}?pageSize=300${token && `&pageToken=${encodeURIComponent(token)}`}`, {
      next: { revalidate: 60, tags: ["productos"] },
    });
    if (!res.ok) throw new Error(`Firestore respondió ${res.status} al leer los productos`);
    const data = (await res.json()) as { documents?: FsDoc[]; nextPageToken?: string };
    docs.push(...(data.documents ?? []));
    token = data.nextPageToken ?? "";
  } while (token);

  return docs
    .map(toProduct)
    .filter((p): p is Product => p !== null)
    .sort((a, b) => b.date.localeCompare(a.date));
});

export async function findProduct(slug: string) {
  const id = idFromSlug(slug);
  return (await getAllProducts()).find((p) => p.id === id);
}

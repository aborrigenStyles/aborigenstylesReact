"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MAX_QTY, subtotal } from "@/lib/cart";
import { sizeLabel } from "@/lib/catalog";
import { checkCustomer, emptyCustomer, inValencia, type Customer } from "@/lib/customer";
import { formatPrice } from "@/lib/format";
import { API_URL } from "@/lib/site";
import { useCart } from "@/store/cart-store";
import { EditDialog, type Field } from "./EditDialog";
import { MapPicker } from "./MapPicker";

const DRAFT = "aborigen-datos"; // para no perder lo escrito si se vuelve de Stripe sin pagar; se borra al cerrar el navegador

// Solo se ve al programar: es el motivo más probable de que el pago no responda
const DEV_HINT = process.env.NODE_ENV === "development" ? "La función de pago (shop) no responde. ¿La has publicado en Firebase? Los pasos están en el README." : "";

const signedUser = async () => {
  const { auth } = await import("@/lib/firebase");
  await auth.authStateReady();
  return auth.currentUser;
};

/** Datos guardados del cliente. Con sesión, los de su cuenta (los mismos que usa la app). Sin sesión se compra igual. */
async function savedCustomer(): Promise<Partial<Customer>> {
  try {
    const draft = sessionStorage.getItem(DRAFT);
    if (draft) return JSON.parse(draft);
  } catch {
    /* navegación privada */
  }
  try {
    const user = await signedUser();
    if (!user) return {};
    const [{ db }, { doc, getDoc }] = await Promise.all([import("@/lib/firebase"), import("firebase/firestore")]);
    const d = (await getDoc(doc(db, "users", user.uid))).data() ?? {};
    const at = d.ubication;
    const ubicacion = typeof at?.lat === "number" && typeof at.lng === "number" ? { lat: at.lat, lng: at.lng } : null;
    return { ubicacion, nombre: String(d.name ?? ""), telefono: String(d.phone ?? ""), email: String(d.email ?? user.email ?? ""), detalle: String(d.ubicationDescription ?? "") };
  } catch {
    return {};
  }
}

async function saveToAccount(c: Customer) {
  try {
    const user = await signedUser();
    if (!user) return;
    const [{ db }, { doc, updateDoc }] = await Promise.all([import("@/lib/firebase"), import("firebase/firestore")]);
    await updateDoc(doc(db, "users", user.uid), { name: c.nombre, phone: c.telefono, ubicationDescription: c.detalle, ...(c.ubicacion && { ubication: c.ubicacion }) });
  } catch {
    /* no debe impedir la compra */
  }
}

async function authHeader(): Promise<Record<string, string>> {
  try {
    const token = await (await signedUser())?.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

const PERSON: Field[] = [
  { name: "nombre", label: "Nombre y apellidos", props: { autoComplete: "name" } },
  { name: "telefono", label: "Celular", props: { type: "tel", autoComplete: "tel" } },
  { name: "email", label: "Correo", props: { type: "email", autoComplete: "email" } },
];
const ADDRESS: Field[] = [
  { name: "calle", label: "Calle y número", props: { autoComplete: "address-line1" } },
  { name: "cp", label: "Código postal", props: { inputMode: "numeric", autoComplete: "postal-code", maxLength: 5 } },
  { name: "ciudad", label: "Ciudad", props: { autoComplete: "address-level2" } },
  { name: "provincia", label: "Provincia", props: { autoComplete: "address-level1" } },
];
const DETAIL: Field[] = [{ name: "detalle", label: "Descripción de la dirección", props: { placeholder: "Bloque, apartamento, indicaciones" } }];

/** Qué ventana de edición está abierta. "completar": el mapa no dio la dirección entera. */
type Editing = "persona" | "mapa" | "direccion" | "completar" | "detalle" | null;

function Card({ title, error, onEdit, editLabel, children }: { title: string; error?: string; onEdit?: () => void; editLabel?: string; children: React.ReactNode }) {
  const inside = (
    <>
      <span className="dcard-text">
        <span className="dcard-title">{title}</span>
        <span className="dcard-value">{children}</span>
        {error && <span className="dark-error">{error}</span>}
      </span>
      {onEdit && <Image src="/images/editar.svg" alt="" width={38} height={38} unoptimized />}
    </>
  );
  return onEdit ? <button type="button" className="dcard" onClick={onEdit} aria-label={editLabel}>{inside}</button> : <div className="dcard">{inside}</div>;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { items, setQty, clear } = useCart();
  const [customer, setCustomer] = useState<Customer>(emptyCustomer);
  const [editing, setEditing] = useState<Editing>(null);
  const [wantsCash, setWantsCash] = useState(false);
  const [tried, setTried] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    savedCustomer().then((saved) => {
      // Lo que ya haya escrito el cliente mientras tanto manda
      if (alive) setCustomer((c) => ({ ...c, ...saved, ...Object.fromEntries(Object.entries(c).filter(([, v]) => v)) }));
    });
    return () => {
      alive = false;
    };
  }, []);

  const update = (changes: Partial<Customer>, next: Editing = null) => {
    const c = { ...customer, ...changes };
    setCustomer(c);
    setEditing(next);
    setError("");
    try {
      sessionStorage.setItem(DRAFT, JSON.stringify(c));
    } catch {
      /* navegación privada */
    }
  };

  const c = customer;
  const problems = checkCustomer(c);
  const badPerson = problems.nombre ?? problems.telefono ?? problems.email;
  const badAddress = problems.calle ?? problems.cp ?? problems.ciudad ?? problems.provincia;

  // Contra entrega: solo en la ciudad de Valencia y sin prendas personalizadas. El servidor lo vuelve a comprobar
  const noCash = items.some((i) => i.design) ? "No disponible con prendas personalizadas." : inValencia(c) ? "" : "Solo para entregas en la ciudad de Valencia.";
  const cash = wantsCash && !noCash;

  const pay = async () => {
    setTried(true);
    setError("");
    // Si falta algo, se abre directamente donde se arregla
    if (badAddress) return setEditing(c.calle ? "direccion" : "mapa");
    if (badPerson) return setEditing("persona");

    setLoading(true);
    try {
      const [headers] = await Promise.all([authHeader(), saveToAccount(c)]);
      const res = await fetch(`${API_URL}/v2/${cash ? "contraentrega" : "checkout"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        // Sin precios: los pone el servidor
        body: JSON.stringify({
          items: items.map(({ productId, size, color, quantity, design }) => ({ productId, size, color, quantity, design })),
          cliente: c,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && cash && data.pedido) {
        router.push("/success?contraentrega=1");
        clear();
        return;
      }
      if (res.ok && !cash && data.url) {
        window.location.href = data.url;
        return;
      }
      setError(data.error || (res.status === 404 && DEV_HINT) || (cash ? "No se pudo hacer el pedido. Inténtalo de nuevo en unos minutos." : "No se pudo abrir el pago. Inténtalo de nuevo en unos minutos."));
    } catch {
      setError(DEV_HINT || "No se pudo conectar con el pago. Revisa tu conexión e inténtalo de nuevo.");
    }
    setLoading(false);
  };

  if (!items.length) {
    return (
      <div className="narrow empty">
        <Image src="/images/iconos/carrito.svg" alt="" width={140} height={140} unoptimized />
        <h1 className="page-title">Tu carrito está vacío</h1>
        <Link href="/productos" className="button">Ver la ropa</Link>
      </div>
    );
  }

  return (
    <div className="dark">
      <div className="dark-in">
        <section aria-labelledby="t-pedido">
          <h1 id="t-pedido" className="dark-title">Tu pedido</h1>
          <ul className="ditems">
            {items.map((i) => (
              <li key={i.key} className="ditem">
                <Link href={`/${i.design ? "disena" : "producto"}/${i.slug}`} className="ditem-img" tabIndex={-1} aria-hidden="true">
                  {i.image && <Image src={i.image} alt="" fill sizes="130px" />}
                </Link>
                <div className="ditem-body">
                  <h2>{i.name}</h2>
                  {i.design && <p className="ditem-note">Con tu diseño</p>}
                  <dl>
                    {i.size && <div><dt>Talla</dt><dd>{sizeLabel(i.size)}</dd></div>}
                    {i.color && <div><dt>Color</dt><dd><i className="dot" style={{ background: i.color }} aria-label={i.color} /></dd></div>}
                    <div><dt>Valor unidad</dt><dd>{formatPrice(i.price)}</dd></div>
                  </dl>
                  <div className="ditem-foot">
                    <div className="dqty">
                      <button type="button" aria-label={i.quantity === 1 ? `Quitar ${i.name}` : "Quitar una unidad"} onClick={() => setQty(i.key, i.quantity - 1)}>−</button>
                      <span>{i.quantity}</span>
                      <button type="button" aria-label="Añadir una unidad" disabled={i.quantity >= MAX_QTY} onClick={() => setQty(i.key, i.quantity + 1)}>+</button>
                    </div>
                    <strong>{formatPrice(i.price * i.quantity)}</strong>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="t-datos">
          <h2 id="t-datos" className="dark-title">Confirmar datos</h2>
          <div className="dcards">
            <Card title="Dirección de entrega" editLabel="Cambiar la dirección de entrega" onEdit={() => setEditing("mapa")} error={tried ? badAddress : undefined}>
              {c.calle ? <>{c.calle}<br />{[c.cp, c.ciudad].filter(Boolean).join(" ")}{c.provincia && c.provincia !== c.ciudad && `, ${c.provincia}`}</> : <span className="dcard-empty">Elige tu dirección en el mapa</span>}
            </Card>
            <Card title="Descripción de la dirección" editLabel="Cambiar la descripción de la dirección" onEdit={() => setEditing("detalle")}>
              {c.detalle || <span className="dcard-empty">(Opcional)</span>}
            </Card>
            <Card title="Entregar a" editLabel="Cambiar tus datos" onEdit={() => setEditing("persona")} error={tried ? badPerson : undefined}>
              {c.nombre || c.telefono || c.email ? <>{[c.nombre, c.telefono, c.email].filter(Boolean).map((x) => <span key={x} className="dcard-line">{x}</span>)}</> : <span className="dcard-empty">Nombre, celular y correo</span>}
            </Card>
            <fieldset className="dcard">
              <div className="dcard-text">
                <legend className="dcard-title">Método de pago</legend>
                <label className="pay-option"><input type="radio" name="pago" checked={!cash} onChange={() => setWantsCash(false)} />Tarjeta, con Stripe</label>
                <label className="pay-option"><input type="radio" name="pago" checked={cash} disabled={Boolean(noCash)} onChange={() => setWantsCash(true)} /><span>Contra entrega, pagas al recibirlo{noCash && <span className="dcard-empty dcard-line">{noCash}</span>}</span></label>
              </div>
            </fieldset>
          </div>
        </section>
      </div>

      <div className="paybar">
        {error && <p role="alert" className="dark-error">{error}</p>}
        <div className="paybar-in">
          <p>Total: <strong>{formatPrice(subtotal(items))}</strong></p>
          <button type="button" className="pill" disabled={loading} onClick={pay}>{cash ? (loading ? "Enviando…" : "Hacer el pedido") : loading ? "Abriendo el pago…" : "Pagar"}</button>
        </div>
      </div>

      {editing === "mapa" && (
        <MapPicker
          start={c.ubicacion}
          onClose={() => setEditing(null)}
          onManual={() => setEditing("direccion")}
          onAccept={({ at, address }) => {
            // Se sustituye la dirección entera: mezclarla con la anterior daría una equivocada
            const merged = { calle: "", cp: "", ciudad: "", provincia: "", ...address, ubicacion: at };
            const left = checkCustomer({ ...c, ...merged });
            update(merged, left.calle || left.cp || left.ciudad || left.provincia ? "completar" : null);
          }}
        />
      )}
      {editing === "direccion" && <EditDialog title="Dirección" fields={ADDRESS} value={c} onClose={() => setEditing(null)} onSave={(v) => update({ ...v, ubicacion: null })} />}
      {editing === "completar" && <EditDialog title="Completa la dirección" fields={ADDRESS} value={c} onClose={() => setEditing(null)} onSave={(v) => update(v)} />}
      {editing === "detalle" && <EditDialog title="Datos" fields={DETAIL} value={c} onClose={() => setEditing(null)} onSave={(v) => update(v)} />}
      {editing === "persona" && <EditDialog title="Datos" fields={PERSON} value={c} onClose={() => setEditing(null)} onSave={(v) => update(v)} />}
    </div>
  );
}

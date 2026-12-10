"use client";

import { useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { collection, doc, getDocs, limit, orderBy, query, setDoc, type Timestamp } from "firebase/firestore";
import { Icon } from "@/components/Icon";
import { auth, db } from "@/lib/firebase";
import { formatPrice } from "@/lib/format";

type Order = { id: string; estado?: string; precioTotal?: number; fecha?: Timestamp; productos?: { producto?: { name?: string } }[] };

const STATUS: Record<string, string> = { enviado: "Recibido", Visto: "En preparación", "En Camino": "En camino", entregado: "Entregado" };
const ERRORS: Record<string, string> = {
  "auth/invalid-credential": "El correo o la contraseña no son correctos.",
  "auth/email-already-in-use": "Ya hay una cuenta con ese correo. Inicia sesión.",
  "auth/weak-password": "La contraseña debe tener al menos 6 caracteres.",
  "auth/invalid-email": "Revisa el correo, no parece válido.",
  "auth/too-many-requests": "Demasiados intentos. Espera unos minutos.",
  "auth/network-request-failed": "No hay conexión. Inténtalo de nuevo.",
};

export function Account() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);

  if (user === undefined) return <p role="status">Cargando…</p>;
  return user ? <Orders user={user} /> : <SignIn />;
}

function SignIn() {
  const [isNew, setIsNew] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const get = (k: string) => String(form.get(k) ?? "").trim();
    const email = get("email");
    const password = String(form.get("password") ?? "");
    setBusy(true);
    setMsg("");
    try {
      if (isNew) {
        const { user } = await createUserWithEmailAndPassword(auth, email, password);
        // Misma ficha de cliente que crea la tienda Ionic
        await setDoc(doc(db, "users", user.uid), {
          uid: user.uid, name: get("name"), phone: get("phone"), email, foto: "", photo: "", ubication: null, ubicationDescription: "",
        });
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (err) {
      setMsg(ERRORS[(err as { code?: string }).code ?? ""] ?? "No se pudo completar. Inténtalo de nuevo.");
      setBusy(false);
    }
  };

  const reset = async (e: React.MouseEvent<HTMLButtonElement>) => {
    const email = (e.currentTarget.form?.elements.namedItem("email") as HTMLInputElement | null)?.value.trim();
    if (!email) return setMsg("Escribe tu correo y vuelve a pulsar.");
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (err) {
      const code = (err as { code?: string }).code ?? "";
      if (code !== "auth/user-not-found") return setMsg(ERRORS[code] ?? "No se pudo enviar el correo.");
    }
    setMsg("Si hay una cuenta con ese correo, te llegará un enlace para cambiar la contraseña.");
  };

  return (
    <form className="form" onSubmit={submit}>
      <h1 className="page-title">{isNew ? "Crear cuenta" : "Iniciar sesión"}</h1>
      {isNew && (
        <>
          <label>Nombre<input name="name" required autoComplete="name" /></label>
          <label>Teléfono<input name="phone" type="tel" required autoComplete="tel" /></label>
        </>
      )}
      <label>Correo<input name="email" type="email" required autoComplete="email" /></label>
      <label>Contraseña<input name="password" type="password" required minLength={6} autoComplete={isNew ? "new-password" : "current-password"} /></label>
      {msg && <p role="alert" className="error">{msg}</p>}
      <button type="submit" className="button button-wide" disabled={busy}>{isNew ? "Crear cuenta" : "Iniciar sesión"}</button>
      <div className="form-links">
        <button type="button" className="link-button" onClick={() => { setIsNew(!isNew); setMsg(""); }}>{isNew ? "Ya tengo cuenta" : "Crear una cuenta"}</button>
        {!isNew && <button type="button" className="link-button" onClick={reset}>He olvidado la contraseña</button>}
      </div>
    </form>
  );
}

function Orders({ user }: { user: User }) {
  const [orders, setOrders] = useState<Order[] | "error" | null>(null);
  useEffect(() => {
    getDocs(query(collection(db, "users", user.uid, "pedidos"), orderBy("fecha", "desc"), limit(30)))
      .then((s) => setOrders(s.docs.map((d) => ({ ...d.data(), id: d.id }))))
      .catch(() => setOrders("error"));
  }, [user.uid]);

  return (
    <>
      <h1 className="page-title"><Icon name="pedidos" /> Mis pedidos</h1>
      <p className="muted">{user.email} <button type="button" className="link-button" onClick={() => signOut(auth)}><Icon name="salir" /> Cerrar sesión</button></p>
      {orders === null && <p role="status">Cargando pedidos…</p>}
      {orders === "error" && <p role="alert" className="error">No se pudieron cargar los pedidos. Recarga la página.</p>}
      {Array.isArray(orders) && orders.length === 0 && <p>Todavía no tienes pedidos.</p>}
      {Array.isArray(orders) && (
        <ul className="summary">
          {orders.map((o) => (
            <li key={o.id}>
              <span>
                {o.productos?.map((p) => p.producto?.name).filter(Boolean).join(", ")}
                <span className="muted"> {o.fecha?.toDate?.().toLocaleDateString("es-ES")}</span>
              </span>
              <span>{STATUS[o.estado ?? ""] ?? o.estado}{o.precioTotal ? `, ${formatPrice(o.precioTotal)}` : ""}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

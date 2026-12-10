import * as admin from "firebase-admin";
import * as cors from "cors";
import * as express from "express";
import { randomUUID } from "crypto";
import { onRequest } from "firebase-functions/v2/https";
import Stripe = require("stripe");
import { addressText, Customer, inValencia, parseCustomer } from "./customer";
import { imageType, rateLimiter } from "./images";
import { CheckoutError, isCustom, parseLines, priceLines, toOrderProducts } from "./pricing";

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

const SITE = "https://aborigenstyles.com";
// Webs a las que Stripe puede devolver al cliente. Cualquier otra vuelve a SITE.
const isOurs = (o: unknown): o is string => typeof o === "string" && (o === SITE || o === "https://www.aborigenstyles.com" || /^http:\/\/localhost:\d+$/.test(o) || /^https:\/\/aborigenstylesdefinitivo--aborigen-99669\.[a-z0-9-]+\.hosted\.app$/.test(o)); // App Hosting, hasta tener el dominio propio

const getStripe = (): any => new (Stripe as any)(process.env.SHOP_STRIPE_KEY!, { apiVersion: "2023-10-16" });

// ---------- Pago ----------

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());

async function getUid(req: any): Promise<string | null> {
  const match = /^Bearer (.+)$/.exec(req.headers.authorization ?? "");
  if (!match) return null;
  try {
    return (await admin.auth().verifyIdToken(match[1])).uid;
  } catch {
    return null; // sesión caducada: se compra como invitado
  }
}

/** Comprueba el pedido: cliente, productos y precios de Firestore. */
async function readOrder(req: any) {
  const lines = parseLines(req.body);
  const customer = parseCustomer(req.body?.cliente);
  const ids = [...new Set(lines.map((l) => l.productId))];
  const docs = await db.getAll(...ids.map((id) => db.doc(`productos/${id}`)));
  const products = new Map(docs.filter((d) => d.exists).map((d) => [d.id, d.data()] as [string, any]));
  return { customer, order: priceLines(lines, products), uid: await getUid(req) };
}

// Los nombres de estos campos son los que ya usan la app y el panel
const orderCustomer = (uid: string, c: Customer) => ({
  uid,
  name: c.nombre,
  email: c.email,
  phone: c.telefono,
  ubication: c.ubicacion,
  ubicationDescription: addressText(c),
});

function fail(res: any, error: any, message: string) {
  if (error instanceof CheckoutError) return res.status(400).json({ error: error.message });
  console.error(message, error);
  return res.status(500).json({ error: message });
}

async function createCheckout(req: any, res: any) {
  try {
    const { customer, order, uid } = await readOrder(req);

    // El pedido se prepara aquí y solo se convierte en pedido real cuando Stripe confirma el cobro
    const draft = db.collection("checkouts").doc();
    await draft.set({
      uid,
      cliente: customer,
      productos: toOrderProducts(order.lines),
      precioTotal: order.totalCents / 100,
      creado: admin.firestore.FieldValue.serverTimestamp(),
    });

    const origin = isOurs(req.headers.origin) ? req.headers.origin : SITE;
    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      locale: "es",
      line_items: order.lines.map((l) => ({
        quantity: l.quantity,
        price_data: {
          currency: "eur",
          unit_amount: l.unitCents,
          product_data: { name: l.name + (l.size ? ` (${l.size.toUpperCase()})` : "") + (l.design ? ", con tu diseño" : "") },
        },
      })),
      customer_email: customer.email,
      payment_intent_data: {
        shipping: {
          name: customer.nombre,
          phone: customer.telefono,
          address: { line1: customer.calle, line2: customer.detalle || undefined, postal_code: customer.cp, city: customer.ciudad, state: customer.provincia, country: "ES" },
        },
      },
      metadata: { checkoutId: draft.id },
      success_url: `${origin}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/cancel`,
    });
    return res.status(200).json({ id: session.id, url: session.url });
  } catch (error: any) {
    return fail(res, error, "No se pudo abrir el pago. Inténtalo de nuevo en unos minutos.");
  }
}

app.post("/v2/checkout", createCheckout);

// ---------- Contra entrega ----------

const allowCash = rateLimiter(5, 60 * 60 * 1000); // sin pago por delante, se frena a quien haga pedidos falsos

app.post("/v2/contraentrega", async (req: any, res: any) => {
  try {
    const { customer, order, uid } = await readOrder(req);
    if (!inValencia(customer)) throw new CheckoutError("El pago contra entrega es solo para la ciudad de Valencia");
    if (order.lines.some(isCustom)) throw new CheckoutError("Las prendas personalizadas no se pueden pagar contra entrega");
    if (!allowCash(String(req.ip))) return res.status(429).json({ error: "Has hecho varios pedidos seguidos. Escríbenos por WhatsApp y te ayudamos." });

    const owner = uid ?? "invitado";
    const ref = db.collection(`users/${owner}/pedidos`).doc();
    const batch = db.batch();
    batch.create(ref, {
      id: ref.id,
      estado: "enviado",
      fecha: admin.firestore.Timestamp.now(),
      formaPago: "Contra entrega",
      pagado: false,
      precioTotal: order.totalCents / 100,
      productos: toOrderProducts(order.lines),
      valoracion: null,
      cliente: orderCustomer(owner, customer),
    });
    if (uid) batch.delete(db.doc(`users/${uid}/carrito/${uid}`));
    await batch.commit();
    return res.json({ pedido: ref.id });
  } catch (error: any) {
    return fail(res, error, "No se pudo hacer el pedido. Inténtalo de nuevo en unos minutos.");
  }
});

app.get("/v2/checkout/:id", async (req: any, res: any) => {
  try {
    if (!/^cs_[A-Za-z0-9_]+$/.test(req.params.id)) return res.status(400).json({ error: "Pago no válido" });
    const session = await getStripe().checkout.sessions.retrieve(req.params.id);
    const paid = session.payment_status === "paid";
    // Por si el aviso de Stripe (shopWebhook) se retrasa o aún no está configurado. No duplica el pedido
    if (paid) await saveOrder(session);
    return res.json({ paid });
  } catch (error) {
    console.error("Error al consultar el pago:", error);
    return res.status(404).json({ error: "Pago no encontrado" });
  }
});

// ---------- Diseños de clientes (sin iniciar sesión) ----------

const BUCKET = "aborigen-99669.appspot.com";
const MAX_IMAGE = 16 * 1024 * 1024;
const allowUpload = rateLimiter(80, 60 * 60 * 1000);

app.post("/v2/disenos/:carpeta", async (req: any, res: any) => {
  try {
    const { carpeta } = req.params;
    if (carpeta !== "vistas" && carpeta !== "estampados") return res.status(400).json({ error: "Carpeta no válida" });
    if (!allowUpload(String(req.ip))) return res.status(429).json({ error: "Has subido muchas imágenes seguidas. Inténtalo dentro de un rato." });
    const data: Buffer | undefined = req.rawBody;
    if (!data?.length) return res.status(400).json({ error: "No ha llegado ninguna imagen" });
    if (data.length > MAX_IMAGE) return res.status(413).json({ error: "La imagen pesa demasiado" });
    const type = imageType(data);
    if (!type) return res.status(400).json({ error: "Sube una imagen PNG, JPG o WebP" });

    const path = `${carpeta}/${randomUUID()}.${type.ext}`;
    const token = randomUUID();
    await admin.storage().bucket(BUCKET).file(path).save(data, {
      resumable: false,
      metadata: { contentType: type.mime, metadata: { firebaseStorageDownloadTokens: token } },
    });
    return res.json({ url: `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/${encodeURIComponent(path)}?alt=media&token=${token}` });
  } catch (error) {
    console.error("Error al guardar un diseño:", error);
    return res.status(500).json({ error: "No se pudo guardar el diseño. Inténtalo de nuevo." });
  }
});

export const shop = onRequest({ invoker: "public", cors: true, maxInstances: 10, memory: "512MiB", secrets: ["SHOP_STRIPE_KEY"] }, app as any);

// ---------- Confirmación de Stripe ----------

async function saveOrder(session: any) {
  const draftId = session.metadata?.checkoutId;
  if (!draftId) {
    console.warn("Pago sin checkoutId, no viene de la tienda:", session.id);
    return;
  }
  const draft = (await db.doc(`checkouts/${draftId}`).get()).data();
  if (!draft) throw new Error(`No existe checkouts/${draftId} para el pago ${session.id}`);

  const uid: string = draft.uid ?? "invitado";

  const batch = db.batch();
  // El id del pedido es el del pago y se usa create(): si Stripe repite el aviso, no se duplica el pedido
  batch.create(db.doc(`users/${uid}/pedidos/${session.id}`), {
    id: session.id,
    estado: "enviado",
    fecha: admin.firestore.Timestamp.now(),
    formaPago: "Tarjeta (Stripe)",
    pagado: true,
    precioTotal: (session.amount_total ?? 0) / 100,
    productos: draft.productos,
    valoracion: null,
    prueba: session.livemode === false, // pagado con la llave de pruebas
    cliente: orderCustomer(uid, draft.cliente),
  });
  if (draft.uid) batch.delete(db.doc(`users/${uid}/carrito/${uid}`));
  try {
    await batch.commit();
  } catch (error: any) {
    if (error.code !== 6) throw error; // 6 = ALREADY_EXISTS
  }
}

export const shopWebhook = onRequest({ invoker: "public", secrets: ["SHOP_STRIPE_KEY", "SHOP_STRIPE_WEBHOOK"] }, async (req: any, res: any) => {
  let event: any;
  try {
    event = getStripe().webhooks.constructEvent(req.rawBody, req.headers["stripe-signature"], process.env.SHOP_STRIPE_WEBHOOK!);
  } catch (error: any) {
    console.error("Firma de Stripe no válida:", error.message);
    res.status(400).send("Firma no válida");
    return;
  }
  try {
    const paidEvent = event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded";
    if (paidEvent && event.data.object.payment_status === "paid") await saveOrder(event.data.object);
    res.json({ received: true });
  } catch (error) {
    console.error("No se pudo guardar el pedido:", error);
    res.status(500).send("Error"); // Stripe lo vuelve a intentar
  }
});

// Los avisos push de pedidos nuevos los siguen enviando las funciones de la app (newPedido y eventPedido)

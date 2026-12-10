# Aborigen Styles (Next.js)

## Probar en tu ordenador

```bash
npm install
npm run dev
```

Abre http://localhost:3000. Los productos se leen de tu Firestore real (proyecto `aborigen-99669`).
El botón de pagar no funciona hasta publicar las funciones (siguiente apartado).

Tests: `npm test`

## Activar los pagos

La tienda usa dos funciones propias, `shop` y `shopWebhook`. Publicarlas **no cambia las de la app de Ionic**.

### Primero, en pruebas (no se cobra nada)

1. En Stripe, activa el modo de prueba y copia tu clave secreta (`sk_test_...`).
2. Desde la carpeta del proyecto:

```bash
cd functions && npm install && cd ..
firebase functions:secrets:set SHOP_STRIPE_KEY
firebase deploy --only functions:tienda:shop
```

El segundo comando pide la clave: pégala ahí. No la pongas en ningún archivo.

3. Paga en http://localhost:3000 con la tarjeta 4242 4242 4242 4242, cualquier fecha futura y cualquier CVC.

### Después, de verdad

1. En Stripe (modo real), crea un webhook con `checkout.session.completed` y `checkout.session.async_payment_succeeded` hacia
   `https://us-central1-aborigen-99669.cloudfunctions.net/shopWebhook`. Es lo que guarda el pedido si el cliente cierra la página tras pagar.
2. Guarda las claves reales y publica todo:

```bash
firebase functions:secrets:set SHOP_STRIPE_KEY
firebase functions:secrets:set SHOP_STRIPE_WEBHOOK
firebase deploy --only functions:tienda
```

Los pedidos quedan en `users/{uid}/pedidos`, como hasta ahora. Los de clientes sin sesión, en `users/invitado/pedidos`.

## Diseñador 3D

Está en `/disena/...` y sale en los productos con estilo `3d` que tengan modelo `.obj`. El cliente sube imágenes o textos y los
arrastra sobre la prenda. Al añadir al carrito se suben a Storage las fotos del resultado (`vistas/`) y los archivos para
imprimir (`estampados/`). En el pedido quedan en `vistasUrl`, `estampadosUrl` y `especificaciones` (con las medidas).

No hace falta cuenta: las imágenes se suben a través de la función `shop`. Hasta que la publiques se intenta directo a Storage,
y eso solo funciona si tus reglas lo permiten.

## Pendiente

- Panel de administración: está en otro proyecto, `aborigen-admin`.
- App Android/iOS con Capacitor.

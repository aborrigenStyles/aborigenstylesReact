import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // App Hosting apaga la reducción de fotos si esto no se indica de forma explícita
    unoptimized: false,
    remotePatterns: [{ protocol: "https", hostname: "firebasestorage.googleapis.com" }],
  },
  // Las direcciones de la tienda antigua (Ionic) siguen funcionando: enlaces compartidos y Google
  async redirects() {
    const to = (source: string, destination: string) => ({ source, destination, permanent: false });
    return [
      to("/selectGenero", "/"),
      to("/home", "/"),
      to("/estilo/:genero", "/productos?genero=:genero"),
      to("/catalog3d/estilo/:genero", "/productos?genero=:genero&estilo=3d"),
      to("/search/:genero/:estilo", "/productos?genero=:genero&estilo=:estilo"),
      to("/detailproduct/:genero/:id", "/producto/:id"),
      to("/desingProduct3d/:id", "/disena/:id"),
      to("/camiseta", "/productos?estilo=3d"),
      to("/desingGarment/:genero", "/productos?genero=:genero&estilo=3d"),
      to("/selectColor/stock/:genero", "/productos?genero=:genero&estilo=3d"),
      to("/carrito", "/checkout"),
      to("/cancel", "/checkout"),
      to("/singin", "/cuenta"),
      to("/singup", "/cuenta"),
      to("/perfil", "/cuenta"),
      to("/pedidos", "/cuenta"),
      to("/tyc", "/privacidad"),
    ];
  },
};

export default nextConfig;

import type { Metadata, Viewport } from "next";
import { Archivo, Graduate } from "next/font/google";
import Image from "next/image";
import localFont from "next/font/local";
import "./globals.css";
import { CartDrawer } from "@/components/CartDrawer";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { SITE_URL, WHATSAPP } from "@/lib/site";

const body = Archivo({ subsets: ["latin"], variable: "--font-archivo", display: "swap" });
const college = localFont({ src: "./fonts/collegec.ttf", variable: "--font-college", display: "swap", adjustFontFallback: false });

// La tipografía de la marca no tiene tildes ni ñ: esas letras salen de Graduate, del mismo estilo
const accents = Graduate({ subsets: ["latin"], weight: "400", variable: "--font-accents", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Aborigen Styles | Ropa urbana y oversize", template: "%s | Aborigen Styles" },
  description: "Ropa urbana, oversize y personalizada: camisetas, sudaderas y chaquetas de Aborigen Styles.",
  openGraph: { siteName: "Aborigen Styles", locale: "es_ES", type: "website", images: ["/images/hero.jpg"] },
};

export const viewport: Viewport = { themeColor: "#000000" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${body.variable} ${college.variable} ${accents.variable}`}>
      <body>
        <a href="#contenido" className="skip">Ir al contenido</a>
        <Header />
        <main id="contenido">{children}</main>
        <Footer />
        <CartDrawer />
        <a href={WHATSAPP} target="_blank" rel="noreferrer" className="wsp" aria-label="Escríbenos por WhatsApp">
          <Image src="/images/iconos/whatsapp.png" alt="" width={56} height={56} />
        </a>
      </body>
    </html>
  );
}

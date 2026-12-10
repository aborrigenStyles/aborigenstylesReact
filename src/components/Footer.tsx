import Image from "next/image";
import Link from "next/link";
import { EMAIL, FACEBOOK, INSTAGRAM, TIKTOK, WHATSAPP } from "@/lib/site";

const NETWORKS = [
  { name: "Instagram", href: INSTAGRAM, icon: "instagram" },
  { name: "TikTok", href: TIKTOK, icon: "tik-tok" },
  { name: "Facebook", href: FACEBOOK, icon: "facebook" },
];
const SERVICES = [
  { title: "Contra entrega", icon: "contraentrega", text: "Pago contra entrega en la ciudad de Valencia, en prendas no personalizadas." },
  { title: "Domicilio gratis", icon: "domicio", text: "Domicilio gratis por compras superiores a 80 €." },
  { title: "Productos garantizados", icon: "alta-calidad", text: "Garantía en el 100 % de los productos." },
  { title: "Servicio al cliente", icon: "servicio-al-cliente", text: "Servicio al cliente personalizado." },
];
const icon = (name: string) => `/images/iconos/${name}.png`;

export function Footer() {
  return (
    <footer className="footer">
      <ul className="services">
        {SERVICES.map((s) => (
          <li key={s.title}>
            <Image src={icon(s.icon)} alt="" width={60} height={60} className="blue" />
            <h2>{s.title}</h2>
            <p>{s.text}</p>
          </li>
        ))}
      </ul>
      <div className="footer-in">
        <Image src="/images/logo-blanco.png" alt="Aborigen Styles" width={551} height={80} className="footer-logo" unoptimized />
        <ul>
          <li><Link href="/productos">Toda la ropa</Link></li>
          <li><Link href="/cuenta" prefetch={false}>Mis pedidos</Link></li>
          <li><Link href="/privacidad">Política de privacidad</Link></li>
        </ul>
        <div>
          <h2>Síguenos</h2>
          <ul className="networks">
            {NETWORKS.map((n) => (
              <li key={n.name}><a href={n.href} target="_blank" rel="noreferrer"><Image src={icon(n.icon)} alt="" width={35} height={35} className="blue" />{n.name}</a></li>
            ))}
          </ul>
        </div>
        <div>
          <h2>Contáctanos</h2>
          <ul>
            <li><a href={WHATSAPP} target="_blank" rel="noreferrer">WhatsApp +34 641 61 22 26</a></li>
            <li><a href={`mailto:${EMAIL}`}>{EMAIL}</a></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

export const SITE_URL = "https://aborigenstyles.com";
export const API_URL = process.env.NEXT_PUBLIC_API_URL || "https://us-central1-aborigen-99669.cloudfunctions.net/shop";

// Producto de la portada, el de public/images/hero.jpg. Si lo ocultas o lo borras, la portada grande deja de salir.
export const HERO_PRODUCT_ID = "7U8yxjywYXJGLou26P1C";

// Temporada: estas categorías salen las primeras en la portada, si tienen productos. Al terminar, pon null.
export const SEASON: { title: string; categories: string[] } | null = { title: "Temporada de invierno", categories: ["buzos", "chaquetas"] };

export const WHATSAPP = "https://wa.me/34641612226";
export const EMAIL = "aborigendress@gmail.com";
export const INSTAGRAM = "https://www.instagram.com/aborigen.styles/";
export const TIKTOK = "https://www.tiktok.com/@aborigen.styles";
export const FACEBOOK = "https://www.facebook.com/profile.php?id=100085221776750";

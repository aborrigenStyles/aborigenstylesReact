const eur = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
export const formatPrice = (n: number) => eur.format(n);

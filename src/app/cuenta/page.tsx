import type { Metadata } from "next";
import { Account } from "./Account";

export const metadata: Metadata = { title: "Tu cuenta", robots: { index: false } };

export default function CuentaPage() {
  return <div className="narrow"><Account /></div>;
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findProduct, getAllProducts } from "@/lib/products";
import { Designer } from "./Designer";

export const revalidate = 60;
export const generateStaticParams = async () => (await getAllProducts()).filter((p) => p.modelUrl).map((p) => ({ slug: p.slug }));

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await findProduct((await params).slug);
  return p ? { title: `Diseña tu ${p.name}`, alternates: { canonical: `/disena/${p.slug}` }, openGraph: { images: [p.images[0].url] } } : {};
}

export default async function DisenaPage({ params }: Props) {
  const p = await findProduct((await params).slug);
  if (!p?.modelUrl) notFound();
  return <Designer product={p} modelUrl={p.modelUrl} />;
}

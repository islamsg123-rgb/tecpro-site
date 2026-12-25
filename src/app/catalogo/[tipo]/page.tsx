import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaginaCatalogo } from "@/components/PaginaCatalogo";
import { SITE_OFICIAL } from "@/lib/site";

/**
 * Versão guardada pronta do catálogo. As pessoas veem o endereço /cursos (ou /cursos?tipo=gratuitos):
 * o next.config.ts é que aponta para cá. Refeita a cada 10 minutos e na hora quando o painel muda preço ou vitrine.
 */
export const metadata: Metadata = { title: "Cursos", alternates: { canonical: `${SITE_OFICIAL}/cursos` } };
export const dynamic = "force-static";
export const revalidate = 600;

export async function generateStaticParams() {
  return []; // montada na 1ª visita, para a publicação não depender da Escola Avançada
}

export default async function CatalogoGuardado({ params }: { params: Promise<{ tipo: string }> }) {
  const { tipo } = await params;
  if (!["todos", "gratuitos", "pagos"].includes(tipo)) notFound();
  return <PaginaCatalogo tipo={tipo} exigirCursos />;
}

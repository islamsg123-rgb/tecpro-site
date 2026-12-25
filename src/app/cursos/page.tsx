import type { Metadata } from "next";
import { PaginaCatalogo } from "@/components/PaginaCatalogo";
import { SITE_OFICIAL } from "@/lib/site";

export const metadata: Metadata = { title: "Cursos", alternates: { canonical: `${SITE_OFICIAL}/cursos` } };

type Props = { searchParams: Promise<{ busca?: string; categoria?: string; tipo?: string }> };

/**
 * Catálogo com busca ou área no endereço (?busca=, ?categoria=): montado na hora.
 * Sem elas, o next.config.ts entrega a versão guardada pronta de src/app/catalogo/[tipo].
 */
export default async function PaginaCursos({ searchParams }: Props) {
  const sp = await searchParams;
  return <PaginaCatalogo tipo={sp.tipo} busca={sp.busca} categoria={sp.categoria} />;
}

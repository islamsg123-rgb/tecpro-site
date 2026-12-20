import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { listarPreLista } from "@/lib/carteirinha";
import { certificadosEmitidos } from "@/lib/dados/online";
import { obterConfigLoja } from "@/lib/dados";
import { AvisoSql, dataCurta, Numero, Titulo, Vazio } from "@/components/admin/Blocos";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";

export const metadata: Metadata = { title: "Carteirinha (pré-lista)" };
export const dynamic = "force-dynamic";

/** Quem já tem certificado hoje (consulta em blocos para não estourar o tamanho do endereço). */
async function comCertificado(emails: string[]): Promise<Set<string>> {
  const tem = new Set<string>();
  for (let i = 0; i < emails.length; i += 150) {
    const s = await certificadosEmitidos(emails.slice(i, i + 150)).catch(() => new Set<string>());
    for (const chave of s) tem.add(chave.split("|")[0]);
  }
  return tem;
}

export default async function PreListaCarteirinha() {
  await exigirAdmin("alunos");
  const [{ lista, tabelaFaltando }, loja] = await Promise.all([listarPreLista(), obterConfigLoja()]);
  const certificado = await comCertificado(lista.map((p) => p.email));
  const temCert = (p: (typeof lista)[number]) => p.tinhaCertificado || certificado.has(p.email);
  const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const deHoje = lista.filter((p) => dataCurta(p.criadoEm) === hoje).length;
  const prontos = lista.filter((p) => temCert(p) && p.estavaEstudando).length;

  return (
    <>
      <Titulo>Carteirinha (pré-lista)</Titulo>
      {loja.carteirinhaLigada === false && (
        <p className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          A carteirinha está <strong>desligada</strong> no site. Ligue em <Link href="/admin/configuracoes#site" className="font-semibold text-marca-700 underline">Configurações da loja</Link>.
        </p>
      )}
      {tabelaFaltando && <AvisoSql arquivo="0022_carteirinha_interesse.sql" />}
      <div className="grid gap-4 sm:grid-cols-3">
        <Numero rotulo="Na pré-lista" valor={String(lista.length)} dica="Alunos que tocaram em “Quero a minha carteirinha” em Meus cursos." />
        <Numero rotulo="Entraram hoje" valor={String(deHoje)} cor="laranja" />
        <Numero rotulo="Já cumprem os 2 requisitos" valor={String(prontos)} cor="verde" dica="Têm certificado emitido e estavam estudando um curso quando entraram na lista." />
      </div>

      <div className="mt-6">
        {!lista.length ? (
          <Vazio>Ninguém na pré-lista ainda.</Vazio>
        ) : (
          <Recolhivel total={lista.length}><ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white"><Itens>
            {lista.map((p) => (
              <li key={p.email} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <Link href={`/admin/alunos/ficha?email=${encodeURIComponent(p.email)}`} className="font-semibold text-marca-900 hover:underline">{p.nome ?? p.email}</Link>
                  <p className="truncate text-xs text-slate-500">{p.nome ? `${p.email} · ` : ""}{dataCurta(p.criadoEm)}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs font-semibold">
                  <span className={`rounded-full px-3 py-1 ${temCert(p) ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-500"}`}>{temCert(p) ? "✓ Certificado" : "Sem certificado"}</span>
                  <span className={`rounded-full px-3 py-1 ${p.estavaEstudando ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-500"}`}>{p.estavaEstudando ? "✓ Estudando" : "Sem curso em andamento"}</span>
                </div>
              </li>
            ))}
          </Itens></ul></Recolhivel>
        )}
      </div>
    </>
  );
}

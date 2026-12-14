import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { formatarPreco } from "@/lib/formatar";
import { getCursos } from "@/lib/cursos";
import { cobrancasParaRelatorio, listarFormados, type Formado } from "@/lib/painel-resumo";
import { Caixa, Numero, Titulo, Vazio } from "@/components/admin/Blocos";
import { EscolhaPeriodo } from "@/components/admin/EscolhaPeriodo";
import { Dica } from "@/components/admin/Dica";
import { Medidor } from "@/components/admin/Medidor";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import type { Cobranca } from "@/lib/pagamentos/tipos";
import { diaBR, lerPeriodo, OPCOES_FINANCEIRO } from "@/lib/periodo-painel";

export const metadata: Metadata = { title: "O que mais vende" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ periodo?: string; de?: string; ate?: string }> };

type Tipo = "avulso" | "mais1" | "essencial" | "profissional" | "pacote" | "curso";
const TIPOS: Record<Tipo, { nome: string; dica: string }> = {
  avulso: { nome: "Certificado avulso", dica: "Certificado de 1 curso, comprado sozinho." },
  mais1: { nome: "Certificado +1 extra", dica: "Certificado avulso com o +1 marcado no pagamento: o do curso concluído e 1 crédito para o próximo." },
  essencial: { nome: "Pacote Essencial (3)", dica: "Pacote com 3 certificados: o do curso concluído e 2 créditos para os próximos." },
  profissional: { nome: "Pacote Profissional (5)", dica: "Pacote com 5 certificados: o do curso concluído e 4 créditos para os próximos." },
  pacote: { nome: "Outros pacotes", dica: "Pacotes com outra quantidade de certificados." },
  curso: { nome: "Cursos pagos", dica: "Matrículas em cursos pagos (o certificado já vem incluído)." },
};

function tipoDaVenda(c: Cobranca): Tipo | null {
  if (c.produto?.tipo === "curso") return "curso";
  if (c.produto?.tipo !== "certificado") return null;
  const q = c.produto.quantidade ?? 1;
  return q === 1 ? "avulso" : q === 2 ? "mais1" : q === 3 ? "essencial" : q === 5 ? "profissional" : "pacote";
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

/**
 * Financeiro > O que mais vende: o que foi vendido no período (certificado avulso, pacotes, cursos pagos),
 * os cursos que mais trazem dinheiro e, de quem concluiu cada curso grátis, quantos compraram o certificado.
 */
export default async function OQueMaisVende({ searchParams }: Props) {
  await exigirAdmin("financeiro");
  const hoje = diaBR();
  const q = await searchParams;
  const p = lerPeriodo(q.periodo ? q : { periodo: "mes" }, hoje);

  const [cobrancas, cursos, formados] = await Promise.all([
    cobrancasParaRelatorio().catch(() => [] as Cobranca[]),
    getCursos().catch(() => []),
    listarFormados().catch(() => [] as Formado[]),
  ]);
  const nomeCurso = (id: string) => cursos.find((c) => c.id === id)?.nome ?? `Curso ${id}`;
  const diaPago = (c: Cobranca) => (c.pagoEm ?? "").slice(0, 10);
  const vendas = cobrancas.filter((c) => c.situacao === "pago" && diaPago(c) >= p.de && diaPago(c) <= p.ate);
  const total = vendas.reduce((s, c) => s + c.valorCentavos, 0);

  // Por tipo de produto.
  const porTipo = new Map<Tipo, { qtd: number; centavos: number }>();
  for (const c of vendas) {
    const t = tipoDaVenda(c);
    if (!t) continue;
    const x = porTipo.get(t) ?? { qtd: 0, centavos: 0 };
    x.qtd += 1;
    x.centavos += c.valorCentavos;
    porTipo.set(t, x);
  }
  const tipos = (Object.keys(TIPOS) as Tipo[]).filter((t) => t !== "pacote" || porTipo.has(t));

  // Por curso (o curso da matrícula, ou o curso concluído no caso do certificado).
  const porCurso = new Map<string, { certificados: number; cursos: number; centavos: number }>();
  for (const c of vendas) {
    const id = c.produto?.cursoId;
    if (!id) continue;
    const x = porCurso.get(id) ?? { certificados: 0, cursos: 0, centavos: 0 };
    if (c.produto?.tipo === "curso") x.cursos += 1;
    else x.certificados += 1;
    x.centavos += c.valorCentavos;
    porCurso.set(id, x);
  }
  const rankingCursos = [...porCurso].sort((a, b) => b[1].centavos - a[1].centavos);
  const maxCurso = Math.max(1, ...rankingCursos.map(([, x]) => x.centavos));

  // Conversão (desde o começo): de quem concluiu um curso grátis, quantos compraram o certificado.
  const conv = new Map<string, { concluiram: number; compraram: number }>();
  for (const f of formados) {
    if (f.precoCertificadoCentavos === null) continue; // curso com certificado grátis (pago) não entra
    const x = conv.get(f.cursoId) ?? { concluiram: 0, compraram: 0 };
    x.concluiram += 1;
    if (!f.faltaPagarCertificado) x.compraram += 1;
    conv.set(f.cursoId, x);
  }
  const totalConcluiram = [...conv.values()].reduce((s, x) => s + x.concluiram, 0);
  const totalCompraram = [...conv.values()].reduce((s, x) => s + x.compraram, 0);
  const conversao = [...conv].sort((a, b) => b[1].concluiram - a[1].concluiram || b[1].compraram - a[1].compraram);

  return (
    <>
      <Titulo descricao="O que foi vendido no período, os cursos que mais trazem dinheiro e quantos alunos compram o certificado depois de concluir cada curso grátis.">
        O que mais vende · {p.titulo}
      </Titulo>

      <EscolhaPeriodo caminho="/admin/financeiro/produtos" p={p} opcoes={OPCOES_FINANCEIRO} hoje={hoje} padrao="mes" />

      <div className={`grid gap-4 sm:grid-cols-2 ${tipos.length > 4 ? "xl:grid-cols-5" : "xl:grid-cols-4"}`}>
        {tipos.map((t) => {
          const x = porTipo.get(t) ?? { qtd: 0, centavos: 0 };
          return (
            <Numero
              key={t}
              rotulo={TIPOS[t].nome}
              valor={String(x.qtd)}
              detalhe={`${formatarPreco(x.centavos)} · ${pct(x.centavos, total)} do total`}
              cor={t === "curso" ? "marca" : t === "avulso" ? "verde" : "laranja"}
              dica={`${TIPOS[t].dica} O número grande é a quantidade de vendas ${p.nome}.`}
            />
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Caixa titulo="Cursos que mais trazem dinheiro" acao={<span className="text-xs text-slate-500">{p.titulo}</span>}>
          {!rankingCursos.length ? (
            <Vazio>Nenhuma venda {p.nome}.</Vazio>
          ) : (
            <Recolhivel total={rankingCursos.length}>
              <ul className="space-y-3 text-sm"><Itens>
                {rankingCursos.map(([id, x]) => (
                  <li key={id}>
                    <div className="flex items-baseline justify-between gap-3">
                      <Link href={`/admin/cursos/alunos/${id}`} className="min-w-0 truncate font-semibold text-marca-900 hover:underline">{nomeCurso(id)}</Link>
                      <span className="shrink-0 font-semibold text-marca-900">{formatarPreco(x.centavos)}</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100">
                      <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${(x.centavos / maxCurso) * 100}%` }} />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {[x.certificados && `${x.certificados} ${x.certificados === 1 ? "venda de certificado" : "vendas de certificado"}`, x.cursos && `${x.cursos} ${x.cursos === 1 ? "matrícula paga" : "matrículas pagas"}`].filter(Boolean).join(" · ")}
                    </p>
                  </li>
                ))}
              </Itens></ul>
            </Recolhivel>
          )}
        </Caixa>

        <Caixa
          titulo="Quem conclui e compra o certificado"
          acao={
            <Dica texto="Desde o começo do site, de todos que concluíram um curso grátis, quantos compraram o certificado (avulso, pacote ou usando crédito). Ajuda a ver quais cursos convertem melhor.">
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">{pct(totalCompraram, totalConcluiram)} no geral</span>
            </Dica>
          }
        >
          <div className="mb-5">
            <Medidor pct={totalConcluiram ? (totalCompraram / totalConcluiram) * 100 : null} rotulo="compraram o certificado" detalhe={`${totalCompraram} de ${totalConcluiram} conclusões`} />
          </div>
          {!conversao.length ? (
            <Vazio>Ninguém concluiu um curso grátis ainda.</Vazio>
          ) : (
            <Recolhivel total={conversao.length}>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-2 font-semibold">Curso</th>
                    <th className="py-2 text-right font-semibold">Concluíram</th>
                    <th className="py-2 text-right font-semibold">Compraram</th>
                    <th className="py-2 text-right font-semibold">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100"><Itens>
                  {conversao.map(([id, x]) => {
                    const v = x.concluiram ? x.compraram / x.concluiram : 0;
                    return (
                      <tr key={id}>
                        <td className="max-w-0 truncate py-2 pr-3 text-marca-900">{nomeCurso(id)}</td>
                        <td className="py-2 text-right text-slate-600">{x.concluiram}</td>
                        <td className="py-2 text-right text-slate-600">{x.compraram}</td>
                        <td className={`py-2 text-right font-semibold ${v >= 0.25 ? "text-emerald-700" : v >= 0.1 ? "text-marca-900" : "text-red-600"}`}>{pct(x.compraram, x.concluiram)}</td>
                      </tr>
                    );
                  })}
                </Itens></tbody>
              </table>
            </Recolhivel>
          )}
          <p className="mt-3 text-xs text-slate-500">Verde: 25% ou mais. Vermelho: menos de 10%. Desde o começo do site, não só no período.</p>
        </Caixa>
      </div>
    </>
  );
}

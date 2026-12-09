import type { Metadata } from "next";
import Link from "next/link";
import { diasDesde } from "@/lib/admin-relatorios";
import { exigirAdmin } from "@/lib/admin";
import { getCursos } from "@/lib/cursos";
import { DIAS_PARA_INATIVO, pessoasDoPainel } from "@/lib/painel-resumo";
import { EtiquetaAluno, Numero, Titulo } from "@/components/admin/Blocos";
import { BotaoExportar } from "@/components/admin/BotaoExportar";
import { Dica } from "@/components/admin/Dica";
import { calcularProgresso } from "@/lib/ranking";
import { BarraProgresso, CLASSE_CABECALHO_TABELA, CLASSE_CAIXA, FiltroAbas, Iniciais } from "@/components/admin/Visual";
import { cortarLista, quantosMostrar, VerMais } from "@/components/admin/ListaCurta";

export const metadata: Metadata = { title: "Alunos" };
export const dynamic = "force-dynamic";

function data(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—";
}

const filtros = [
  { id: "", rotulo: "Todos" },
  { id: "ativo", rotulo: "Ativos" },
  { id: "inativo", rotulo: "Parados (30+ dias)" },
  { id: "interessado", rotulo: "Nunca abriram aula" },
  { id: "7", rotulo: "Parados há 7+ dias" },
];

type Props = { searchParams: Promise<{ filtro?: string; busca?: string; excluido?: string; ea?: string; certs?: string; pedidos?: string; lista?: string }> };

export default async function Alunos({ searchParams }: Props) {
  await exigirAdmin("alunos");
  const [todos, progresso, cursos, { filtro = "", busca = "", excluido, ea, certs, pedidos, lista }] = await Promise.all([pessoasDoPainel(), calcularProgresso().catch(() => []), getCursos(), searchParams]);
  const progressoDe = new Map(progresso.map((p) => [p.email.trim().toLowerCase(), p]));
  const termo = busca.trim().toLowerCase();
  const nomeCurso = (id: string | null) => (id ? cursos.find((c) => c.id === id)?.nome ?? "" : "");
  const conta = (s: string) => todos.filter((p) => p.situacao === s).length;
  const contaFiltro = (f: string) => {
    if (!f) return todos.length;
    if (f === "7") return todos.filter((a) => { const d = diasDesde(a.ultimaAtividade); return d !== null && d >= 7; }).length;
    return conta(f);
  };
  const alunos = todos.filter((a) => {
    const dias = diasDesde(a.ultimaAtividade);
    if (["ativo", "inativo", "interessado"].includes(filtro) && a.situacao !== filtro) return false;
    if (filtro === "7" && (dias === null || dias < 7)) return false;
    if (filtro === "nunca" && (dias !== null || !a.matriculado)) return false;
    if (termo && !`${a.nome ?? ""} ${a.email} ${a.telefone ?? ""}`.toLowerCase().includes(termo)) return false;
    return true;
  });
  return (
    <>
      <Titulo
        acao={<div className="flex flex-wrap gap-2"><Link href="/admin/alunos/novo" className="rounded-full bg-laranja-500 px-4 py-2 text-sm font-bold text-marca-900 hover:bg-laranja-400">+ Cadastrar aluno</Link><BotaoExportar tipo="alunos" /></div>}
        descricao={<>Clique no nome para abrir a ficha completa: dados, pagamentos, cursos (adicionar ou remover), progresso e certificados. <strong>Ativo</strong> = estudou nos últimos {DIAS_PARA_INATIVO} dias; <strong>parado</strong> = parou há mais tempo; <strong>nunca abriu aula</strong> = se cadastrou, mas ainda não viu nenhuma aula.</>}
      >
        Alunos
      </Titulo>
      {excluido && (
        <div className="mb-5 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
          <p><strong>{excluido === "1" ? "Aluno excluído" : `Aluno excluído: ${excluido}`}.</strong> O login e os dados pessoais foram apagados do site.
            {Number(pedidos) > 0 && ` ${pedidos} ${Number(pedidos) === 1 ? "pagamento continua" : "pagamentos continuam"} no Financeiro como "Aluno excluído".`}
            {Number(certs) > 0 && ` ${certs} ${Number(certs) === 1 ? "certificado emitido continua válido" : "certificados emitidos continuam válidos"} na validação.`}
          </p>
          <p className="mt-1">Na Escola Avançada o aluno continua cadastrado{ea ? ` (código ${ea})` : ""}. Se quiser, remova por lá.</p>
        </div>
      )}
      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <Numero rotulo="Total" valor={String(todos.length)} detalhe={`${todos.filter((p) => p.matriculado).length} matriculados`} dica="Todas as pessoas cadastradas no site. Matriculados são os que têm pelo menos um curso." />
        <Numero rotulo="Ativos" valor={String(conta("ativo"))} cor="verde" href="/admin/alunos?filtro=ativo" dica={`Estudaram alguma aula nos últimos ${DIAS_PARA_INATIVO} dias.`} />
        <Numero rotulo="Parados" valor={String(conta("inativo"))} detalhe={`sem estudar há ${DIAS_PARA_INATIVO}+ dias`} cor="vermelho" href="/admin/alunos?filtro=inativo" dica={`Têm curso, mas não estudam há ${DIAS_PARA_INATIVO} dias ou mais.`} />
        <Numero rotulo="Nunca abriram aula" valor={String(conta("interessado"))} detalhe="cadastraram, mas não começaram" cor="laranja" href="/admin/alunos?filtro=interessado" dica="Se cadastraram, mas ainda não abriram nenhuma aula." />
      </div>
      <div id="lista" className={`scroll-mt-24 ${CLASSE_CAIXA}`}>
      <form className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
        <FiltroAbas
          abas={filtros.map((f) => ({
            rotulo: f.rotulo,
            href: f.id ? `/admin/alunos?filtro=${f.id}#lista` : "/admin/alunos#lista",
            ativo: filtro === f.id,
            conta: contaFiltro(f.id),
          }))}
        />
        <input type="hidden" name="filtro" value={filtro} />
        <label className="relative ml-auto w-full sm:w-72">
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input name="busca" defaultValue={busca} placeholder="Buscar nome, e-mail ou telefone" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm" />
        </label>
      </form>
      {!alunos.length ? (
        <p className="p-10 text-center text-slate-500">
          {todos.length ? "Ninguém neste filtro." : "Nenhum aluno ainda."}
        </p>
      ) : (
        <div><div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className={CLASSE_CABECALHO_TABELA}>
              <tr>
                <th className="px-5 py-3 font-semibold">Aluno</th>
                <th className="px-5 py-3 font-semibold">Telefone</th>
                <th className="px-5 py-3 font-semibold"><Dica texto="Quantos cursos a pessoa já começou e o quanto avançou no curso mais adiantado (sem contar os que já têm certificado).">Cursos e progresso</Dica></th>
                <th className="px-5 py-3 font-semibold">Situação</th>
                <th className="px-5 py-3 font-semibold">Desde</th>
                <th className="px-5 py-3 font-semibold">Estudou</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cortarLista(alunos, quantosMostrar({ lista })).map((a) => (
                <tr key={a.email} className="hover:bg-marca-50/50">
                  <td className="px-5 py-3">
                    <Link href={`/admin/alunos/ficha?email=${encodeURIComponent(a.email)}`} className="flex items-center gap-3">
                      <Iniciais nome={a.nome ?? a.email} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-marca-900 hover:underline">{a.nome ?? a.email}</span>
                        <span className="block truncate text-xs text-slate-500">{a.email}</span>
                        {!a.matriculado && a.cursoInteresse && <span className="block text-xs text-slate-400">olhou: {nomeCurso(a.cursoInteresse)}</span>}
                      </span>
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-slate-600">{a.telefone ?? <span className="text-slate-300">—</span>}</td>
                  <td className="w-56 px-5 py-3"><Progresso p={progressoDe.get(a.email.trim().toLowerCase())} /></td>
                  <td className="px-5 py-3"><EtiquetaAluno s={a.situacao} />{!a.matriculado && <Dica texto="Ainda não tem nenhum curso liberado. Pode ter começado uma compra sem terminar." className="ml-1"><span className="text-xs text-slate-400">sem matrícula</span></Dica>}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-slate-500">{data(a.desde)}</td>
                  <td className="whitespace-nowrap px-5 py-3">{a.matriculado ? <Atividade iso={a.ultimaAtividade} /> : <span className="text-xs text-slate-400">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-100 pb-4"><VerMais total={alunos.length} caminho="/admin/alunos" q={{ filtro: filtro || undefined, busca: busca || undefined, lista }} ancora="lista" /></div>
        </div>
      )}
      </div>

    </>
  );
}

function Progresso({ p }: { p: Awaited<ReturnType<typeof calcularProgresso>>[number] | undefined }) {
  if (!p || !p.cursos.length) return <span className="text-xs text-slate-400">nenhuma aula ainda</span>;
  const certificados = p.cursos.filter((c) => c.situacao === "concluido_com_certificado").length;
  const pct = p.maiorPct < 0 ? 100 : p.maiorPct;
  return (
    <Dica texto={p.cursos.map((c) => `${c.nome}: ${c.pct}%`).join(" · ")}>
      <span className="block">
        <span className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-marca-900">{p.cursos.length} {p.cursos.length === 1 ? "curso" : "cursos"}{certificados ? <span className="font-normal text-emerald-700"> · {certificados} cert.</span> : null}</span>
          <span className="tabular-nums text-slate-500">{pct}%</span>
        </span>
        <BarraProgresso pct={pct} cor={pct >= 100 ? "verde" : pct >= 80 ? "laranja" : "marca"} className="mt-1" />
      </span>
    </Dica>
  );
}

function Atividade({ iso }: { iso: string | null }) {
  const dias = diasDesde(iso);
  if (dias === null) return <Dica texto="Tem curso, mas ainda não abriu nenhuma aula."><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">nunca estudou</span></Dica>;
  const cor = dias >= 30 ? "bg-red-100 text-red-700" : dias >= 7 ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800";
  const explica = dias >= 30 ? "Parado há 30 dias ou mais (vermelho)." : dias >= 7 ? "Parado há 7 dias ou mais (amarelo). Vale um lembrete." : "Estudou nos últimos 7 dias (verde).";
  return <Dica texto={`Última vez que estudou uma aula. ${explica}`}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${cor}`}>{dias === 0 ? "hoje" : dias === 1 ? "ontem" : `há ${dias} dias`}</span></Dica>;
}

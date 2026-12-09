import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { dataHoraBR } from "@/lib/admin-relatorios";
import { calcularProgresso, filtrar, FILTROS, QUASE, type CursoDoAluno, type Filtro, type ProgressoAluno, type SituacaoCurso } from "@/lib/ranking";
import { Numero, Titulo } from "@/components/admin/Blocos";
import { CLASSE_CABECALHO_TABELA, CLASSE_CAIXA, FiltroAbas, Iniciais } from "@/components/admin/Visual";
import { Dica } from "@/components/admin/Dica";
import { cortarLista, quantosMostrar, VerMais } from "@/components/admin/ListaCurta";

export const metadata: Metadata = { title: "Progresso dos alunos" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ filtro?: string; lista?: string }> };

const fichaDe = (email: string) => `/admin/alunos/ficha?email=${encodeURIComponent(email)}`;

function quandoEstudou(a: ProgressoAluno) {
  const d = a.diasSemEstudar;
  if (!a.ultimaAtividade) return "—";
  if (d === 0) return "hoje";
  if (d === 1) return "ontem";
  return `há ${d} dias`;
}

const ETIQUETA: Record<SituacaoCurso, { texto: string; classe: string; barra: string; dica: string }> = {
  quase: { texto: "Quase terminando", classe: "bg-amber-100 text-amber-800", barra: "bg-laranja-500", dica: `Já passou de ${QUASE}% das aulas. Falta pouco para terminar.` },
  concluido_sem_certificado: { texto: "Concluiu · sem certificado", classe: "bg-blue-100 text-blue-800", barra: "bg-blue-500", dica: "Terminou todas as aulas e ainda não emitiu o certificado deste curso." },
  concluido_com_certificado: { texto: "Certificado emitido", classe: "bg-green-100 text-green-800", barra: "bg-green-500", dica: "Terminou o curso e já emitiu o certificado." },
  andamento: { texto: "Em andamento", classe: "bg-slate-100 text-slate-600", barra: "bg-marca-700", dica: `Começou o curso e ainda está abaixo de ${QUASE}%.` },
};

function CursoCompacto({ c }: { c: CursoDoAluno }) {
  const e = ETIQUETA[c.situacao];
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_7rem_3rem_auto] items-center gap-3 py-1">
      <span className="truncate text-[13px] text-slate-700" title={c.nome}>{c.nome}</span>
      <span className="h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={c.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${c.nome}: ${c.pct}%`}>
        <span className={`block h-full rounded-full ${e.barra}`} style={{ width: `${Math.max(c.pct, 3)}%` }} />
      </span>
      <Dica texto={`${c.feitas} de ${c.total} aulas concluídas. Última atividade neste curso: ${dataHoraBR(c.ultimaAtividade)}.`} className="rounded">
        <span className="cursor-help text-right text-[13px] font-semibold tabular-nums text-marca-900">{c.pct}%</span>
      </Dica>
      <Dica texto={e.dica} className="rounded-full">
        <span className={`cursor-help whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${e.classe}`}>{e.texto}</span>
      </Dica>
    </li>
  );
}

function LinhaAluno({ a }: { a: ProgressoAluno }) {
  return (
    <tr className="align-top hover:bg-marca-50/40">
      <td className="px-5 py-3">
        <Link href={fichaDe(a.email)} className="flex items-center gap-3">
          <Iniciais nome={a.nome} />
          <span className="min-w-0">
            <span className="block truncate font-semibold text-marca-900 hover:underline">{a.nome}</span>
            {a.nome !== a.email && <span className="block truncate text-xs text-slate-500">{a.email}</span>}
          </span>
        </Link>
      </td>
      <td className="px-5 py-3">
        <ul>{a.cursos.map((c) => <CursoCompacto key={c.cursoId} c={c} />)}</ul>
      </td>
      <td className="whitespace-nowrap px-5 py-3">
        <Dica texto={a.ultimaAtividade ? `Última vez que fez alguma coisa numa aula: ${dataHoraBR(a.ultimaAtividade)}.` : "Ainda não estudou."} className="rounded-full">
          <span className={`cursor-help rounded-full px-2.5 py-1 text-xs font-semibold ${a.parado ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"}`}>
            {quandoEstudou(a)}
          </span>
        </Dica>
      </td>
    </tr>
  );
}

export default async function Progresso({ searchParams }: Props) {
  await exigirAdmin("alunos");
  const { filtro: f, lista: verLista } = await searchParams;
  const filtro: Filtro = FILTROS.some((x) => x.id === f) ? (f as Filtro) : "todos";
  const todos = await calcularProgresso();
  const lista = filtrar(todos, filtro);
  const atual = FILTROS.find((x) => x.id === filtro)!;

  const caminho = (id: Filtro) => (id === "todos" ? "/admin/alunos/ranking" : `/admin/alunos/ranking?filtro=${id}`);
  const n = (id: Filtro) => filtrar(todos, id).length;

  return (
    <>
      <Titulo>Progresso dos alunos</Titulo>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Numero rotulo="Quase terminando" valor={String(n("quase"))} detalhe={`algum curso entre ${QUASE}% e 99%`} cor="laranja" href={`${caminho("quase")}#lista`} dica={FILTROS[1].dica} />
        <Numero rotulo="Em andamento" valor={String(n("andamento"))} detalhe={`abaixo de ${QUASE}%`} href={`${caminho("andamento")}#lista`} dica={FILTROS[2].dica} />
        <Numero rotulo="Concluíram sem certificado" valor={String(n("sem-certificado"))} detalhe="prontos para comprar o certificado" cor="verde" href={`${caminho("sem-certificado")}#lista`} dica={FILTROS[3].dica} />
        <Numero rotulo={FILTROS[4].rotulo} valor={String(n("parados"))} detalhe="precisam de um empurrão" cor="vermelho" href={`${caminho("parados")}#lista`} dica={FILTROS[4].dica} />
      </div>

      <div id="lista" className={`scroll-mt-24 ${CLASSE_CAIXA}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <FiltroAbas abas={FILTROS.map((x) => ({ rotulo: x.rotulo, href: `${caminho(x.id)}#lista`, ativo: filtro === x.id, conta: n(x.id), dica: x.dica }))} />
          <span className="text-xs text-slate-500">do mais adiantado para o menos adiantado</span>
        </div>
        {!lista.length ? (
          <p className="p-10 text-center text-slate-500">{filtro === "todos" ? "Nenhum aluno abriu uma aula ainda." : `Nenhum aluno em "${atual.rotulo}" agora.`}</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className={CLASSE_CABECALHO_TABELA}>
                  <tr>
                    <th className="w-72 px-5 py-3 font-semibold">Aluno</th>
                    <th className="px-5 py-3 font-semibold">Cursos e progresso</th>
                    <th className="w-28 px-5 py-3 font-semibold">Estudou</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cortarLista(lista, quantosMostrar({ lista: verLista })).map((a) => <LinhaAluno key={a.email} a={a} />)}
                </tbody>
              </table>
            </div>
            <div className="border-t border-slate-100 pb-4">
              <VerMais total={lista.length} caminho="/admin/alunos/ranking" q={{ filtro: filtro === "todos" ? undefined : filtro, lista: verLista }} ancora="lista" />
            </div>
          </>
        )}
      </div>
    </>
  );
}

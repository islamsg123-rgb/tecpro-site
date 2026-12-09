import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { calcularTurmas, type Turma } from "@/lib/turmas";
import { DIAS_PARADO } from "@/lib/ranking";
import { CapaCurso } from "@/components/CapaCurso";
import { Numero, Titulo } from "@/components/admin/Blocos";
import { CLASSE_CAIXA, FiltroAbas } from "@/components/admin/Visual";
import { Dica } from "@/components/admin/Dica";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";

export const metadata: Metadata = { title: "Alunos por curso" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ tipo?: string; busca?: string; vazios?: string }> };

const TIPOS = [
  { id: "", rotulo: "Todos" },
  { id: "gratuitos", rotulo: "Gratuitos" },
  { id: "pagos", rotulo: "Pagos" },
];

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function montarLink(p: { tipo?: string; busca?: string; vazios?: string }) {
  const q = new URLSearchParams();
  if (p.tipo) q.set("tipo", p.tipo);
  if (p.busca) q.set("busca", p.busca);
  if (p.vazios) q.set("vazios", p.vazios);
  const s = q.toString();
  return `/admin/cursos/alunos${s ? `?${s}` : ""}`;
}

const PARTES = [
  { chave: "nunca", rotulo: "Não começou", cor: "bg-amber-400", dica: "Se inscreveram e ainda não abriram nenhuma aula." },
  { chave: "andamento", rotulo: "Estudando", cor: "bg-marca-700", dica: "Já começaram e ainda não terminaram todas as aulas." },
  { chave: "semCert", rotulo: "Concluiu sem certificado", cor: "bg-sky-400", dica: "Terminaram todas as aulas e ainda não emitiram o certificado." },
  { chave: "certificados", rotulo: "Com certificado", cor: "bg-emerald-500", dica: "Terminaram e já emitiram o certificado deste curso." },
] as const;

function valores(t: Turma) {
  return { nunca: t.nunca, andamento: t.andamento, semCert: Math.max(0, t.concluiram - t.certificados), certificados: t.certificados };
}

function LinhaTurma({ t, maior }: { t: Turma; maior: number }) {
  const href = `/admin/cursos/alunos/${encodeURIComponent(t.curso.id)}`;
  const v = valores(t);
  const soma = PARTES.reduce((s, p) => s + v[p.chave], 0) || 1;
  return (
    <li>
      <Link href={href} className="grid items-center gap-x-5 gap-y-3 px-5 py-4 transition-colors hover:bg-marca-50/40 sm:grid-cols-[minmax(0,1.2fr)_5rem_minmax(0,1.6fr)]">
        <span className="flex min-w-0 items-center gap-4">
          <span className="w-16 shrink-0 overflow-hidden rounded-lg"><CapaCurso curso={t.curso} comTitulo={false} /></span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-marca-900">{t.curso.nome}</span>
            <span className="mt-0.5 block text-xs text-slate-500">
              <span className={`mr-1.5 rounded-full px-2 py-0.5 font-semibold ${t.curso.gratuito ? "bg-green-100 text-green-800" : "bg-marca-50 text-marca-900"}`}>{t.curso.gratuito ? "Gratuito" : "Pago"}</span>
              {t.curso.categoria}
            </span>
          </span>
        </span>
        <Dica texto="Total de alunos neste curso: quem se inscreveu e quem já abriu alguma aula.">
          <span className="block">
            <span className="block font-display text-2xl font-bold leading-none text-marca-900">{t.total}</span>
            <span className="block text-[11px] font-semibold text-slate-500">{t.total === 1 ? "aluno" : "alunos"}</span>
            <span className="mt-1 block h-1 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-marca-900" style={{ width: `${Math.round((t.total / (maior || 1)) * 100)}%` }} /></span>
          </span>
        </Dica>
        <span className="block min-w-0">
          <span className="flex h-3 overflow-hidden rounded-full bg-slate-100">
            {PARTES.map((p) => v[p.chave] ? (
              <span key={p.chave} className={`${p.cor} h-full border-r border-white last:border-r-0`} style={{ width: `${(v[p.chave] / soma) * 100}%` }} title={`${p.rotulo}: ${v[p.chave]}`} />
            ) : null)}
          </span>
          <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
            {PARTES.map((p) => (
              <Dica key={p.chave} texto={p.dica}>
                <span className="inline-flex cursor-help items-center gap-1"><span className={`h-2 w-2 rounded-full ${p.cor}`} /><span className="font-semibold tabular-nums text-marca-900">{v[p.chave]}</span> {p.rotulo.toLowerCase()}</span>
              </Dica>
            ))}
            {t.parados > 0 && (
              <Dica texto={`Começaram, não terminaram e não estudam este curso há ${DIAS_PARADO} dias ou mais.`}>
                <span className="cursor-help rounded-full bg-red-50 px-1.5 font-semibold text-red-700">{t.parados} parados {DIAS_PARADO}+ dias</span>
              </Dica>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}

export default async function AlunosPorCurso({ searchParams }: Props) {
  await exigirAdmin("cursos");
  const sp = await searchParams;
  const tipo = TIPOS.some((t) => t.id === sp.tipo) ? sp.tipo ?? "" : "";
  const busca = (sp.busca ?? "").trim();
  const mostrarVazios = sp.vazios === "1";
  const turmas = await calcularTurmas();

  const doTipo = turmas.filter((t) => (tipo === "gratuitos" ? t.curso.gratuito : tipo === "pagos" ? !t.curso.gratuito : true));
  const termo = semAcento(busca);
  const achados = termo ? doTipo.filter((t) => semAcento(`${t.curso.nome} ${t.curso.id} ${t.curso.categoria}`).includes(termo)) : doTipo;
  const comAlunos = achados.filter((t) => t.total > 0);
  const vazios = achados.filter((t) => t.total === 0);
  const lista = mostrarVazios ? achados : comAlunos;

  const matriculas = turmas.reduce((s, t) => s + t.total, 0);
  const alunosUnicos = new Set(turmas.flatMap((t) => t.alunos.map((a) => a.email))).size;
  const cursosComAlunos = turmas.filter((t) => t.total > 0).length;
  const maior = turmas[0];

  return (
    <>
      <Titulo>
        Alunos por curso
      </Titulo>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Numero rotulo="Matrículas" valor={String(matriculas)} detalhe="somando todos os cursos" dica="Soma dos alunos de todos os cursos. Um aluno em 3 cursos conta 3 vezes aqui." />
        <Numero rotulo="Alunos diferentes" valor={String(alunosUnicos)} cor="verde" dica="Pessoas diferentes com pelo menos um curso. Cada pessoa conta uma vez só." />
        <Numero rotulo="Cursos com alunos" valor={`${cursosComAlunos} de ${turmas.length}`} cor="laranja" dica="Quantos cursos do catálogo já têm pelo menos um aluno." />
        <Numero
          rotulo="Curso com mais alunos"
          valor={maior && maior.total ? String(maior.total) : "0"}
          detalhe={maior && maior.total ? maior.curso.nome : "nenhum ainda"}
          cor="cinza"
          href={maior && maior.total ? `/admin/cursos/alunos/${encodeURIComponent(maior.curso.id)}` : undefined}
          dica="O curso que tem mais alunos hoje."
        />
      </div>

      <div className={CLASSE_CAIXA}>
      <form className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4" action="/admin/cursos/alunos">
        <FiltroAbas abas={TIPOS.map((t) => ({ rotulo: t.rotulo, href: montarLink({ tipo: t.id, busca, vazios: mostrarVazios ? "1" : "" }), ativo: tipo === t.id }))} />
        {tipo && <input type="hidden" name="tipo" value={tipo} />}
        {mostrarVazios && <input type="hidden" name="vazios" value="1" />}
        <label className="relative ml-auto w-full sm:w-72">
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input name="busca" defaultValue={busca} placeholder="Procurar curso pelo nome" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm" />
        </label>
        {busca && <Link href={montarLink({ tipo, vazios: mostrarVazios ? "1" : "" })} className="text-sm font-semibold text-slate-500 underline">limpar</Link>}
      </form>

      {!lista.length ? (
        <p className="p-10 text-center text-slate-500">{busca ? `Nenhum curso com alunos encontrado para "${busca}".` : "Nenhum curso tem alunos ainda."}</p>
      ) : (
        <Recolhivel total={lista.length} className="pb-4">
          <ul className="divide-y divide-slate-100"><Itens>{lista.map((t) => <LinhaTurma key={t.curso.id} t={t} maior={maior?.total ?? 0} />)}</Itens></ul>
        </Recolhivel>
      )}
      </div>

      {vazios.length > 0 && (
        <p className="mt-5 text-center text-sm text-slate-500">
          {mostrarVazios ? (
            <Link href={montarLink({ tipo, busca })} className="font-semibold text-marca-700 underline">Esconder os {vazios.length} cursos sem alunos</Link>
          ) : (
            <>{vazios.length} {vazios.length === 1 ? "curso ainda não tem" : "cursos ainda não têm"} alunos. <Link href={montarLink({ tipo, busca, vazios: "1" })} className="font-semibold text-marca-700 underline">Mostrar também</Link></>
          )}
        </p>
      )}

    </>
  );
}

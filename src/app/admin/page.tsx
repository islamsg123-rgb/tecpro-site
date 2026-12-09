import Link from "next/link";
import { acessoPainel } from "@/lib/admin";
import {
  listarFormados, pessoasDoPainel, ultimosAcontecimentos, type Acontecimento,
} from "@/lib/painel-resumo";
import { diasDesde } from "@/lib/admin-relatorios";
import { Caixa, LinkVerTudo, Numero, Vazio } from "@/components/admin/Blocos";
import { FunilAlunos } from "@/components/admin/FunilAlunos";
import { MapaBrasil } from "@/components/admin/MapaBrasil";
import { Medidor } from "@/components/admin/Medidor";
import { localidadesDosAlunos } from "@/lib/dados/painel";
import { contarNovas } from "@/lib/dados/mensagens";
import { Dica } from "@/components/admin/Dica";
import { MatriculasPeriodo } from "@/components/admin/MatriculasPeriodo";

export const dynamic = "force-dynamic";

const iconeEvento: Record<Acontecimento["tipo"], [string, string, string]> = {
  pagamento: ["R$", "bg-emerald-100 text-emerald-700", "Pagamento confirmado."],
  matricula: ["+", "bg-marca-100 text-marca-700", "Nova matrícula em um curso."],
  certificado: ["✓", "bg-laranja-300/40 text-marca-900", "Certificado emitido."],
  interesse: ["?", "bg-blue-100 text-blue-700", "Alguém começou uma compra (curso ou certificado) e ainda não terminou."],
  pesquisa: ["★", "bg-amber-100 text-amber-700", "Aluno respondeu a pesquisa de satisfação."],
  atraso: ["!", "bg-red-100 text-red-700", "Pagamento passou do vencimento sem ser pago."],
};

function quandoFoi(iso: string) {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00-03:00` : iso);
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (iso.length > 10 && min < 60) return min <= 1 ? "agora" : `há ${min} min`;
  if (iso.length > 10 && min < 24 * 60) return `há ${Math.round(min / 60)} h`;
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "short" });
}

type Props = { searchParams: Promise<{ "sem-permissao"?: string; periodo?: string; de?: string; ate?: string }> };

/**
 * Painel rápido da GESTÃO: só pessoas (alunos, mensagens, quem está terminando).
 * Nenhum valor em dinheiro aqui; tudo de dinheiro fica no Painel Financeiro.
 */
export default async function PainelRapido({ searchParams }: Props) {
  const acesso = (await acessoPainel())!;
  const verAlunos = acesso.permissoes.includes("alunos");
  const q = await searchParams;
  const semPermissao = Boolean(q["sem-permissao"]);

  const verMensagens = acesso.permissoes.includes("mensagens");
  const [pessoas, formados, novas, locais] = await Promise.all([
    pessoasDoPainel(),
    listarFormados().catch(() => []),
    verMensagens ? contarNovas().catch(() => 0) : 0,
    localidadesDosAlunos().catch(() => new Map<string, { cidade: string | null; estado: string | null }>()),
  ]);
  // Sem pagamentos e sem matrículas (as matrículas já aparecem em "Quem entrou"):
  // aqui ficam certificados emitidos, quem começou a pagar e as pesquisas respondidas.
  const acontecimentos = (await ultimosAcontecimentos([], 60)).filter((a) => a.tipo === "certificado" || a.tipo === "interesse" || a.tipo === "pesquisa").slice(0, 12);
  const conta = (s: string) => pessoas.filter((p) => p.situacao === s).length;
  const alunos = pessoas.filter((p) => p.matriculado);
  const nomeDe = new Map(pessoas.map((p) => [p.email, p.nome]));
  const semCertificado = formados.filter((f) => f.faltaPagarCertificado).sort((a, b) => String(b.concluidoEm ?? "").localeCompare(String(a.concluidoEm ?? "")));
  const parados7 = alunos.filter((a) => {
    const d = diasDesde(a.ultimaAtividade);
    return d !== null && d >= 7;
  }).length;
  // Alunos por estado (cadastro).
  const porEstado: Record<string, number> = {};
  let semEstado = 0;
  for (const a of alunos) {
    const uf = (locais.get(a.email)?.estado ?? "").toUpperCase();
    if (uf) porEstado[uf] = (porEstado[uf] ?? 0) + 1;
    else semEstado += 1;
  }
  const concluiramGratis = formados.filter((f) => f.precoCertificadoCentavos !== null);
  const compraram = concluiramGratis.filter((f) => !f.faltaPagarCertificado).length;
  const funil = {
    cadastraram: alunos.length,
    comecaram: alunos.filter((a) => a.situacao !== "interessado").length,
    concluiram: new Set(formados.map((f) => f.email)).size,
    certificado: new Set(formados.filter((f) => f.certificado).map((f) => f.email)).size,
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-marca-900 sm:text-[28px]">Painel rápido</h1>
          <p className="mt-1 text-sm text-slate-500">Como estão os alunos hoje. Valores em dinheiro ficam no Painel Financeiro.</p>
        </div>
      </div>
      {semPermissao && (
        <p className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Seu acesso não inclui aquela parte do painel. Peça ao responsável para liberar em Funcionários.
        </p>
      )}

      {novas > 0 && (
        <Link
          href="/admin/mensagens"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-laranja-500/50 bg-laranja-300/20 p-4 text-sm text-marca-900 hover:border-laranja-500"
        >
          <span>
            <strong>{novas === 1 ? "1 mensagem nova" : `${novas} mensagens novas`}</strong> no botão de ajuda do site.
          </span>
          <span className="font-semibold underline">Ver mensagens</span>
        </Link>
      )}

      <MatriculasPeriodo q={q} verAlunos={verAlunos} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2"><FunilAlunos {...funil} verAlunos={verAlunos} /></div>
        <Caixa titulo="Conversão do certificado" subtitulo="de quem concluiu um curso grátis">
          <Medidor
            pct={concluiramGratis.length ? (compraram / concluiramGratis.length) * 100 : null}
            rotulo="emitiram o certificado"
            detalhe={`${compraram} de ${concluiramGratis.length} conclusões de cursos grátis`}
          />
          <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">Os e-mails do certificado e o prazo de 30 dias trabalham para subir este número.</p>
        </Caixa>
      </div>

      <Caixa titulo="Alunos por estado" subtitulo="pelo estado informado no cadastro" className="mt-6">
        <MapaBrasil valores={porEstado} unidade="alunos" semEstado={semEstado} rotuloSemEstado="alunos sem estado no cadastro" />
      </Caixa>

      <h2 className="mb-3 mt-8 text-lg font-bold text-marca-900">Quem precisa de atenção</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Numero rotulo="Estudando agora" valor={String(conta("ativo"))} detalhe="estudaram nos últimos 30 dias" href={verAlunos ? "/admin/alunos?filtro=ativo" : undefined} cor="verde" dica="Alunos que estudaram alguma aula nos últimos 30 dias." />
        <Numero rotulo="Parados há 7+ dias" valor={String(parados7)} detalhe="começaram e pararam" href={verAlunos ? "/admin/alunos?filtro=7" : undefined} cor="vermelho" dica="Alunos que já abriram aula, mas não estudam há 7 dias ou mais. Os lembretes automáticos de estudo cuidam deles." />
        <Numero rotulo="Nunca abriram aula" valor={String(conta("interessado"))} detalhe="cadastraram, mas não começaram" href={verAlunos ? "/admin/alunos?filtro=interessado" : undefined} cor="laranja" dica="Pessoas que se cadastraram, mas ainda não abriram nenhuma aula." />
        <Numero rotulo="Concluíram sem certificado" valor={String(semCertificado.length)} detalhe="ainda não emitiram" href={verAlunos ? "/admin/alunos/formados" : undefined} cor="laranja" dica="Alunos que terminaram um curso grátis e ainda não emitiram o certificado. Os e-mails do certificado cuidam deles." />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Caixa titulo="Certificados, compras começadas e pesquisas" className="lg:col-span-2">
          {!acontecimentos.length ? (
            <Vazio>Nada por aqui ainda. Assim que alguém emitir um certificado, começar a pagar ou responder a pesquisa, aparece nesta lista.</Vazio>
          ) : (
            <ul className="divide-y divide-slate-100">
              {acontecimentos.map((a, i) => {
                const [ic, cls, explica] = iconeEvento[a.tipo];
                const corpo = (
                  <>
                    <Dica texto={explica} className="shrink-0 rounded-full"><span className={`grid h-9 w-9 place-items-center rounded-full text-xs font-bold ${cls}`}>{ic}</span></Dica>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-marca-900">{a.titulo}</span>
                      <span className="block truncate text-xs text-slate-500">{a.detalhe}</span>
                    </span>
                    <span className="shrink-0 text-xs text-slate-400">{quandoFoi(a.quando)}</span>
                  </>
                );
                return (
                  <li key={i}>
                    {a.link ? <Link href={a.link} className="flex items-center gap-3 py-3 hover:bg-marca-50/50">{corpo}</Link> : <div className="flex items-center gap-3 py-3">{corpo}</div>}
                  </li>
                );
              })}
            </ul>
          )}
        </Caixa>

        <div className="min-w-0 space-y-6">
          {verAlunos && (
            <Caixa titulo="Concluíram sem certificado" acao={<LinkVerTudo href="/admin/alunos/formados" />}>
              {!semCertificado.length ? (
                <p className="text-sm text-slate-500">Ninguém nessa situação agora.</p>
              ) : (
                <ul className="space-y-3 text-sm">
                  {semCertificado.slice(0, 8).map((f) => (
                    <li key={`${f.email}|${f.cursoId}`}>
                      <Link href={`/admin/alunos/ficha?email=${encodeURIComponent(f.email)}`} className="block truncate font-semibold text-marca-900 hover:text-marca-700">{nomeDe.get(f.email) ?? f.email}</Link>
                      <span className="block truncate text-xs text-slate-500">{f.cursoNome}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Caixa>
          )}
        </div>
      </div>
    </>
  );
}

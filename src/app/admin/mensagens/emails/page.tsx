import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { emailConfigurado } from "@/lib/email";
import { obterConfigLembretes, type ConfigLembretes } from "@/lib/lembretes";
import {
  listarEmailsCertificado, NOME_EMAIL_CERTIFICADO, SEQUENCIA_CERTIFICADO, sequenciaCertificadoPronta, type TipoEmailCertificado,
} from "@/lib/lembrete-certificado";
import {
  historicoCertificado, proximosEnvios, resultadoCertificado,
  type FiltroSituacao, type LinhaHistorico, type ResultadoCertificado, type SituacaoEmail,
} from "@/lib/resultado-certificado";
import { AvisoSql, Numero, Titulo, Vazio } from "@/components/admin/Blocos";
import { dataCurta, PRAZO_DIAS } from "@/lib/prazo-acesso";
import { inicioDoDia, lerPeriodo, OPCOES_PERIODO, somaDias, type PeriodoLido } from "@/lib/periodo-painel";
import { Dica } from "@/components/admin/Dica";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import { rodarCertificadoAgora, salvarEmailsCertificado, testeCertificado } from "./acoes";
import { ultimaRodadaCertificado, type UltimaRodadaCertificado } from "@/lib/rodada-certificado";

/**
 * Mensagens > E-mails do certificado (refeita em 2026-12-15, pedido do dono: mais clara sobre o que aconteceu e os resultados).
 * De cima para baixo: 1) Agora (ligado, próxima rodada, o que vai sair, última rodada e Rodar agora);
 * 2) Resultado no período (concluíram, enviados, abriram, compraram) e a tabela e-mail por e-mail;
 * 3) Sequência (configuração, recolhida); 4) Histórico com filtros.
 */
export const metadata: Metadata = { title: "E-mails do certificado" };
export const dynamic = "force-dynamic";
// O botão Rodar agora pode levar alguns minutos.
export const maxDuration = 300;

type Busca = { salvo?: string; erro?: string; teste?: string; erroTeste?: string; rodou?: string; periodo?: string; quem?: string; tipo?: string; sit?: string; busca?: string };
type Props = { searchParams: Promise<Busca> };

const CAMINHO = "/admin/mensagens/emails";
const fuso = { timeZone: "America/Sao_Paulo" } as const;
const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { ...fuso, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { ...fuso, hour: "2-digit", minute: "2-digit" });
const diaBR = (d: Date) => d.toLocaleDateString("sv-SE", fuso);
/** "hoje às 15:02", "ontem às 09:00" ou "13/12 às 09:00". */
function quandoFoi(iso: string) {
  const d = new Date(iso);
  const hoje = diaBR(new Date());
  const ontem = diaBR(new Date(Date.now() - 86_400_000));
  const amanha = diaBR(new Date(Date.now() + 86_400_000));
  const dia = diaBR(d);
  const nome = dia === hoje ? "hoje" : dia === ontem ? "ontem" : dia === amanha ? "amanhã" : d.toLocaleDateString("pt-BR", { ...fuso, day: "2-digit", month: "2-digit" });
  return `${nome} às ${hora(iso)}`;
}
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
const campoNum = "w-16 rounded-lg border border-slate-300 px-2 py-1.5 text-center text-marca-900";
const ficha = (email: string) => `/admin/alunos/ficha?email=${encodeURIComponent(email)}`;
const cartao = "rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]";
const nomeCurto = (t: TipoEmailCertificado) => NOME_EMAIL_CERTIFICADO[t].replace(/^\dº /, "");

/** Próxima rodada automática: 9h, 12h, 15h ou 18h de Brasília (cron 12h, 15h, 18h e 21h UTC). */
function proximaRodada(agora = new Date()): string {
  const d = new Date(agora);
  for (let i = 0; i < 3; i++) {
    for (const h of [12, 15, 18, 21]) {
      const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + i, h));
      if (t > agora) return t.toISOString();
    }
  }
  return agora.toISOString();
}

function Aviso({ cor, children }: { cor: "verde" | "vermelho"; children: React.ReactNode }) {
  const c = cor === "verde" ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-800";
  return <p className={`mb-5 rounded-2xl border p-4 text-sm ${c}`}>{children}</p>;
}

export default async function EmailsPage({ searchParams }: Props) {
  await exigirAdmin("mensagens");
  const q = await searchParams;
  const p = lerPeriodo({ periodo: q.periodo ?? "7dias" });
  const situacao = (["vai_sair", "enviado", "comprou_antes", "erro"].includes(q.sit ?? "") ? q.sit : "") as FiltroSituacao;
  const [cfg, tabela, sequenciaOk, prazoOk, oitoOk, rodada, resultado, proximos, historico] = await Promise.all([
    obterConfigLembretes(), listarEmailsCertificado(1), sequenciaCertificadoPronta().catch(() => true),
    sequenciaCertificadoPronta("comprar4").catch(() => true), sequenciaCertificadoPronta("comprar8").catch(() => true),
    ultimaRodadaCertificado().catch(() => null),
    resultadoCertificado(inicioDoDia(p.de), inicioDoDia(somaDias(p.ate, 1))).catch((e) => {
      console.error("[e-mails certificado] resultado:", e instanceof Error ? e.message : e);
      return null;
    }),
    proximosEnvios().catch(() => null),
    historicoCertificado({ tipo: q.tipo, situacao, busca: q.busca }).catch(() => []),
  ]);
  return (
    <>
      <Titulo>E-mails do certificado</Titulo>
      {!emailConfigurado && <Aviso cor="vermelho">O Resend não está configurado na Vercel (RESEND_API_KEY): nenhum e-mail pode sair.</Aviso>}
      {tabela.tabelaFaltando && <AvisoSql arquivo="emails-certificado.sql" />}
      {!tabela.tabelaFaltando && !sequenciaOk && <AvisoSql arquivo="emails-certificado-3.sql" />}
      {!tabela.tabelaFaltando && sequenciaOk && !prazoOk && <AvisoSql arquivo="prazo-30-dias.sql" />}
      {!tabela.tabelaFaltando && sequenciaOk && prazoOk && !oitoOk && <AvisoSql arquivo="emails-certificado-8.sql" />}
      {q.salvo && <Aviso cor="verde">Configuração salva.</Aviso>}
      {q.teste && <Aviso cor="verde">Mandamos os 9 e-mails de exemplo para <strong>{q.teste}</strong>. Confira a caixa de entrada (e o spam).</Aviso>}
      {q.erroTeste && <Aviso cor="vermelho">Não deu para mandar o teste: {q.erroTeste}</Aviso>}
      <Agora cfg={cfg} rodada={rodada} proximos={proximos} rodou={Boolean(q.rodou)} />
      <Resultado r={resultado} p={p} cfg={cfg} quem={q.quem} />
      <ConfigCertificado cfg={cfg} erro={q.erro} aberto={Boolean(q.salvo || q.erro || q.teste || q.erroTeste)} />
      <Historico lista={historico} q={q} situacao={situacao} />
    </>
  );
}

/* ---------- 1) Agora ---------- */

function Agora({ cfg, rodada, proximos, rodou }: {
  cfg: ConfigLembretes; rodada: UltimaRodadaCertificado | null; proximos: Awaited<ReturnType<typeof proximosEnvios>> | null; rodou: boolean;
}) {
  const c = cfg.certificado;
  const ligado = c.emails.some((e) => e.ligado) || c.prazo.ligado;
  const e = rodada?.certificado;
  const problema = Boolean(rodada?.erroGeral || e?.erros);
  const fila = proximos ? [...proximos.porEmail.entries()].sort((a, b) => a[0] - b[0]) : [];
  return (
    <section id="rodada" className={`mb-8 scroll-mt-24 p-5 sm:p-6 ${cartao}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className={`rounded-full px-3 py-1 text-sm font-bold ${ligado ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"}`}>
          {ligado ? "● Ligado" : "○ Desligado"}
        </span>
        {ligado && (
          <Dica texto="O site prepara os e-mails do 2º ao 8º todo dia às 9h, 12h, 15h e 18h e aplica o prazo de 30 dias. O 1º sai sozinho 1 hora depois que a pessoa conclui.">
            <span className="text-sm text-slate-600">Próxima rodada: <strong className="text-marca-900">{quandoFoi(proximaRodada())}</strong></span>
          </Dica>
        )}
        {ligado && (
          <form action={rodarCertificadoAgora} className="ml-auto">
            <Dica texto="Prepara agora os e-mails que venceram, sem esperar o horário. Ninguém recebe o mesmo e-mail duas vezes. Pode levar até 5 minutos." temLink>
              <button className="rounded-full bg-laranja-500 px-4 py-2 text-sm font-bold text-marca-900 hover:bg-laranja-400">Rodar agora</button>
            </Dica>
          </form>
        )}
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Vão sair</p>
          {proximos && proximos.total > 0 ? (
            <>
              <p className="mt-1 text-marca-900">
                <strong className="text-2xl">{proximos.total.toLocaleString("pt-BR")}</strong> {proximos.total === 1 ? "e-mail guardado" : "e-mails guardados"} no Resend
                {proximos.proximo && <span className="text-sm text-slate-500"> · o próximo {quandoFoi(proximos.proximo)}</span>}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {fila.map(([n, qtd]) => (
                  <Link key={n} href={`${CAMINHO}?tipo=${SEQUENCIA_CERTIFICADO[n - 1]}&sit=vai_sair#historico`} scroll={false}
                    className="rounded-full border border-blue-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-blue-800 hover:border-blue-400">
                    {n}º: {qtd}
                  </Link>
                ))}
              </div>
            </>
          ) : (
            <p className="mt-1 text-sm text-slate-600">Nenhum e-mail esperando para sair agora.</p>
          )}
        </div>

        <div className={`rounded-xl p-4 ${problema ? "bg-red-50 text-red-900" : rodou ? "bg-green-50 text-green-900" : "bg-slate-50 text-slate-700"}`}>
          <p className="text-xs font-semibold uppercase tracking-wider opacity-70">
            Última rodada {rodada && `· ${rodada.origem === "painel" ? "pelo botão" : "automática"}`}
          </p>
          {rodada && e ? (
            <>
              <p className="mt-1">
                <strong>{quandoFoi(rodada.quando)}</strong>: {e.agendados + e.recuperados === 0
                  ? "nenhum e-mail novo para preparar."
                  : <>preparou <strong>{plural(e.agendados + e.recuperados, "e-mail", "e-mails")}</strong>.</>}
              </p>
              <ul className="mt-1 space-y-0.5 text-sm opacity-90">
                {e.recuperados > 0 && <li>{plural(e.recuperados, "estava atrasado e saiu na hora", "estavam atrasados e saíram na hora")}.</li>}
                {rodada.prazo.retirados > 0
                  ? <li>{plural(rodada.prazo.retirados, "curso saiu", "cursos saíram")} da conta pelo prazo de {PRAZO_DIAS} dias.</li>
                  : <li>Nenhum curso saiu da conta pelo prazo.</li>}
                {rodada.prazo.esperando > 0 && <li>{plural(rodada.prazo.esperando, "pessoa ganhou", "pessoas ganharam")} uns dias a mais (Pix ou boleto gerado).</li>}
                {e.erros > 0 && <li className="font-semibold">{plural(e.erros, "e-mail deu erro", "e-mails deram erro")}. Veja no Histórico, filtro “Erro”.</li>}
                {e.ficaramParaDepois > 0 && <li>{plural(e.ficaramParaDepois, "ficou", "ficaram")} para a próxima rodada (o tempo acabou).</li>}
                {e.faltaSql && <li>Falta rodar o SQL emails-certificado-8.sql.</li>}
              </ul>
              {rodada.erroGeral && <p className="mt-1 break-words font-mono text-xs">{rodada.erroGeral}</p>}
            </>
          ) : (
            <p className="mt-1 text-sm">Ainda não rodou.</p>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------- 2) Resultado ---------- */

function Resultado({ r, p, cfg, quem }: { r: ResultadoCertificado | null; p: PeriodoLido; cfg: ConfigLembretes; quem?: string }) {
  const link = (extra: Record<string, string> = {}) => `${CAMINHO}?${new URLSearchParams({ periodo: p.periodo, ...extra })}`;
  const dias = (n: number) => (n === 1 ? `${cfg.certificado.horas}h` : `${cfg.certificado.emails[n - 2]?.dias ?? "?"} d`);
  const n = Number(quem);
  const compradores = !r ? [] : quem === "todos" ? r.compradores : r.compradores.filter((c) => c.n === n);
  const maxEnviados = Math.max(1, ...(r?.porEmail.map((x) => x.enviados) ?? [1]));
  return (
    <section id="resultado" className="mb-10 scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-marca-900">Resultado</h2>
        <div className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {OPCOES_PERIODO.filter((o) => o.id !== "personalizado").map((o) => (
            <Link key={o.id} href={`${CAMINHO}?periodo=${o.id}#resultado`} scroll={false} aria-current={p.periodo === o.id ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] transition-colors ${p.periodo === o.id ? "bg-slate-100 font-semibold text-marca-900 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]" : "font-medium text-slate-500 hover:text-marca-900"}`}>
              {o.rotulo}
            </Link>
          ))}
        </div>
      </div>

      {!r ? (
        <div className="mt-4"><Vazio>Não deu para ler os números agora. Tente recarregar a página.</Vazio></div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Numero cor="marca" rotulo="Concluíram sem emitir" valor={r.concluiram.toLocaleString("pt-BR")}
              detalhe={r.concluiram ? `${r.concluiramCompraram} já compraram (${pct(r.concluiramCompraram, r.concluiram)})` : undefined}
              dica={`Pessoas que terminaram um curso gratuito ${p.nome} e não emitiram o certificado na hora. Elas entram na sequência de e-mails.`} />
            <Numero cor="cinza" rotulo="E-mails enviados" valor={r.enviados.toLocaleString("pt-BR")}
              detalhe={`para ${plural(r.pessoas, "pessoa", "pessoas")}`}
              dica={`E-mails da sequência (1º ao 8º) que saíram ${p.nome}. O PDF do certificado não entra aqui${r.pdfEnviados ? ` (${r.pdfEnviados} PDFs mandados)` : ""}.`} />
            <Numero cor="laranja" rotulo="Abriram" valor={r.rastreioAtivo ? pct(r.abertos, r.enviados) : "—"}
              detalhe={r.rastreioAtivo ? `${r.abertos.toLocaleString("pt-BR")} abertos · ${r.clicados.toLocaleString("pt-BR")} clicaram no botão` : "Sem aviso de abertura do Resend"}
              dica="Aberturas e cliques vêm do Resend. Alguns celulares (iPhone) abrem o e-mail sozinhos, então a % de abertura pode sair um pouco acima do real. O clique é mais confiável." />
            <Numero cor="verde" rotulo="Compraram depois do e-mail" valor={r.compraram.toLocaleString("pt-BR")}
              detalhe={r.enviados ? `${pct(r.compraram, r.pessoas)} de quem recebeu` : undefined} href={r.compraram ? `${link({ quem: "todos" })}#quem-comprou` : undefined}
              dica="Pagaram o certificado daquele curso (ou usaram crédito) depois de receber um e-mail. Se recebeu vários, a compra conta só para o último antes de pagar." />
          </div>

          <ul className={`mt-4 divide-y divide-slate-100 sm:hidden ${cartao}`}>
            {r.porEmail.map((x) => {
              const ligado = x.n === 1 ? cfg.certificado.ligado : cfg.certificado.emails[x.n - 2]?.ligado;
              return (
                <li key={x.tipo} className={`px-4 py-3 ${ligado ? "" : "opacity-50"}`}>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-marca-900 text-xs font-bold text-white">{x.n}</span>
                    <span className="font-semibold text-marca-900">{nomeCurto(x.tipo)}</span>
                    <span className="ml-auto text-xs text-slate-500">{ligado ? dias(x.n) : "desligado"}</span>
                  </div>
                  <p className="mt-1 pl-8 text-sm text-slate-600">
                    <strong className="text-marca-900">{x.enviados}</strong> enviados
                    {r.rastreioAtivo && x.enviados > 0 && <> · {pct(x.abertos, x.enviados)} abriram · {pct(x.clicados, x.enviados)} clicaram</>}
                  </p>
                  {(x.compraram > 0 || x.comprouAntes > 0) && (
                    <p className="mt-0.5 pl-8 text-sm">
                      {x.compraram > 0 && (
                        <Link href={`${link({ quem: String(x.n) })}#quem-comprou`} scroll={false} className="font-bold text-green-700 underline decoration-green-300 underline-offset-4">
                          {x.compraram} {x.compraram === 1 ? "comprou" : "compraram"}
                        </Link>
                      )}
                      {x.compraram > 0 && x.comprouAntes > 0 && <span className="text-slate-400"> · </span>}
                      {x.comprouAntes > 0 && <span className="text-slate-500">{x.comprouAntes} não {x.comprouAntes === 1 ? "precisou" : "precisaram"}</span>}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>

          <div className={`mt-4 hidden overflow-x-auto sm:block ${cartao}`}>
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">E-mail</th>
                  <th className="px-3 py-3 font-semibold"><Dica texto="Quando sai, contando da conclusão do curso.">Quando</Dica></th>
                  <th className="px-3 py-3 font-semibold">Enviados</th>
                  <th className="px-3 py-3 font-semibold">Abriram</th>
                  <th className="px-3 py-3 font-semibold">Clicaram</th>
                  <th className="px-3 py-3 font-semibold"><Dica texto="Pagaram o certificado depois deste e-mail (e antes do próximo).">Compraram</Dica></th>
                  <th className="px-3 py-3 font-semibold"><Dica texto="Estava agendado, mas a pessoa comprou antes: o e-mail foi cancelado e não saiu.">Não precisou</Dica></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {r.porEmail.map((x) => {
                  const ligado = x.n === 1 ? cfg.certificado.ligado : cfg.certificado.emails[x.n - 2]?.ligado;
                  return (
                    <tr key={x.tipo} className={ligado ? "" : "text-slate-400"}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-marca-900 text-xs font-bold text-white">{x.n}</span>
                          <a href={`/admin/lembretes/previa?certificado=${x.tipo}`} target="_blank" rel="noopener" className="font-semibold text-marca-900 hover:underline">{nomeCurto(x.tipo)}</a>
                          {!ligado && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">desligado</span>}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-500">{dias(x.n)}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <span className="w-10 font-semibold text-marca-900">{x.enviados}</span>
                          <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 sm:block" aria-hidden>
                            <span className="block h-full rounded-full bg-marca-700" style={{ width: `${(x.enviados / maxEnviados) * 100}%` }} />
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-600">{r.rastreioAtivo && x.enviados ? <>{pct(x.abertos, x.enviados)} <span className="text-xs text-slate-400">({x.abertos})</span></> : "—"}</td>
                      <td className="px-3 py-3 text-slate-600">{r.rastreioAtivo && x.enviados ? <>{pct(x.clicados, x.enviados)} <span className="text-xs text-slate-400">({x.clicados})</span></> : "—"}</td>
                      <td className="px-3 py-3">
                        {x.compraram ? (
                          <Link href={`${link({ quem: String(x.n) })}#quem-comprou`} scroll={false} className="font-bold text-green-700 underline decoration-green-300 underline-offset-4">
                            {x.compraram} <span className="text-xs font-semibold">({pct(x.compraram, x.enviados)})</span>
                          </Link>
                        ) : <span className="text-slate-400">0</span>}
                      </td>
                      <td className="px-3 py-3 text-slate-600">{x.comprouAntes || <span className="text-slate-400">0</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {r.erros > 0 && (
            <p className="mt-2 text-sm text-red-700">
              {plural(r.erros, "e-mail deu erro", "e-mails deram erro")} {p.nome}.{" "}
              <Link href={`${CAMINHO}?sit=erro#historico`} className="font-semibold underline">Ver quais</Link>
            </p>
          )}

          {quem && (
            <div id="quem-comprou" className={`mt-4 scroll-mt-24 p-5 ${cartao}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-marca-900">
                  {quem === "todos" ? "Compraram depois de um e-mail" : `Compraram depois do ${quem}º e-mail`} · {p.titulo.toLowerCase()}
                </h3>
                <Link href={`${link()}#resultado`} scroll={false} className="text-sm font-semibold text-slate-500 hover:text-marca-900">Fechar ✕</Link>
              </div>
              {!compradores.length ? (
                <p className="mt-2 text-sm text-slate-500">Ninguém.</p>
              ) : (
                <Recolhivel total={compradores.length} className="mt-3">
                  <ul className="divide-y divide-slate-100 text-sm"><Itens>
                    {compradores.map((c) => (
                      <li key={`${c.email}-${c.curso}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span>
                          <Link href={ficha(c.email)} className="font-semibold text-marca-900 underline decoration-laranja-500 underline-offset-4">{c.nome ?? c.email}</Link>
                          <span className="text-slate-500"> · {c.curso}</span>
                        </span>
                        <span className="text-xs text-slate-500">recebeu o {c.n}º {quandoFoi(c.emailEm)} · comprou {quandoFoi(c.pagoEm)}</span>
                      </li>
                    ))}
                  </Itens></ul>
                </Recolhivel>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* ---------- 3) Sequência (configuração) ---------- */

/** O que cada e-mail mostra (os textos estão em src/lib/email.ts, emailSequenciaCertificado). */
const EXPLICA: Record<number, string> = {
  1: "Parabéns e o certificado com o nome da pessoa (sem preço), com o botão Emitir meu certificado.",
  2: "Para que serve: currículo, LinkedIn, processos seletivos, entrevista e horas complementares.",
  3: "Prévia do certificado com o nome, a carga horária e o código de validação.",
  4: "Onde usar o certificado (5 dicas). Com depoimentos ativos em Loja virtual > Depoimentos, mostra até 2.",
  5: "Desconto só para a pessoa, com a data até quando vale. Sem desconto ligado: Pix, cartão e boleto.",
  6: "Lembra que o desconto continua ativo, com o certificado e o nome da pessoa.",
  7: "Selo FALTAM 5 DIAS + desconto, com a data em que o curso sai da conta. Só sai com o prazo ligado.",
  8: "Selo ÚLTIMO AVISO + desconto: faltam 2 dias. Só sai com o prazo ligado.",
};

function ConfigCertificado({ cfg, erro, aberto }: { cfg: ConfigLembretes; erro?: string; aberto: boolean }) {
  const c = cfg.certificado;
  const caixinha = (nome: string, ligado: boolean, rotulo = "Ligado") => (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-marca-900">
      <input type="checkbox" name={nome} defaultChecked={ligado} className="h-4 w-4 accent-marca-900" />
      {rotulo}
    </label>
  );
  const linha = (n: number, tipo: TipoEmailCertificado, ligado: boolean, tempo: React.ReactNode, cor = "") => (
    <li key={tipo} className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 ${cor}`}>
      <span className="flex min-w-[220px] flex-1 items-center gap-2">
        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-marca-900 text-xs font-bold text-white">{n}</span>
        <Dica texto={EXPLICA[n]}><span className="font-semibold text-marca-900">{nomeCurto(tipo)}</span></Dica>
      </span>
      <span className="flex items-center gap-2 text-sm text-slate-600">{tempo}</span>
      {caixinha(n === 1 ? "cLigado" : `e${n}Ligado`, ligado)}
      <a href={`/admin/lembretes/previa?certificado=${tipo}`} target="_blank" rel="noopener" className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-marca-900 hover:border-marca-900">
        Ver e-mail
      </a>
    </li>
  );
  const resumo = [`${c.ligado ? "" : "✕ "}${c.horas}h`, ...c.emails.map((e) => `${e.ligado ? "" : "✕ "}${e.dias}d`)];
  return (
    <details id="certificado" open={aberto} className={`group mb-10 scroll-mt-24 ${cartao}`}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-5 sm:p-6 [&::-webkit-details-marker]:hidden">
        <h2 className="text-lg font-bold text-marca-900">Sequência e regras</h2>
        <span className="flex flex-wrap gap-1">
          {resumo.map((t, i) => (
            <span key={i} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${t.startsWith("✕") ? "bg-slate-100 text-slate-400 line-through" : "bg-marca-50 text-marca-900"}`}>
              {i + 1}º {t.replace("✕ ", "")}
            </span>
          ))}
        </span>
        <span className="ml-auto rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-marca-900 group-open:hidden">Editar ▾</span>
        <span className="ml-auto hidden rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-marca-900 group-open:inline">Fechar ▴</span>
      </summary>

      <form action={salvarEmailsCertificado} className="space-y-5 border-t border-slate-100 p-5 sm:p-6">
        <div>
          <p className="mb-2 text-sm text-slate-600">
            Para quem concluiu um curso gratuito e não emitiu. <strong>Comprou: os que faltam são cancelados.</strong>
          </p>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
            {linha(1, "comprar", c.ligado, <>
              <input name="cHoras" type="number" min={1} max={72} defaultValue={c.horas} className={campoNum} aria-label="Horas depois de concluir" />
              <span>h depois</span>
            </>)}
            {SEQUENCIA_CERTIFICADO.slice(1).map((tipo, i) => {
              const n = i + 2;
              const e = c.emails[i];
              return linha(n, tipo, e.ligado, <>
                <span>dia</span>
                <input name={`e${n}Dias`} type="number" min={1} max={n >= 7 ? PRAZO_DIAS - 1 : 60} defaultValue={e.dias} className={campoNum} aria-label={`Dias depois de concluir (${n}º e-mail)`} />
              </>, n >= 7 ? "bg-red-50/40" : n >= 5 ? "bg-green-50/40" : "");
            })}
          </ul>
          {erro === "horas" && <p className="mt-2 text-sm text-red-700">Informe de 1 a 72 horas no 1º e-mail.</p>}
          {erro === "diasCert" && <p className="mt-2 text-sm text-red-700">Informe os dias um depois do outro (de 1 a 60), e o 7º e o 8º antes do 30º dia.</p>}
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-green-200 bg-green-50/50 p-4">
            <Dica texto="Quem recebeu o 5º e-mail paga o Certificado Individual por este preço até o curso sair da conta. Entra sozinho, sem cupom. Pacotes não mudam.">
              <p className="font-semibold text-marca-900">Desconto do 5º ao 8º</p>
            </Dica>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
              {caixinha("descontoLigado", c.desconto.ligado)}
              <span>R$</span>
              <input name="descontoPreco" inputMode="decimal" defaultValue={(c.desconto.precoCentavos / 100).toFixed(2).replace(".", ",")} className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-center text-marca-900" aria-label="Preço com desconto" />
            </div>
            {erro === "desconto" && <p className="mt-2 text-sm text-red-700">Preço de pelo menos R$ 5,00 e menor que o do Certificado Individual.</p>}
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <Dica texto={`Concluiu um curso gratuito e não pagou o certificado: fica com o curso por ${PRAZO_DIAS} dias. Depois, na próxima rodada, o curso sai da conta e o progresso é apagado. Pix ou boleto gerado nos últimos 4 dias ganha uns dias a mais. Está nos Termos de uso (item 5).`}>
              <p className="font-semibold text-marca-900">Prazo de {PRAZO_DIAS} dias</p>
            </Dica>
            <div className="mt-2 text-sm text-slate-600">
              {caixinha("prazoLigado", c.prazo.ligado)}
              {c.prazo.inicio && <p className="mt-1 text-xs text-slate-500">Vale desde {dataCurta(c.prazo.inicio)}</p>}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <Dica texto="Na hora em que o certificado é emitido, a pessoa recebe o PDF anexo, o link para baixar de novo e o link de validação. Vale para todos os certificados.">
              <p className="font-semibold text-marca-900">Certificado em PDF</p>
            </Dica>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {caixinha("cEntrega", c.entrega, "Mandar ao emitir")}
              <a href="/admin/lembretes/previa?certificado=entrega" target="_blank" rel="noopener" className="rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-marca-900 hover:border-marca-900">Ver e-mail</a>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button className="rounded-full bg-marca-900 px-6 py-3 font-bold text-white hover:bg-marca-700">Salvar</button>
          <button formAction={testeCertificado} formNoValidate className="rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold text-marca-900 hover:border-marca-900">
            Mandar os 9 para o meu e-mail
          </button>
        </div>
      </form>
    </details>
  );
}

/* ---------- 4) Histórico ---------- */

const SITUACAO: Record<SituacaoEmail, { texto: string; cor: string; dica: string }> = {
  vai_sair: { texto: "vai sair", cor: "bg-blue-100 text-blue-800", dica: "Guardado no Resend: sai sozinho no horário mostrado." },
  enviado: { texto: "enviado", cor: "bg-slate-100 text-slate-700", dica: "O e-mail saiu." },
  comprou_antes: { texto: "não precisou", cor: "bg-green-100 text-green-800", dica: "A pessoa comprou antes do horário: o e-mail foi cancelado." },
  nao_mandado: { texto: "não mandado", cor: "bg-slate-100 text-slate-500", dica: "Não foi mandado." },
  erro: { texto: "erro", cor: "bg-red-100 text-red-700", dica: "Deu erro ao enviar." },
  preparando: { texto: "preparando", cor: "bg-slate-100 text-slate-600", dica: "O site está preparando este e-mail." },
};

function Historico({ lista, q, situacao }: { lista: LinhaHistorico[]; q: Busca; situacao: FiltroSituacao }) {
  const filtrando = Boolean(q.tipo || situacao || q.busca);
  const select = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-marca-900";
  return (
    <section id="historico" className="scroll-mt-24">
      <h2 className="text-lg font-bold text-marca-900">Histórico</h2>
      <form action={`${CAMINHO}#historico`} className="mt-3 flex flex-wrap items-center gap-2">
        {q.periodo && <input type="hidden" name="periodo" value={q.periodo} />}
        <input name="busca" defaultValue={q.busca ?? ""} placeholder="Nome ou e-mail" className={`${select} min-w-[200px] flex-1`} />
        <select name="tipo" defaultValue={q.tipo ?? ""} className={select} aria-label="Qual e-mail">
          <option value="">Todos os e-mails</option>
          {SEQUENCIA_CERTIFICADO.map((t) => <option key={t} value={t}>{NOME_EMAIL_CERTIFICADO[t]}</option>)}
          <option value="entrega">Certificado em PDF</option>
        </select>
        <select name="sit" defaultValue={situacao} className={select} aria-label="Situação">
          <option value="">Qualquer situação</option>
          <option value="vai_sair">Vai sair</option>
          <option value="enviado">Enviado</option>
          <option value="comprou_antes">Não precisou (comprou antes)</option>
          <option value="erro">Erro</option>
        </select>
        <button className="rounded-full bg-marca-900 px-4 py-2 text-sm font-bold text-white hover:bg-marca-700">Filtrar</button>
        {filtrando && <Link href={`${CAMINHO}${q.periodo ? `?periodo=${q.periodo}` : ""}#historico`} className="text-sm font-semibold text-slate-500 hover:text-marca-900">Limpar</Link>}
      </form>

      {!lista.length ? (
        <div className="mt-4"><Vazio>{filtrando ? "Nenhum e-mail com esse filtro." : "Nenhum e-mail do certificado ainda."}</Vazio></div>
      ) : (
        <Recolhivel total={lista.length} className="mt-4">
          <ul className={`divide-y divide-slate-100 sm:hidden ${cartao}`}><Itens>
            {lista.map((r) => {
              const st = SITUACAO[r.situacao];
              return (
                <li key={r.id} className="px-4 py-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={ficha(r.email)} className="font-semibold text-marca-900 underline decoration-laranja-500 underline-offset-4">{r.nome ?? r.email}</Link>
                    <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cor}`}>{st.texto}</span>
                  </div>
                  <p className="mt-0.5 text-slate-600">{NOME_EMAIL_CERTIFICADO[r.tipo]} · {r.cursoNome ?? r.cursoId.split("~")[0]}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {dataHora(r.agendadoPara ?? r.criadoEm)}
                    {r.situacao === "enviado" && <> · {r.clicou ? "clicou" : r.abriu ? "abriu" : "não abriu"}</>}
                    {r.comprouEm && <span className="font-semibold text-green-700"> · ✓ comprou</span>}
                  </p>
                </li>
              );
            })}
          </Itens></ul>
          <div className={`hidden overflow-x-auto sm:block ${cartao}`}>
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Quando</th>
                  <th className="px-4 py-3 font-semibold">Pessoa</th>
                  <th className="px-4 py-3 font-semibold">Curso</th>
                  <th className="px-4 py-3 font-semibold">E-mail</th>
                  <th className="px-4 py-3 font-semibold">Situação</th>
                  <th className="px-4 py-3 font-semibold">Abriu</th>
                  <th className="px-4 py-3 font-semibold">Comprou</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100"><Itens>
                {lista.map((r) => {
                  const st = SITUACAO[r.situacao];
                  const enviado = r.situacao === "enviado";
                  return (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-500">{dataHora(r.agendadoPara ?? r.criadoEm)}</td>
                      <td className="px-4 py-3">
                        <Link href={ficha(r.email)} className="text-marca-900 underline decoration-laranja-500 underline-offset-4">{r.nome ?? r.email}</Link>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{r.cursoNome ?? r.cursoId.split("~")[0]}</td>
                      <td className="px-4 py-3 text-slate-600">{NOME_EMAIL_CERTIFICADO[r.tipo]}</td>
                      <td className="px-4 py-3">
                        <Dica texto={r.detalhe ?? st.dica}><span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${st.cor}`}>{st.texto}</span></Dica>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {!enviado ? <span className="text-slate-300">—</span>
                          : r.clicou ? <span className="font-semibold text-green-700">clicou</span>
                          : r.abriu ? <span className="font-semibold text-marca-700">abriu</span>
                          : <span className="text-slate-400">não abriu</span>}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {r.tipo === "entrega" ? <span className="text-slate-300">—</span>
                          : r.comprouEm ? <Dica texto={`Pagou em ${dataHora(r.comprouEm)}`}><span className="font-semibold text-green-700">✓ sim</span></Dica>
                          : <span className="text-slate-400">ainda não</span>}
                      </td>
                    </tr>
                  );
                })}
              </Itens></tbody>
            </table>
          </div>
        </Recolhivel>
      )}
    </section>
  );
}

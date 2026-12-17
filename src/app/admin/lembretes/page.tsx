import { diaBR } from "@/lib/dias";
import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { ultimaAtividadePorAluno } from "@/lib/dados";
import { emailConfigurado } from "@/lib/email";
import {
  descadastrados, etapaPara, faltaSqlTipos, linkComecar, linkContinuar, listarLembretes, listasDoPainel, NOME_TIPO, obterConfigLembretes, ultimaRodada,
  type AlunoParado, type ConfigLembretes, type PessoaCertificada, type PessoaSemAula, type RegistroLembrete, type TipoLembrete, type UltimaRodada,
} from "@/lib/lembretes";
import { AvisoSql, Titulo, Vazio } from "@/components/admin/Blocos";
import { Dica } from "@/components/admin/Dica";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import { cortarLista, quantosMostrar, VerMais } from "@/components/admin/ListaCurta";
import { emailsDeLembrete } from "@/lib/dados/emails";
import { analisarLembretes, ResultadoLembretes, temaLembrete, TEMAS_LEMBRETE } from "./Resultado";
import { rodarAgora, salvarLembretes, testeNunca, testeParado, testeProximo } from "./acoes";

/**
 * Lembretes de estudo. Mesmo layout de Mensagens > E-mails do certificado (pedido do dono em 2026-12-15):
 * 1) Agora (ligado, próxima rodada, quem precisa de lembrete, última rodada e Rodar agora);
 * 2) Resultado no período e "Voltaram hoje"; 3) Sequência e regras (recolhida);
 * 4) Pessoas para chamar (parou / nunca começou, com WhatsApp); 5) Histórico dos lembretes com filtros.
 */
export const metadata: Metadata = { title: "Lembretes de estudo" };
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Busca = {
  salvo?: string; erro?: string; teste?: string; erroTeste?: string; rodou?: string; periodo?: string; de?: string; ate?: string; quem?: string;
  lista?: string; busca?: string; mais?: string; config?: string; tipo?: string; etapa?: string; sit?: string; hbusca?: string;
};
type Props = { searchParams: Promise<Busca> };

const CAMINHO = "/admin/lembretes";
const fuso = { timeZone: "America/Sao_Paulo" } as const;
const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { ...fuso, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const dataCurta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", fuso);
/** Dia (AAAA-MM-DD) no horário de Belém. */
const diaBelem = (d: string | number) => diaBR(d);
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Belem", hour: "2-digit", minute: "2-digit" });
const diaSP = (d: Date) => d.toLocaleDateString("sv-SE", fuso);
function quandoFoi(iso: string) {
  const d = new Date(iso);
  const dia = diaSP(d);
  const nome = dia === diaSP(new Date()) ? "hoje" : dia === diaSP(new Date(Date.now() - 86_400_000)) ? "ontem"
    : dia === diaSP(new Date(Date.now() + 86_400_000)) ? "amanhã" : d.toLocaleDateString("pt-BR", { ...fuso, day: "2-digit", month: "2-digit" });
  return `${nome} às ${d.toLocaleTimeString("pt-BR", { ...fuso, hour: "2-digit", minute: "2-digit" })}`;
}
/** Próxima rodada automática: 10h de Brasília (cron 13h UTC). */
function proximaRodada(agora = new Date()) {
  const t = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate(), 13));
  if (t <= agora) t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString();
}
const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
const campoNum = "w-16 rounded-lg border border-slate-300 px-2 py-1.5 text-center text-marca-900";
const ficha = (email: string) => `/admin/alunos/ficha?email=${encodeURIComponent(email)}`;
const cartao = "rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]";

export default async function Lembretes({ searchParams }: Props) {
  await exigirAdmin("alunos");
  const q = await searchParams;
  const cfg = await obterConfigLembretes();
  const vazio = { parados: [] as AlunoParado[], nunca: [] as PessoaSemAula[], certificados: [] as PessoaCertificada[] };
  const [listas, historico, sairam, atividade, rodada, faltaTipo, emailsLembrete] = await Promise.all([
    listasDoPainel(cfg).catch(() => vazio),
    listarLembretes(120),
    descadastrados().catch(() => new Set<string>()),
    ultimaAtividadePorAluno().catch(() => new Map<string, string>()),
    ultimaRodada().catch(() => null),
    faltaSqlTipos(),
    emailsDeLembrete(new Date(Date.now() - 40 * 86400_000).toISOString()),
  ]);
  const { parados, nunca, certificados } = listas;
  const enviados = historico.lista.filter((h) => h.status === "enviado");
  const voltou = (h: RegistroLembrete) => {
    const a = atividade.get(h.email);
    return Boolean(a && new Date(a).getTime() > new Date(h.enviadoEm).getTime());
  };
  // Voltaram HOJE: foram lembrados (30 dias) e a última aula estudada é de hoje (horário de Belém), depois do e-mail.
  const inicio30 = Date.now() - 30 * 86_400_000;
  const hoje = diaBelem(Date.now());
  const voltaramHoje: { email: string; nome: string | null; quando: string; lembrete: RegistroLembrete }[] = [];
  for (const h of enviados) {
    if (new Date(h.enviadoEm).getTime() < inicio30) continue;
    const a = atividade.get(h.email);
    if (!a || diaBelem(a) !== hoje || !voltou(h) || voltaramHoje.some((v) => v.email === h.email)) continue;
    voltaramHoje.push({ email: h.email, nome: h.nome, quando: a, lembrete: h });
  }
  voltaramHoje.sort((x, y) => y.quando.localeCompare(x.quando));
  const ultimoDoPar = new Map<string, RegistroLembrete>();
  for (const h of enviados) if (!ultimoDoPar.has(`${h.tipo}|${h.email}|${h.cursoId}`)) ultimoDoPar.set(`${h.tipo}|${h.email}|${h.cursoId}`, h);
  const enviadoDesta = (tipo: TipoLembrete, email: string, cursoId: string, ref: string) => {
    const u = ultimoDoPar.get(`${tipo}|${email}|${cursoId}`);
    return u && new Date(u.ultimaAtividade).getTime() === new Date(ref).getTime() ? u : null;
  };
  const analise = analisarLembretes(historico.lista, atividade, emailsLembrete.lista);

  return (
    <>
      <Titulo>Lembretes de estudo</Titulo>

      {historico.tabelaFaltando && <AvisoSql arquivo="lembretes-estudo.sql" />}
      {!historico.tabelaFaltando && faltaTipo && <AvisoSql arquivo="lembretes-novos-alunos.sql" />}
      {!emailConfigurado && <Aviso cor="vermelho">O Resend não está configurado na Vercel (RESEND_API_KEY): nenhum e-mail pode sair.</Aviso>}
      {!process.env.CRON_SECRET && <Aviso cor="vermelho">Falta CRON_SECRET na Vercel: o envio automático das 10h não acontece (o botão Rodar agora funciona).</Aviso>}
      {q.salvo && <Aviso cor="verde">Configuração salva.</Aviso>}
      {q.teste && <Aviso cor="verde">Mandamos os modelos para <strong>{q.teste}</strong>. Confira a caixa de entrada (e o spam).</Aviso>}
      {q.erroTeste && <Aviso cor="vermelho">Não deu para mandar o teste: {q.erroTeste}</Aviso>}

      <Agora cfg={cfg} rodada={rodada} parados={new Set(parados.map((p) => p.email)).size} nunca={new Set(nunca.map((p) => p.email)).size} certificados={certificados.filter((p) => etapaPara(p.dias, cfg, "proximo") > 0).length} sairam={sairam.size} rodou={Boolean(q.rodou)} />

      <ResultadoLembretes
        historico={historico.lista} atividade={atividade} emails={emailsLembrete.lista} rastreioAtivo={emailsLembrete.rastreioAtivo} cfg={cfg}
        q={{ periodo: q.periodo, de: q.de, ate: q.ate, quem: q.quem }} voltaramHoje={voltaramHoje.length}
      />

      <VoltaramHoje lista={voltaramHoje} />

      <Config cfg={cfg} erro={q.erro} aberto={Boolean(q.config || q.erro || q.salvo || q.teste || q.erroTeste)} />

      <Pessoas q={q} cfg={cfg} parados={parados} nunca={nunca} sairam={sairam} enviadoDesta={enviadoDesta} />

      <Historico q={q} lista={historico.lista} analise={analise} atividade={atividade} />
    </>
  );
}

function Aviso({ cor, children }: { cor: "verde" | "vermelho"; children: React.ReactNode }) {
  const c = cor === "verde" ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-800";
  return <p className={`mb-5 rounded-2xl border p-4 text-sm ${c}`}>{children}</p>;
}

/* ---------- 1) Agora ---------- */

function Agora({ cfg, rodada, parados, nunca, certificados, sairam, rodou }: {
  cfg: ConfigLembretes; rodada: UltimaRodada | null; parados: number; nunca: number; certificados: number; sairam: number; rodou: boolean;
}) {
  const ligado = cfg.ligado || cfg.nuncaComecou.ligado || cfg.proximoCurso.ligado;
  const problema = Boolean(rodada?.erroGeral || rodada?.erros);
  const numero = (valor: number, rotulo: string, href: string, dica: string) => (
    <Dica texto={dica} temLink>
      <Link href={href} scroll={false} className="block rounded-xl bg-white px-3 py-2 hover:shadow-sm">
        <span className="block text-xl font-bold text-marca-900">{valor.toLocaleString("pt-BR")}</span>
        <span className="block text-xs text-slate-500">{rotulo}</span>
      </Link>
    </Dica>
  );
  return (
    <section id="rodada" className={`mb-8 scroll-mt-24 p-5 sm:p-6 ${cartao}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className={`rounded-full px-3 py-1 text-sm font-bold ${ligado ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"}`}>
          {ligado ? "● Ligado" : "○ Desligado"}
        </span>
        {ligado ? (
          <Dica texto="Os lembretes ligados saem sozinhos todo dia às 10h (horário de Brasília).">
            <span className="text-sm text-slate-600">Próxima rodada: <strong className="text-marca-900">{quandoFoi(proximaRodada())}</strong></span>
          </Dica>
        ) : (
          <span className="text-sm text-slate-600">Ligue em Sequência e regras, abaixo.</span>
        )}
        {ligado && (
          <form action={rodarAgora} className="ml-auto">
            <Dica texto="Manda agora os lembretes de hoje, sem esperar as 10h. Quem já recebeu não recebe de novo." temLink>
              <button className="rounded-full bg-laranja-500 px-4 py-2 text-sm font-bold text-marca-900 hover:bg-laranja-400">Rodar agora</button>
            </Dica>
          </form>
        )}
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Precisam de lembrete</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {numero(parados, "pararam no meio", `${CAMINHO}?lista=parados#pessoas`, `Curso começado e não concluído, há ${cfg.dias[0]} dias ou mais sem estudar.`)}
            {numero(nunca, "nunca começaram", `${CAMINHO}?lista=nunca#pessoas`, "Se matricularam pelo site, mas ainda não abriram nenhuma aula do curso.")}
            {numero(certificados, "emitiram certificado", `${CAMINHO}?config=1#config`, `Emitiram o certificado e estão na sequência Próximo curso (dias ${cfg.proximoCurso.dias.join(", ")}). Param se a pessoa se matricular ou estudar outro curso.`)}
            <Dica texto="Clicaram no link do fim do e-mail para não receber mais lembretes. O site respeita (LGPD).">
              <span className="block rounded-xl bg-white px-3 py-2">
                <span className="block text-xl font-bold text-slate-500">{sairam.toLocaleString("pt-BR")}</span>
                <span className="block text-xs text-slate-500">não querem</span>
              </span>
            </Dica>
          </div>
        </div>

        <div className={`rounded-xl p-4 ${problema ? "bg-red-50 text-red-900" : rodou ? "bg-green-50 text-green-900" : "bg-slate-50 text-slate-700"}`}>
          <p className="text-xs font-semibold uppercase tracking-wider opacity-70">
            Última rodada {rodada && `· ${rodada.origem === "painel" ? "pelo botão" : "automática"}`}
          </p>
          {rodada ? (
            <>
              <p className="mt-1">
                <strong>{quandoFoi(rodada.quando)}</strong>:{" "}
                {rodada.erroGeral ? "deu erro." : rodada.enviados ? <>mandou <strong>{plural(rodada.enviados, "e-mail", "e-mails")}</strong>.</> : "ninguém precisava de lembrete."}
              </p>
              <ul className="mt-1 space-y-0.5 text-sm opacity-90">
                {rodada.erros > 0 && <li className="font-semibold">{plural(rodada.erros, "e-mail deu erro", "e-mails deram erro")}. Veja no Histórico, filtro “Erro”.</li>}
                {rodada.pulados.map((p) => <li key={p}>{p}</li>)}
              </ul>
              {rodada.erroGeral && <p className="mt-1 break-words font-mono text-xs">{rodada.erroGeral}</p>}
              {rodada.detalhes.map((d) => <p key={d} className="mt-1 break-words font-mono text-xs text-red-700">{d}</p>)}
            </>
          ) : (
            <p className="mt-1 text-sm">Ainda não rodou.</p>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------- 2b) Voltaram hoje ---------- */

function VoltaramHoje({ lista }: { lista: { email: string; nome: string | null; quando: string; lembrete: RegistroLembrete }[] }) {
  if (!lista.length) return null;
  return (
    <section id="voltaram-hoje" className="-mt-4 mb-10 scroll-mt-24 rounded-2xl border border-green-200 bg-green-50 p-5">
      <p className="font-bold text-green-900">Voltaram a estudar hoje <span className="font-normal text-green-700">({lista.length})</span></p>
      <Recolhivel total={lista.length} mostrar={5} className="mt-3">
        <ul className="divide-y divide-green-100 overflow-hidden rounded-xl bg-white text-sm">
          <Itens>
            {lista.map((v) => (
              <li key={v.email} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5">
                <span>
                  <Link href={ficha(v.email)} className="font-medium text-marca-900 underline decoration-laranja-500 underline-offset-4">{v.nome ?? v.email}</Link>
                  <span className="block text-xs text-slate-500">{v.lembrete.cursoNome} · recebeu o {v.lembrete.etapa}º em {dataCurta(v.lembrete.enviadoEm)}</span>
                </span>
                <span className="whitespace-nowrap rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-800">estudou às {hora(v.quando)}</span>
              </li>
            ))}
          </Itens>
        </ul>
      </Recolhivel>
    </section>
  );
}

/* ---------- 3) Sequência e regras ---------- */

function Grupo({ tipo, titulo, dica, ligado, nomeLigado, prefixo, dias, rotuloDias, nomeMensagem, mensagem, variaveis }: {
  tipo: TipoLembrete; titulo: string; dica: string; ligado: boolean; nomeLigado: string; prefixo: string; dias: number[];
  rotuloDias: string; nomeMensagem?: string; mensagem?: string; variaveis?: string;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <div className="flex flex-wrap items-center gap-3 bg-slate-50 px-4 py-3">
        <Dica texto={dica}><span className="font-bold text-marca-900">{titulo}</span></Dica>
        <span className="text-xs text-slate-500">(dias {rotuloDias})</span>
        <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-marca-900">
          <input type="checkbox" name={nomeLigado} defaultChecked={ligado} className="h-4 w-4 accent-marca-900" /> Ligado
        </label>
      </div>
      <ul className="divide-y divide-slate-100">
        {dias.map((d, i) => (
          <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
            <span className="flex min-w-[200px] flex-1 items-center gap-2">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-marca-900 text-xs font-bold text-white">{i + 1}</span>
              <span className="font-semibold text-marca-900">{temaLembrete(tipo, i + 1)}</span>
            </span>
            <span className="flex items-center gap-2 text-sm text-slate-600">
              <span>dia</span>
              <input name={`${prefixo}${i + 1}`} type="number" min={1} max={120} defaultValue={d} className={campoNum} aria-label={`Dias do ${i + 1}º e-mail`} />
            </span>
            <a href={`/admin/lembretes/previa?tipo=${tipo}&etapa=${i + 1}`} target="_blank" rel="noopener" className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-marca-900 hover:border-marca-900">
              Ver e-mail
            </a>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 px-4 py-3">
        <button formAction={tipo === "nunca" ? testeNunca : tipo === "proximo" ? testeProximo : testeParado} formNoValidate className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-marca-900 hover:border-marca-900">
          Mandar os {dias.length} para o meu e-mail
        </button>
        {nomeMensagem && (
          <details className="w-full text-sm">
            <summary className="cursor-pointer font-semibold text-marca-700">Mensagem pronta do WhatsApp</summary>
            <span className="mt-2 block text-xs text-slate-500">O site troca {variaveis} pelos dados da pessoa.</span>
            <textarea name={nomeMensagem} rows={6} defaultValue={mensagem} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-marca-900" />
          </details>
        )}
      </div>
    </div>
  );
}

function Config({ cfg, erro, aberto }: { cfg: ConfigLembretes; erro?: string; aberto: boolean }) {
  const chips = (rotulo: string, ligado: boolean, dias: number[]) => (
    <span className={`flex flex-wrap items-center gap-1 ${ligado ? "" : "opacity-50"}`}>
      <span className="mr-1 text-xs font-semibold text-slate-500">{rotulo}{ligado ? "" : " (desligado)"}</span>
      {dias.map((d, i) => <span key={i} className="rounded-full bg-marca-50 px-2 py-0.5 text-[11px] font-semibold text-marca-900">{i + 1}º {d}d</span>)}
    </span>
  );
  return (
    <details id="config" open={aberto} className={`group mb-10 scroll-mt-24 ${cartao}`}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-5 sm:p-6 [&::-webkit-details-marker]:hidden">
        <h2 className="text-lg font-bold text-marca-900">Sequência e regras</h2>
        <span className="flex flex-col gap-1">
          {chips("Parou", cfg.ligado, cfg.dias)}
          {chips("Nunca começou", cfg.nuncaComecou.ligado, cfg.nuncaComecou.dias)}
          {chips("Próximo curso", cfg.proximoCurso.ligado, cfg.proximoCurso.dias)}
        </span>
        <span className="ml-auto rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-marca-900 group-open:hidden">Editar ▾</span>
        <span className="ml-auto hidden rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-marca-900 group-open:inline">Fechar ▴</span>
      </summary>
      <form action={salvarLembretes} className="space-y-5 border-t border-slate-100 p-5 sm:p-6">
        {erro === "dias" && <p className="text-sm text-red-700">Os dias de cada grupo precisam ser crescentes (ex.: 1, 3, 5, 7, 9 e 25).</p>}
        <Grupo
          tipo="parado" titulo="Parou no meio do curso"
          dica="Começou, não terminou e ficou sem estudar. Cada e-mail tem um motivo novo, a barra de progresso e a próxima aula; o botão leva direto para ela. Voltou a estudar: os e-mails param, e recomeçam se parar de novo (o 1º não se repete em menos de 7 dias)."
          ligado={cfg.ligado} nomeLigado="ligado" prefixo="d" dias={cfg.dias} rotuloDias="sem estudar"
          nomeMensagem="mensagemWhatsapp" mensagem={cfg.mensagemWhatsapp} variaveis="{nome}, {curso}, {progresso}, {dias} e {link}"
        />
        <Grupo
          tipo="nunca" titulo="Matriculou e nunca começou"
          dica="Fez a matrícula (paga ou gratuita), mas não abriu nenhuma aula. Param assim que a pessoa abre a 1ª aula; o botão leva direto para ela. Quem não abriu nenhum dos 4 primeiros pula para o último."
          ligado={cfg.nuncaComecou.ligado} nomeLigado="nLigado" prefixo="n" dias={cfg.nuncaComecou.dias} rotuloDias="depois da matrícula"
          nomeMensagem="nMensagem" mensagem={cfg.nuncaComecou.mensagemWhatsapp} variaveis="{nome}, {curso}, {dias} e {link}"
        />
        <Grupo
          tipo="proximo" titulo="Emitiu o certificado: próximo curso"
          dica="Concluiu e emitiu o certificado (comprou, ou fez curso pago). Cada e-mail indica 3 cursos diferentes da mesma área, nunca um que a pessoa já tem. Param sozinhos se ela se matricular ou estudar outro curso; se emitir outro certificado, a sequência recomeça pelo mais novo."
          ligado={cfg.proximoCurso.ligado} nomeLigado="pLigado" prefixo="p" dias={cfg.proximoCurso.dias} rotuloDias="depois de emitir"
        />
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <Dica texto="Evita mandar e-mail para quem sumiu há meses. Essas pessoas continuam na lista para chamar no WhatsApp.">
            <span className="font-semibold text-marca-900">Não mandar para quem está assim há mais de</span>
          </Dica>
          <span className="mt-2 flex items-center gap-2 text-sm text-slate-600"><input name="limite" type="number" min={1} max={365} defaultValue={cfg.limiteDias} className={campoNum} aria-label="Limite de dias" /> dias</span>
          {erro === "limite" && <span className="mt-1 block text-sm text-red-700">Precisa ser igual ou maior que o dia do último lembrete.</span>}
        </div>
        <button className="rounded-full bg-marca-900 px-6 py-3 font-bold text-white hover:bg-marca-700">Salvar</button>
      </form>
    </details>
  );
}

/* ---------- 4) Pessoas para chamar ---------- */

type LinhaPessoa = {
  chave: string; email: string; nome: string | null; curso: string; detalhe: React.ReactNode; dias: number; rotuloDias: string;
  situacao: React.ReactNode; whatsapp: string | null;
};

function Pessoas({ q, cfg, parados, nunca, sairam, enviadoDesta }: {
  q: Busca; cfg: ConfigLembretes; parados: AlunoParado[]; nunca: PessoaSemAula[]; sairam: Set<string>;
  enviadoDesta: (tipo: TipoLembrete, email: string, cursoId: string, ref: string) => RegistroLembrete | null;
}) {
  const lista = q.lista === "nunca" ? "nunca" : "parados";
  const busca = (q.busca ?? "").trim().toLowerCase();
  const filtra = <T extends { email: string; nome: string | null; cursoNome: string }>(l: T[]) =>
    busca ? l.filter((p) => p.email.includes(busca) || (p.nome ?? "").toLowerCase().includes(busca) || p.cursoNome.toLowerCase().includes(busca)) : l;
  const linhas: LinhaPessoa[] = lista === "parados"
    ? filtra(parados).map((p) => ({
        chave: `${p.email}|${p.cursoId}`, email: p.email, nome: p.nome, curso: p.cursoNome,
        detalhe: <Progresso pct={p.pct} feitas={p.feitas} total={p.total} />, dias: p.diasParado, rotuloDias: "sem estudar",
        situacao: <SituacaoEmail tipo="parado" dias={p.diasParado} cfg={cfg} enviado={enviadoDesta("parado", p.email, p.cursoId, p.ultimaAtividade)} saiu={sairam.has(p.email)} />,
        whatsapp: p.telefone ? linkWhatsapp(p.telefone, cfg.mensagemWhatsapp, { nome: p.nome, curso: p.cursoNome, progresso: `${p.pct}%`, dias: p.diasParado, link: linkContinuar(p.cursoSlug) }) : null,
      }))
    : filtra(nunca).map((p) => ({
        chave: `${p.email}|${p.cursoId}`, email: p.email, nome: p.nome, curso: p.cursoNome,
        detalhe: <span className="text-xs text-slate-500">matriculado em {dataCurta(p.desde)}</span>, dias: p.dias, rotuloDias: "desde a matrícula",
        situacao: <SituacaoEmail tipo="nunca" dias={p.dias} cfg={cfg} enviado={enviadoDesta("nunca", p.email, p.cursoId, p.desde)} saiu={sairam.has(p.email)} />,
        whatsapp: p.telefone ? linkWhatsapp(p.telefone, cfg.nuncaComecou.mensagemWhatsapp, { nome: p.nome, curso: p.cursoNome, progresso: "0%", dias: p.dias, link: linkComecar(p.cursoSlug) }) : null,
      }));
  const mostrar = cortarLista(linhas, quantosMostrar(q, "mais"));
  const aba = (id: "parados" | "nunca", rotulo: string, total: number) => (
    <Link href={`${CAMINHO}?lista=${id}#pessoas`} scroll={false} aria-current={lista === id ? "page" : undefined}
      className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] ${lista === id ? "bg-slate-100 font-semibold text-marca-900 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]" : "font-medium text-slate-500 hover:text-marca-900"}`}>
      {rotulo} ({total.toLocaleString("pt-BR")})
    </Link>
  );
  const whats = (l: LinhaPessoa) => l.whatsapp ? (
    <a href={l.whatsapp} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#25D366] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1ebe5a]">WhatsApp</a>
  ) : <Dica texto="Sem celular cadastrado."><span className="text-xs text-slate-400">sem celular</span></Dica>;
  const etiquetaDias = (l: LinhaPessoa) => (
    <Dica texto={`${l.dias} dias ${l.rotuloDias}.`}>
      <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${l.dias >= 30 ? "bg-red-100 text-red-700" : l.dias >= 7 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}`}>{l.dias} dias</span>
    </Dica>
  );
  return (
    <section id="pessoas" className="mb-10 scroll-mt-24">
      <h2 className="text-lg font-bold text-marca-900">Pessoas para chamar</h2>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {aba("parados", "Pararam no meio", parados.length)}
          {aba("nunca", "Nunca começaram", nunca.length)}
        </div>
        <form action={`${CAMINHO}#pessoas`} className="flex min-w-[220px] flex-1 items-center gap-2">
          <input type="hidden" name="lista" value={lista} />
          <input name="busca" defaultValue={q.busca ?? ""} placeholder="Nome, e-mail ou curso" className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-marca-900" />
          <button className="rounded-full bg-marca-900 px-4 py-2 text-sm font-bold text-white hover:bg-marca-700">Buscar</button>
          {busca && <Link href={`${CAMINHO}?lista=${lista}#pessoas`} className="text-sm font-semibold text-slate-500 hover:text-marca-900">Limpar</Link>}
        </form>
      </div>

      {!linhas.length ? (
        <div className="mt-4"><Vazio>{busca ? "Ninguém com essa busca." : "Ninguém aqui agora. 🎉"}</Vazio></div>
      ) : (
        <div className="mt-4">
          <ul className={`divide-y divide-slate-100 sm:hidden ${cartao}`}>
            {mostrar.map((l) => (
              <li key={l.chave} className="px-4 py-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <Link href={ficha(l.email)} className="font-semibold text-marca-900 underline decoration-laranja-500 underline-offset-4">{l.nome ?? l.email}</Link>
                  {etiquetaDias(l)}
                </div>
                <p className="mt-0.5 text-slate-600">{l.curso}</p>
                {l.detalhe}
                <div className="mt-2 flex items-end justify-between gap-2">
                  <span className="text-xs text-slate-600">{l.situacao}</span>
                  {whats(l)}
                </div>
              </li>
            ))}
          </ul>
          <div className={`hidden overflow-x-auto sm:block ${cartao}`}>
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Pessoa</th>
                  <th className="px-4 py-3 font-semibold">Curso</th>
                  <th className="px-4 py-3 font-semibold">Dias</th>
                  <th className="px-4 py-3 font-semibold">E-mail de lembrete</th>
                  <th className="px-4 py-3 font-semibold">WhatsApp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mostrar.map((l) => (
                  <tr key={l.chave} className="hover:bg-marca-50/50">
                    <td className="px-4 py-3">
                      <Link href={ficha(l.email)} className="font-medium text-marca-900 underline decoration-laranja-500 underline-offset-4">{l.nome ?? l.email}</Link>
                      <span className="block text-xs text-slate-500">{l.email}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="block max-w-[240px] truncate" title={l.curso}>{l.curso}</span>
                      {l.detalhe}
                    </td>
                    <td className="px-4 py-3">{etiquetaDias(l)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{l.situacao}</td>
                    <td className="px-4 py-3">{whats(l)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <VerMais total={linhas.length} caminho={CAMINHO} q={{ lista, busca: q.busca, mais: q.mais }} chave="mais" ancora="pessoas" />
        </div>
      )}
    </section>
  );
}

/* ---------- 5) Histórico ---------- */

function Historico({ q, lista, analise, atividade }: {
  q: Busca; lista: RegistroLembrete[]; analise: ReturnType<typeof analisarLembretes>; atividade: Map<string, string>;
}) {
  const tipo = q.tipo === "parado" || q.tipo === "nunca" || q.tipo === "proximo" ? q.tipo : "";
  const etapa = Number(q.etapa) || 0;
  const sit = ["voltou", "abriu", "nao_abriu", "erro"].includes(q.sit ?? "") ? q.sit! : "";
  const busca = (q.hbusca ?? "").trim().toLowerCase();
  const filtrando = Boolean(tipo || etapa || sit || busca);
  const filtrada = lista
    .filter((h) => !tipo || h.tipo === tipo)
    .filter((h) => !etapa || h.etapa === etapa)
    .filter((h) => !busca || h.email.includes(busca) || (h.nome ?? "").toLowerCase().includes(busca))
    .filter((h) => sit === "erro" ? h.status === "erro"
      : sit === "voltou" ? analise.voltou.has(h.id)
      : sit === "abriu" ? h.status === "enviado" && analise.abriu(h)
      : sit === "nao_abriu" ? h.status === "enviado" && !analise.abriu(h)
      : true)
    .sort((a, b) => b.enviadoEm.localeCompare(a.enviadoEm))
    .slice(0, 300);
  const select = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-marca-900";
  const etiqueta = (h: RegistroLembrete) =>
    h.status === "erro" ? <Dica texto={h.detalhe ?? "Deu erro ao enviar."}><span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">erro</span></Dica>
      : analise.voltou.has(h.id) ? <Dica texto={`Estudou em ${dataHora(atividade.get(h.email)!)}`}><span className="whitespace-nowrap rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-800">✓ voltou</span></Dica>
      : <span className="text-xs text-slate-400">ainda não</span>;
  const abriu = (h: RegistroLembrete) => h.status !== "enviado" ? "—" : analise.abriu(h) ? <span className="font-semibold text-marca-700">abriu</span> : <span className="text-slate-400">não abriu</span>;
  return (
    <section id="historico" className="scroll-mt-24">
      <h2 className="text-lg font-bold text-marca-900">Histórico</h2>
      <form action={`${CAMINHO}#historico`} className="mt-3 flex flex-wrap items-center gap-2">
        <input name="hbusca" defaultValue={q.hbusca ?? ""} placeholder="Nome ou e-mail" className={`${select} min-w-[200px] flex-1`} />
        <select name="tipo" defaultValue={tipo} className={select} aria-label="Grupo">
          <option value="">Os dois grupos</option>
          <option value="parado">{NOME_TIPO.parado}</option>
          <option value="nunca">{NOME_TIPO.nunca}</option>
          <option value="proximo">{NOME_TIPO.proximo}</option>
        </select>
        <select name="etapa" defaultValue={etapa ? String(etapa) : ""} className={select} aria-label="Qual e-mail">
          <option value="">Todos os e-mails</option>
          {Array.from({ length: Math.max(TEMAS_LEMBRETE.parado.length, TEMAS_LEMBRETE.nunca.length) }, (_, i) => <option key={i} value={i + 1}>{i + 1}º e-mail</option>)}
        </select>
        <select name="sit" defaultValue={sit} className={select} aria-label="Resultado">
          <option value="">Qualquer resultado</option>
          <option value="voltou">Voltou a estudar</option>
          <option value="abriu">Abriu</option>
          <option value="nao_abriu">Não abriu</option>
          <option value="erro">Erro</option>
        </select>
        <button className="rounded-full bg-marca-900 px-4 py-2 text-sm font-bold text-white hover:bg-marca-700">Filtrar</button>
        {filtrando && <Link href={`${CAMINHO}#historico`} className="text-sm font-semibold text-slate-500 hover:text-marca-900">Limpar</Link>}
      </form>

      {!filtrada.length ? (
        <div className="mt-4"><Vazio>{filtrando ? "Nenhum lembrete com esse filtro." : "Nenhum lembrete enviado ainda."}</Vazio></div>
      ) : (
        <Recolhivel total={filtrada.length} className="mt-4">
          <ul className={`divide-y divide-slate-100 sm:hidden ${cartao}`}><Itens>
            {filtrada.map((h) => (
              <li key={h.id} className="px-4 py-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <Link href={ficha(h.email)} className="font-semibold text-marca-900 underline decoration-laranja-500 underline-offset-4">{h.nome ?? h.email}</Link>
                  {etiqueta(h)}
                </div>
                <p className="mt-0.5 text-slate-600">{h.etapa}º {temaLembrete(h.tipo, h.etapa)} · {h.cursoNome}</p>
                <p className="mt-0.5 text-xs text-slate-500">{dataHora(h.enviadoEm)} · {abriu(h)}</p>
              </li>
            ))}
          </Itens></ul>
          <div className={`hidden overflow-x-auto sm:block ${cartao}`}>
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Quando</th>
                  <th className="px-4 py-3 font-semibold">Pessoa</th>
                  <th className="px-4 py-3 font-semibold">Curso</th>
                  <th className="px-4 py-3 font-semibold">E-mail</th>
                  <th className="px-4 py-3 font-semibold">Abriu</th>
                  <th className="px-4 py-3 font-semibold">Voltou a estudar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100"><Itens>
                {filtrada.map((h) => (
                  <tr key={h.id}>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">{dataHora(h.enviadoEm)}</td>
                    <td className="px-4 py-3"><Link href={ficha(h.email)} className="text-marca-900 underline decoration-laranja-500 underline-offset-4">{h.nome ?? h.email}</Link></td>
                    <td className="px-4 py-3 text-slate-600">{h.cursoNome}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {h.etapa}º {temaLembrete(h.tipo, h.etapa)}
                      <span className="block text-xs text-slate-400">{h.tipo === "nunca" ? "nunca começou" : h.tipo === "proximo" ? "próximo curso" : "parou no meio"}</span>
                    </td>
                    <td className="px-4 py-3 text-xs">{abriu(h)}</td>
                    <td className="px-4 py-3">{etiqueta(h)}</td>
                  </tr>
                ))}
              </Itens></tbody>
            </table>
          </div>
        </Recolhivel>
      )}
    </section>
  );
}

function Progresso({ pct, feitas, total }: { pct: number; feitas: number; total: number }) {
  return (
    <Dica texto={`${feitas} de ${total} aulas concluídas.`}>
      <span className="mt-1 flex items-center gap-2 text-xs text-slate-500">
        <span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200"><span className="block h-full bg-laranja-500" style={{ width: `${pct}%` }} /></span>
        {pct}%
      </span>
    </Dica>
  );
}

function SituacaoEmail({ tipo, dias, cfg, enviado, saiu }: { tipo: TipoLembrete; dias: number; cfg: ConfigLembretes; enviado: RegistroLembrete | null; saiu: boolean }) {
  if (saiu) return <>pediu para não receber</>;
  const grupo = tipo === "parado" ? { ligado: cfg.ligado, dias: cfg.dias } : cfg.nuncaComecou;
  if (dias > cfg.limiteDias) {
    return <Dica texto={`Há mais de ${cfg.limiteDias} dias: o e-mail automático não vai para essa pessoa. Chame no WhatsApp.`}><span>faz muito tempo</span></Dica>;
  }
  const etapa = etapaPara(dias, cfg, tipo);
  const proximo = grupo.dias.find((d) => d > dias);
  return (
    <>
      {enviado ? <span className="block">{enviado.etapa}º enviado em {dataCurta(enviado.enviadoEm)}</span> : etapa ? <span className="block">{etapa}º sai {grupo.ligado ? "na próxima rodada" : "quando ligar"}</span> : null}
      {proximo ? <span className="block text-slate-400">próximo com {proximo} dias</span> : <span className="block text-slate-400">último lembrete</span>}
    </>
  );
}

function linkWhatsapp(telefone: string, modelo: string, d: { nome: string | null; curso: string; progresso: string; dias: number; link: string }) {
  const texto = modelo
    .replaceAll("{nome}", (d.nome ?? "").trim().split(/\s+/)[0] ?? "")
    .replaceAll("{curso}", d.curso)
    .replaceAll("{progresso}", d.progresso)
    .replaceAll("{dias}", String(d.dias))
    .replaceAll("{link}", d.link);
  const numero = telefone.replace(/\D/g, "");
  const comPais = numero.length <= 11 ? `55${numero}` : numero;
  return `https://wa.me/${comPais}?text=${encodeURIComponent(texto)}`;
}


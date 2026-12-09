import Link from "next/link";
import type { ConfigLembretes, RegistroLembrete, TipoLembrete } from "@/lib/lembretes";
import type { EmailDeLembrete } from "@/lib/dados/emails";
import { inicioDoDia, lerPeriodo, OPCOES_PERIODO, somaDias } from "@/lib/periodo-painel";
import { Dica } from "@/components/admin/Dica";
import { Vazio } from "@/components/admin/Blocos";
import { cortarLista, quantosMostrar, VerMais } from "@/components/admin/ListaCurta";

/**
 * Lembretes de estudo > Resultado: em vez da lista de nomes, os números de cada e-mail da sequência
 * (enviados, abriram, voltaram a estudar e % que voltou), no período escolhido.
 * Os nomes de quem voltou aparecem só ao tocar no número.
 *
 * Quem "voltou": estudou alguma aula depois do e-mail. Se recebeu vários e-mails, o crédito vai só para
 * o último que chegou antes de voltar (assim cada pessoa conta uma vez só).
 * "Abriram": abriu ou clicou no e-mail (rastreio do Resend). Sem rastreio ligado, aparece "—".
 */

type Busca = Record<string, string | undefined>;

const CAMINHO = "/admin/lembretes";
const MEIA_HORA = 30 * 60 * 1000;
const dataCurta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const ficha = (email: string) => `/admin/alunos/ficha?email=${encodeURIComponent(email)}`;

interface Linha {
  etapa: number;
  enviados: number;
  abriram: number;
  voltaram: RegistroLembrete[];
}

export function ResultadoLembretes({ historico, atividade, emails, rastreioAtivo, cfg, q }: {
  historico: RegistroLembrete[];
  atividade: Map<string, string>;
  emails: EmailDeLembrete[];
  rastreioAtivo: boolean;
  cfg: ConfigLembretes;
  q: Busca;
}) {
  const p = lerPeriodo({ periodo: q.periodo ?? "7dias", de: q.de, ate: q.ate });
  const inicio = Date.parse(inicioDoDia(p.de));
  const fim = Date.parse(inicioDoDia(somaDias(p.ate, 1)));
  const t = (iso: string) => new Date(iso).getTime();

  // 1) Quem voltou: crédito para o último e-mail antes da volta.
  const enviados = historico.filter((h) => h.status === "enviado").sort((a, b) => t(a.enviadoEm) - t(b.enviadoEm));
  const grupos = new Map<string, RegistroLembrete[]>();
  for (const h of enviados) {
    const k = `${h.tipo}|${h.email}|${h.cursoId}`;
    grupos.set(k, [...(grupos.get(k) ?? []), h]);
  }
  const voltou = new Set<number>();
  for (const lista of grupos.values()) {
    const a = atividade.get(lista[0].email);
    if (!a) continue;
    const antes = lista.filter((h) => t(h.enviadoEm) < t(a));
    if (antes.length) voltou.add(antes[antes.length - 1].id);
  }

  // 2) Abriu: o e-mail anotado no histórico (mesma pessoa, mesmo curso, até 30 min de diferença).
  const porPessoa = new Map<string, EmailDeLembrete[]>();
  for (const e of emails) porPessoa.set(`${e.tipo}|${e.email}`, [...(porPessoa.get(`${e.tipo}|${e.email}`) ?? []), e]);
  const abriu = (h: RegistroLembrete) =>
    (porPessoa.get(`${h.tipo === "nunca" ? "nunca_comecou" : "lembrete"}|${h.email}`) ?? []).some(
      (e) => e.abriu && (!e.cursoNome || !h.cursoNome || e.cursoNome === h.cursoNome) && Math.abs(t(e.criadoEm) - t(h.enviadoEm)) < MEIA_HORA,
    );

  // 3) Números do período.
  const doPeriodo = historico.filter((h) => t(h.enviadoEm) >= inicio && t(h.enviadoEm) < fim);
  const ok = doPeriodo.filter((h) => h.status === "enviado");
  const erros = doPeriodo.length - ok.length;
  const voltaramPessoas = new Set(ok.filter((h) => voltou.has(h.id)).map((h) => h.email));
  const pessoas = new Set(ok.map((h) => h.email));
  const abertos = ok.filter(abriu).length;

  const tabela = (tipo: TipoLembrete): Linha[] => {
    const dias = tipo === "parado" ? cfg.dias : cfg.nuncaComecou.dias;
    const doTipo = ok.filter((h) => h.tipo === tipo);
    const maior = Math.max(dias.length, ...doTipo.map((h) => h.etapa));
    return Array.from({ length: maior }, (_, i) => {
      const daEtapa = doTipo.filter((h) => h.etapa === i + 1);
      return { etapa: i + 1, enviados: daEtapa.length, abriram: daEtapa.filter(abriu).length, voltaram: daEtapa.filter((h) => voltou.has(h.id)) };
    });
  };

  // 4) Lista de nomes (só quando tocar no número).
  const [tipoQuem, etapaQuem] = (q.quem ?? "").split("-");
  const quem = ["parado", "nunca", "todos"].includes(tipoQuem)
    ? ok.filter((h) => (tipoQuem === "todos" || h.tipo === tipoQuem) && voltou.has(h.id) && (etapaQuem === "todos" || h.etapa === Number(etapaQuem)))
        .sort((a, b) => (atividade.get(b.email) ?? "").localeCompare(atividade.get(a.email) ?? ""))
    : [];
  const linkQuem = (v: string) => {
    const s = new URLSearchParams();
    s.set("periodo", p.periodo);
    if (p.periodo === "personalizado") { s.set("de", p.de); s.set("ate", p.ate); }
    s.set("quem", v);
    return `${CAMINHO}?${s}#quem-voltou`;
  };
  const tituloQuem = tipoQuem
    ? `${tipoQuem === "nunca" ? "Começaram a estudar" : tipoQuem === "todos" ? "Estudaram" : "Voltaram a estudar"} depois ${etapaQuem === "todos" ? "dos lembretes" : `do ${etapaQuem}º e-mail`}`
    : "";

  return (
    <section id="resultado" className="mt-12 scroll-mt-24">
      <h2 className="text-lg font-bold text-marca-900">Resultado dos lembretes</h2>

      <div className="mt-3 inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {OPCOES_PERIODO.filter((o) => o.id !== "personalizado").map((o) => (
          <Link
            key={o.id}
            href={`${CAMINHO}?periodo=${o.id}#resultado`}
            scroll={false}
            aria-current={p.periodo === o.id ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] transition-colors ${p.periodo === o.id ? "bg-slate-100 font-semibold text-marca-900 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]" : "font-medium text-slate-500 hover:text-marca-900"}`}
          >
            {o.rotulo}
          </Link>
        ))}
      </div>

      <div className="mt-4 rounded-2xl border border-green-200 bg-green-50 p-5 text-green-900">
        <p className="text-sm font-semibold">{p.titulo}</p>
        <p className="mt-1 text-lg">
          <strong>{ok.length}</strong> {ok.length === 1 ? "e-mail enviado" : "e-mails enviados"} para <strong>{pessoas.size}</strong> {pessoas.size === 1 ? "pessoa" : "pessoas"}.{" "}
          {ok.length > 0 && (
            <>
              {voltaramPessoas.size ? (
                <Link href={linkQuem("todos-todos")} scroll={false} className="font-bold underline decoration-green-600 underline-offset-4">
                  {voltaramPessoas.size} {voltaramPessoas.size === 1 ? "voltou" : "voltaram"} a estudar
                </Link>
              ) : (
                <strong>Ninguém voltou a estudar ainda</strong>
              )}{" "}
              ({pct(voltaramPessoas.size, pessoas.size)}).
            </>
          )}
        </p>
        <p className="mt-1 text-sm text-green-800">
          {rastreioAtivo ? `${abertos} ${abertos === 1 ? "e-mail foi aberto" : "e-mails foram abertos"} (${pct(abertos, ok.length)}).` : "Aberturas: o rastreio de abertura do Resend não mandou nenhum aviso neste período."}
          {erros > 0 && ` ${erros} não ${erros === 1 ? "saiu" : "saíram"} por erro.`}
        </p>
      </div>

      {!ok.length ? (
        <div className="mt-4"><Vazio>Nenhum lembrete enviado {p.nome}.</Vazio></div>
      ) : (
        <div className="mt-4 grid gap-6">
          <Tabela titulo="Parou no meio do curso" tipo="parado" dias={cfg.dias} rotuloDias="sem estudar" linhas={tabela("parado")} rastreio={rastreioAtivo} rotuloVoltou="Voltaram a estudar" linkQuem={linkQuem} />
          <Tabela titulo="Matriculou e nunca começou" tipo="nunca" dias={cfg.nuncaComecou.dias} rotuloDias="depois da matrícula" linhas={tabela("nunca")} rastreio={rastreioAtivo} rotuloVoltou="Começaram a estudar" linkQuem={linkQuem} />
        </div>
      )}

      {quem.length > 0 || ["parado", "nunca", "todos"].includes(tipoQuem) ? (
        <div id="quem-voltou" className="mt-6 scroll-mt-24 rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-marca-900">{tituloQuem} <span className="font-normal text-slate-400">({quem.length})</span></h3>
            <Link href={`${CAMINHO}?periodo=${p.periodo}#resultado`} scroll={false} className="text-sm font-semibold text-slate-500 underline underline-offset-4 hover:text-marca-900">Fechar</Link>
          </div>
          {!quem.length ? (
            <p className="mt-3 text-sm text-slate-500">Ninguém {p.nome}.</p>
          ) : (
            <>
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {cortarLista(quem, quantosMostrar(q, "maisQuem")).map((h) => (
                  <li key={h.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                    <span>
                      <Link href={ficha(h.email)} className="font-medium text-marca-900 underline decoration-laranja-500 underline-offset-4">{h.nome ?? h.email}</Link>
                      <span className="block text-xs text-slate-500">{h.cursoNome} · {h.etapa}º e-mail em {dataCurta(h.enviadoEm)}</span>
                    </span>
                    <span className="whitespace-nowrap rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-800">estudou em {dataHora(atividade.get(h.email)!)}</span>
                  </li>
                ))}
              </ul>
              <VerMais total={quem.length} caminho={CAMINHO} q={{ periodo: p.periodo, quem: q.quem, maisQuem: q.maisQuem }} chave="maisQuem" ancora="quem-voltou" />
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}

function Tabela({ titulo, tipo, dias, rotuloDias, linhas, rastreio, rotuloVoltou, linkQuem }: {
  titulo: string; tipo: TipoLembrete; dias: number[]; rotuloDias: string; linhas: Linha[]; rastreio: boolean; rotuloVoltou: string;
  linkQuem: (v: string) => string;
}) {
  const soma = (f: (l: Linha) => number) => linhas.reduce((s, l) => s + f(l), 0);
  const tot = { enviados: soma((l) => l.enviados), abriram: soma((l) => l.abriram), voltaram: soma((l) => l.voltaram.length) };
  const celula = "px-2 py-3 text-right tabular-nums sm:px-4";
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <p className="border-b border-slate-100 px-4 py-3 font-bold text-marca-900">{titulo} <span className="text-xs font-normal text-slate-500">(dias {rotuloDias})</span></p>
      <table className="w-full text-sm">
        <thead className="text-xs uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-3 py-2 text-left font-semibold sm:px-4">Nº</th>
            <th className="px-2 py-2 text-right font-semibold sm:px-4"><Dica texto="E-mails entregues ao Resend neste período.">Enviados</Dica></th>
            <th className="px-2 py-2 text-right font-semibold sm:px-4"><Dica texto="Abriram ou clicaram no e-mail (quando o rastreio do Resend está ligado).">Abriram</Dica></th>
            <th className="px-2 py-2 text-right font-semibold sm:px-4"><Dica texto="Estudaram alguma aula depois deste e-mail (cada pessoa conta só no último e-mail que recebeu antes de voltar). Toque no número para ver os nomes."><span className="sm:hidden">Voltaram</span><span className="hidden sm:inline">{rotuloVoltou}</span></Dica></th>
            <th className="px-2 py-2 text-right font-semibold sm:px-4"><Dica texto="Dos que receberam este e-mail, quantos voltaram a estudar.">%</Dica></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {linhas.map((l) => (
            <tr key={l.etapa}>
              <td className="px-3 py-3 text-slate-700 sm:px-4">
                <span className="font-semibold text-marca-900">{l.etapa}º</span>
                {dias[l.etapa - 1] ? (
                  <span className="block whitespace-nowrap text-xs text-slate-500 sm:inline sm:text-sm">
                    <span className="hidden sm:inline"> · </span>{dias[l.etapa - 1]} {dias[l.etapa - 1] === 1 ? "dia" : "dias"}<span className="hidden sm:inline"> {rotuloDias}</span>
                  </span>
                ) : null}
              </td>
              <td className={celula}>{l.enviados}</td>
              <td className={celula}>{rastreio ? l.abriram : "—"}</td>
              <td className={celula}>
                {l.voltaram.length ? (
                  <Link href={linkQuem(`${tipo}-${l.etapa}`)} scroll={false} className="font-bold text-green-700 underline decoration-green-500 underline-offset-4">{l.voltaram.length}</Link>
                ) : (
                  <span className="text-slate-400">0</span>
                )}
              </td>
              <td className={`${celula} font-semibold text-marca-900`}>{pct(l.voltaram.length, l.enviados)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-marca-900">
          <tr>
            <td className="px-3 py-3 sm:px-4">Total</td>
            <td className={celula}>{tot.enviados}</td>
            <td className={celula}>{rastreio ? tot.abriram : "—"}</td>
            <td className={celula}>
              {tot.voltaram ? <Link href={linkQuem(`${tipo}-todos`)} scroll={false} className="text-green-700 underline decoration-green-500 underline-offset-4">{tot.voltaram}</Link> : 0}
            </td>
            <td className={celula}>{pct(tot.voltaram, tot.enviados)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

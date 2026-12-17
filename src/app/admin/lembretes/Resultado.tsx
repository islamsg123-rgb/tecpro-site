import Link from "next/link";
import { TIPO_EMAIL, type ConfigLembretes, type RegistroLembrete, type TipoLembrete } from "@/lib/lembretes";
import { TEMAS_PROXIMO_CURSO } from "@/lib/email";
import type { EmailDeLembrete } from "@/lib/dados/emails";
import { inicioDoDia, lerPeriodo, OPCOES_PERIODO, somaDias } from "@/lib/periodo-painel";
import { Dica } from "@/components/admin/Dica";
import { Numero } from "@/components/admin/Blocos";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";

/**
 * Lembretes de estudo > Resultado (mesmo layout de E-mails do certificado, pedido do dono em 2026-12-15):
 * cartões do período, tabela e-mail por e-mail (enviados, abriram, voltaram, %) e nomes ao tocar no número.
 *
 * Quem "voltou": estudou alguma aula depois do e-mail. Se recebeu vários e-mails, o crédito vai só para
 * o último que chegou antes de voltar (assim cada pessoa conta uma vez só).
 * "Abriram": abriu ou clicou no e-mail (rastreio do Resend). Sem rastreio ligado, aparece "—".
 */

type Busca = Record<string, string | undefined>;

export const CAMINHO_LEMBRETES = "/admin/lembretes";
const MEIA_HORA = 30 * 60 * 1000;
const fuso = { timeZone: "America/Sao_Paulo" } as const;
const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { ...fuso, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const ficha = (email: string) => `/admin/alunos/ficha?email=${encodeURIComponent(email)}`;
const cartao = "rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]";

/** Nome curto de cada e-mail (os textos estão em src/lib/email.ts: emailLembrete e emailNuncaComecou). */
export const TEMAS_LEMBRETE: Record<TipoLembrete, string[]> = {
  parado: ["Próxima aula pronta", "Seu progresso", "15 minutinhos hoje", "Progresso salvo", "Falta pouco", "Ainda dá tempo"],
  nunca: ["Curso liberado", "A 1ª aula", "Estude pelo celular", "Plano para terminar", "Problema para entrar?", "O que você vai saber", "Ainda é o certo?", "Último lembrete"],
  proximo: TEMAS_PROXIMO_CURSO,
};
export const temaLembrete = (tipo: TipoLembrete, etapa: number) => TEMAS_LEMBRETE[tipo][etapa - 1] ?? `${etapa}º e-mail`;

interface Linha {
  etapa: number;
  enviados: number;
  abriram: number;
  voltaram: RegistroLembrete[];
}

/** Quem voltou (crédito para o último e-mail antes da volta) e se abriu. Usado aqui e no Histórico. */
export function analisarLembretes(historico: RegistroLembrete[], atividade: Map<string, string>, emails: EmailDeLembrete[]) {
  const t = (iso: string) => new Date(iso).getTime();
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
  const porPessoa = new Map<string, EmailDeLembrete[]>();
  for (const e of emails) porPessoa.set(`${e.tipo}|${e.email}`, [...(porPessoa.get(`${e.tipo}|${e.email}`) ?? []), e]);
  const abriu = (h: RegistroLembrete) =>
    (porPessoa.get(`${TIPO_EMAIL[h.tipo]}|${h.email}`) ?? []).some(
      (e) => e.abriu && (!e.cursoNome || !h.cursoNome || e.cursoNome === h.cursoNome) && Math.abs(t(e.criadoEm) - t(h.enviadoEm)) < MEIA_HORA,
    );
  return { voltou, abriu };
}

export function ResultadoLembretes({ historico, atividade, emails, rastreioAtivo, cfg, q, voltaramHoje }: {
  historico: RegistroLembrete[];
  atividade: Map<string, string>;
  emails: EmailDeLembrete[];
  rastreioAtivo: boolean;
  cfg: ConfigLembretes;
  q: Busca;
  voltaramHoje: number;
}) {
  const p = lerPeriodo({ periodo: q.periodo ?? "7dias", de: q.de, ate: q.ate });
  const inicio = Date.parse(inicioDoDia(p.de));
  const fim = Date.parse(inicioDoDia(somaDias(p.ate, 1)));
  const t = (iso: string) => new Date(iso).getTime();
  const { voltou, abriu } = analisarLembretes(historico, atividade, emails);

  const doPeriodo = historico.filter((h) => t(h.enviadoEm) >= inicio && t(h.enviadoEm) < fim);
  const ok = doPeriodo.filter((h) => h.status === "enviado");
  const erros = doPeriodo.length - ok.length;
  const voltaramPessoas = new Set(ok.filter((h) => voltou.has(h.id)).map((h) => h.email));
  const pessoas = new Set(ok.map((h) => h.email));
  const abertos = ok.filter(abriu).length;

  const tabela = (tipo: TipoLembrete): Linha[] => {
    const dias = tipo === "parado" ? cfg.dias : tipo === "proximo" ? cfg.proximoCurso.dias : cfg.nuncaComecou.dias;
    const doTipo = ok.filter((h) => h.tipo === tipo);
    const maior = Math.max(dias.length, ...doTipo.map((h) => h.etapa));
    return Array.from({ length: maior }, (_, i) => {
      const daEtapa = doTipo.filter((h) => h.etapa === i + 1);
      return { etapa: i + 1, enviados: daEtapa.length, abriram: daEtapa.filter(abriu).length, voltaram: daEtapa.filter((h) => voltou.has(h.id)) };
    });
  };

  const [tipoQuem, etapaQuem] = (q.quem ?? "").split("-");
  const abertoQuem = ["parado", "nunca", "proximo", "todos"].includes(tipoQuem);
  const quem = abertoQuem
    ? ok.filter((h) => (tipoQuem === "todos" || h.tipo === tipoQuem) && voltou.has(h.id) && (etapaQuem === "todos" || h.etapa === Number(etapaQuem)))
        .sort((a, b) => (atividade.get(b.email) ?? "").localeCompare(atividade.get(a.email) ?? ""))
    : [];
  const linkQuem = (v: string) => `${CAMINHO_LEMBRETES}?${new URLSearchParams({ periodo: p.periodo, quem: v })}#quem-voltou`;
  const tituloQuem = abertoQuem
    ? `${tipoQuem === "nunca" ? "Começaram a estudar" : tipoQuem === "proximo" ? "Voltaram a estudar outro curso" : tipoQuem === "todos" ? "Estudaram" : "Voltaram a estudar"} depois ${etapaQuem === "todos" ? "dos lembretes" : `do ${etapaQuem}º e-mail`}`
    : "";

  return (
    <section id="resultado" className="mb-10 scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-marca-900">Resultado</h2>
        <div className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {OPCOES_PERIODO.filter((o) => o.id !== "personalizado").map((o) => (
            <Link key={o.id} href={`${CAMINHO_LEMBRETES}?periodo=${o.id}#resultado`} scroll={false} aria-current={p.periodo === o.id ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] transition-colors ${p.periodo === o.id ? "bg-slate-100 font-semibold text-marca-900 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]" : "font-medium text-slate-500 hover:text-marca-900"}`}>
              {o.rotulo}
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero cor="cinza" rotulo="E-mails enviados" valor={ok.length.toLocaleString("pt-BR")} detalhe={`para ${pessoas.size.toLocaleString("pt-BR")} ${pessoas.size === 1 ? "pessoa" : "pessoas"}`}
          dica={`Lembretes de estudo (parou no meio, nunca começou e próximo curso) que saíram ${p.nome}.`} />
        <Numero cor="laranja" rotulo="Abriram" valor={rastreioAtivo && ok.length ? pct(abertos, ok.length) : "—"}
          detalhe={rastreioAtivo ? `${abertos.toLocaleString("pt-BR")} abertos` : "Sem aviso de abertura do Resend"}
          dica="Abriram ou clicaram no e-mail (avisos do Resend). Alguns celulares abrem o e-mail sozinhos, então a % pode sair um pouco acima do real." />
        <Numero cor="verde" rotulo="Voltaram a estudar" valor={voltaramPessoas.size.toLocaleString("pt-BR")}
          detalhe={ok.length ? `${pct(voltaramPessoas.size, pessoas.size)} de quem recebeu` : undefined} href={voltaramPessoas.size ? linkQuem("todos-todos") : undefined}
          dica="Estudaram alguma aula depois de receber um lembrete. Se recebeu vários, conta só para o último antes de voltar." />
        <Numero cor="verde" rotulo="Voltaram hoje" valor={voltaramHoje.toLocaleString("pt-BR")} detalhe="depois de um lembrete" href={voltaramHoje ? "#voltaram-hoje" : undefined}
          dica="Pessoas lembradas nos últimos 30 dias que estudaram hoje, depois do e-mail." />
      </div>

      <div className="mt-4 grid gap-4">
        <Tabela titulo="Parou no meio do curso" tipo="parado" dias={cfg.dias} ligado={cfg.ligado} rotuloDias="sem estudar" linhas={tabela("parado")} rastreio={rastreioAtivo} linkQuem={linkQuem} />
        <Tabela titulo="Matriculou e nunca começou" tipo="nunca" dias={cfg.nuncaComecou.dias} ligado={cfg.nuncaComecou.ligado} rotuloDias="depois da matrícula" linhas={tabela("nunca")} rastreio={rastreioAtivo} linkQuem={linkQuem} />
        <Tabela titulo="Emitiu o certificado: próximo curso" tipo="proximo" dias={cfg.proximoCurso.dias} ligado={cfg.proximoCurso.ligado} rotuloDias="depois de emitir" linhas={tabela("proximo")} rastreio={rastreioAtivo} linkQuem={linkQuem} />
      </div>
      {erros > 0 && (
        <p className="mt-2 text-sm text-red-700">
          {erros} {erros === 1 ? "e-mail deu erro" : "e-mails deram erro"} {p.nome}.{" "}
          <Link href={`${CAMINHO_LEMBRETES}?sit=erro#historico`} className="font-semibold underline">Ver quais</Link>
        </p>
      )}

      {abertoQuem && (
        <div id="quem-voltou" className={`mt-4 scroll-mt-24 p-5 ${cartao}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-marca-900">{tituloQuem} · {p.titulo.toLowerCase()} <span className="font-normal text-slate-400">({quem.length})</span></h3>
            <Link href={`${CAMINHO_LEMBRETES}?periodo=${p.periodo}#resultado`} scroll={false} className="text-sm font-semibold text-slate-500 hover:text-marca-900">Fechar ✕</Link>
          </div>
          {!quem.length ? (
            <p className="mt-2 text-sm text-slate-500">Ninguém {p.nome}.</p>
          ) : (
            <Recolhivel total={quem.length} className="mt-3">
              <ul className="divide-y divide-slate-100 text-sm"><Itens>
                {quem.map((h) => (
                  <li key={h.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
                    <span>
                      <Link href={ficha(h.email)} className="font-semibold text-marca-900 underline decoration-laranja-500 underline-offset-4">{h.nome ?? h.email}</Link>
                      <span className="text-slate-500"> · {h.cursoNome}</span>
                    </span>
                    <span className="text-xs text-slate-500">recebeu o {h.etapa}º em {dataHora(h.enviadoEm)} · estudou em {dataHora(atividade.get(h.email)!)}</span>
                  </li>
                ))}
              </Itens></ul>
            </Recolhivel>
          )}
        </div>
      )}
    </section>
  );
}

function Tabela({ titulo, tipo, dias, ligado, rotuloDias, linhas, rastreio, linkQuem }: {
  titulo: string; tipo: TipoLembrete; dias: number[]; ligado: boolean; rotuloDias: string; linhas: Linha[]; rastreio: boolean;
  linkQuem: (v: string) => string;
}) {
  const soma = (f: (l: Linha) => number) => linhas.reduce((s, l) => s + f(l), 0);
  const tot = { enviados: soma((l) => l.enviados), abriram: soma((l) => l.abriram), voltaram: soma((l) => l.voltaram.length) };
  const max = Math.max(1, ...linhas.map((l) => l.enviados));
  const quando = (n: number) => (dias[n - 1] ? `dia ${dias[n - 1]}` : "");
  const bolinha = (n: number) => <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-marca-900 text-xs font-bold text-white">{n}</span>;
  const previa = (n: number) => `/admin/lembretes/previa?tipo=${tipo}&etapa=${n}`;
  const voltaram = (l: Linha, curto = false) => l.voltaram.length ? (
    <Link href={linkQuem(`${tipo}-${l.etapa}`)} scroll={false} className="font-bold text-green-700 underline decoration-green-300 underline-offset-4">
      {l.voltaram.length}{curto ? (l.voltaram.length === 1 ? " voltou" : " voltaram") : ""}
    </Link>
  ) : <span className="text-slate-400">0{curto ? " voltaram" : ""}</span>;
  return (
    <div className={cartao}>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
        <p className="font-bold text-marca-900">{titulo}</p>
        <span className="text-xs text-slate-500">(dias {rotuloDias})</span>
        {!ligado && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">desligado</span>}
        <span className="ml-auto text-sm text-slate-600">
          <strong className="text-marca-900">{tot.enviados}</strong> enviados ·{" "}
          {tot.voltaram ? <Link href={linkQuem(`${tipo}-todos`)} scroll={false} className="font-bold text-green-700 underline decoration-green-300 underline-offset-4">{tot.voltaram} voltaram</Link> : "0 voltaram"}
          {" "}({pct(tot.voltaram, tot.enviados)})
        </span>
      </div>

      <ul className="divide-y divide-slate-100 sm:hidden">
        {linhas.map((l) => (
          <li key={l.etapa} className="px-4 py-3">
            <div className="flex items-center gap-2">
              {bolinha(l.etapa)}
              <a href={previa(l.etapa)} target="_blank" rel="noopener" className="font-semibold text-marca-900">{temaLembrete(tipo, l.etapa)}</a>
              <span className="ml-auto text-xs text-slate-500">{quando(l.etapa)}</span>
            </div>
            <p className="mt-1 pl-8 text-sm text-slate-600">
              <strong className="text-marca-900">{l.enviados}</strong> enviados
              {rastreio && l.enviados > 0 && <> · {pct(l.abriram, l.enviados)} abriram</>} · {voltaram(l, true)}
              {l.enviados > 0 && <span className="text-slate-500"> ({pct(l.voltaram.length, l.enviados)})</span>}
            </p>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold">E-mail</th>
              <th className="px-3 py-3 font-semibold">Quando</th>
              <th className="px-3 py-3 font-semibold">Enviados</th>
              <th className="px-3 py-3 font-semibold"><Dica texto="Abriram ou clicaram no e-mail (rastreio do Resend).">Abriram</Dica></th>
              <th className="px-3 py-3 font-semibold"><Dica texto="Estudaram alguma aula depois deste e-mail (e antes do próximo). Toque no número para ver os nomes.">Voltaram</Dica></th>
              <th className="px-3 py-3 font-semibold"><Dica texto="Dos que receberam este e-mail, quantos voltaram a estudar.">%</Dica></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {linhas.map((l) => (
              <tr key={l.etapa} className={ligado ? "" : "text-slate-400"}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    {bolinha(l.etapa)}
                    <a href={previa(l.etapa)} target="_blank" rel="noopener" className="font-semibold text-marca-900 hover:underline">{temaLembrete(tipo, l.etapa)}</a>
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-slate-500">{quando(l.etapa)}</td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-2">
                    <span className="w-10 font-semibold text-marca-900">{l.enviados}</span>
                    <span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                      <span className="block h-full rounded-full bg-marca-700" style={{ width: `${(l.enviados / max) * 100}%` }} />
                    </span>
                  </div>
                </td>
                <td className="px-3 py-3 text-slate-600">{rastreio && l.enviados ? <>{pct(l.abriram, l.enviados)} <span className="text-xs text-slate-400">({l.abriram})</span></> : "—"}</td>
                <td className="px-3 py-3">{voltaram(l)}</td>
                <td className="px-3 py-3 font-semibold text-marca-900">{pct(l.voltaram.length, l.enviados)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

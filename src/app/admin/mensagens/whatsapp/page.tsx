import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { AvisoSql, Titulo, Vazio } from "@/components/admin/Blocos";
import { Dica } from "@/components/admin/Dica";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import { obterConfigLembretes } from "@/lib/lembretes";
import { celularBonito, webhookConfigurado, whatsappConfigurado } from "@/lib/whatsapp-api";
import {
  BOTAO_WHATSAPP, listaSairWhatsapp, listarWhatsapp, MODELOS_WHATSAPP, obterConfigWhatsapp, RODAPE_WHATSAPP, ultimaRodadaWhatsapp,
  type ConfigWhatsapp, type RegistroWhatsapp, type RodadaWhatsapp, type StatusWhatsapp,
} from "@/lib/whatsapp-automatico";
import { rodarWhatsappAgora, salvarWhatsapp, testarWhatsapp } from "./acoes";

/** Comunicação > WhatsApp do certificado: mensagens automáticas pela API oficial da Meta. */
export const metadata: Metadata = { title: "WhatsApp do certificado" };
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Props = { searchParams: Promise<{ salvo?: string; erro?: string; teste?: string; erroTeste?: string; rodou?: string }> };

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const campoNum = "w-20 rounded-xl border border-slate-300 px-3 py-2 text-center text-marca-900";
const cartao = "mb-6 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6";
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function Aviso({ cor, children }: { cor: "verde" | "vermelho"; children: React.ReactNode }) {
  const c = cor === "verde" ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-800";
  return <p className={`mb-5 rounded-2xl border p-4 text-sm ${c}`}>{children}</p>;
}

export default async function WhatsappPage({ searchParams }: Props) {
  await exigirAdmin("mensagens");
  const q = await searchParams;
  const [cfg, hist, rodada, sair, prazoLigado] = await Promise.all([
    obterConfigWhatsapp(), listarWhatsapp(200), ultimaRodadaWhatsapp(), listaSairWhatsapp(),
    obterConfigLembretes().then((c) => c.certificado.prazo.ligado).catch(() => true),
  ]);
  return (
    <>
      <Titulo>WhatsApp do certificado</Titulo>
      {hist.tabelaFaltando && <AvisoSql arquivo="whatsapp-certificado.sql" />}
      {q.salvo && <Aviso cor="verde">Configuração salva.</Aviso>}
      <Situacao cfg={cfg} rodada={rodada} />
      <Config cfg={cfg} erro={q.erro} prazoLigado={prazoLigado} />
      <Teste ok={Boolean(q.teste)} erro={q.erroTeste} />
      <Historico lista={hist.lista} sair={sair.size} />
    </>
  );
}

function Situacao({ cfg, rodada }: { cfg: ConfigWhatsapp; rodada: RodadaWhatsapp | null }) {
  const item = (ok: boolean, sim: string, nao: string, dica: string) => (
    <Dica texto={dica}>
      <span className={`rounded-full px-3 py-1 text-sm font-bold ${ok ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-900"}`}>{ok ? `✓ ${sim}` : `! ${nao}`}</span>
    </Dica>
  );
  return (
    <section className={cartao}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-3 py-1 text-sm font-bold ${cfg.ligado ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"}`}>
          {cfg.ligado ? "● Ligado: de hora em hora, das 8h às 19h" : "○ Desligado"}
        </span>
        {item(whatsappConfigurado, "Número conectado", "Número não conectado", "WHATSAPP_TOKEN e WHATSAPP_PHONE_ID na Vercel.")}
        {item(webhookConfigurado, "Recebe respostas", "Não recebe respostas", "WHATSAPP_APP_SECRET e WHATSAPP_VERIFY_TOKEN na Vercel e o webhook cadastrado na Meta. Sem isso, não aparece entregue/lido nem o SAIR.")}
        {cfg.ligado && whatsappConfigurado && (
          <form action={rodarWhatsappAgora} className="ml-auto">
            <Dica texto="Manda agora as mensagens que já venceram, sem esperar a próxima hora. Ninguém recebe a mesma mensagem duas vezes." temLink>
              <button className="rounded-full bg-laranja-500 px-4 py-2 text-sm font-bold text-marca-900 hover:bg-laranja-400">Rodar agora</button>
            </Dica>
          </form>
        )}
      </div>
      {rodada && (
        <p id="rodada" className={`mt-4 scroll-mt-24 rounded-2xl p-4 text-sm ${rodada.aviso || rodada.erros ? "bg-red-50 text-red-800" : "bg-slate-50 text-slate-700"}`}>
          <strong>Última rodada</strong> ({rodada.origem === "painel" ? "pelo botão" : "automática"}, {dataHora(rodada.quando)}):{" "}
          {plural(rodada.enviados, "mensagem enviada", "mensagens enviadas")}
          {rodada.erros ? `, ${plural(rodada.erros, "com erro", "com erro")}` : ""}
          {rodada.semCelular ? `, ${plural(rodada.semCelular, "pessoa sem celular", "pessoas sem celular")}` : ""}
          {rodada.ficaramParaAmanha ? `, ${rodada.ficaramParaAmanha} para amanhã (teto do dia)` : ""}.
          {rodada.aviso && <span className="mt-1 block break-words">{rodada.aviso}</span>}
        </p>
      )}
    </section>
  );
}

function Config({ cfg, erro, prazoLigado }: { cfg: ConfigWhatsapp; erro?: string; prazoLigado: boolean }) {
  return (
    <form id="config" action={salvarWhatsapp} className={`${cartao} scroll-mt-24 space-y-4`}>
      <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-marca-900/20 bg-marca-50/40 p-4">
        <input type="checkbox" name="ligado" defaultChecked={cfg.ligado} className="h-5 w-5 accent-marca-900" />
        <span className="font-bold text-marca-900">Mandar WhatsApp automático para quem concluiu e não emitiu o certificado</span>
      </label>
      {MODELOS_WHATSAPP.map((m, i) => {
        const e = cfg.etapas[i];
        const semPrazo = m.etapa === 3 && !prazoLigado;
        return (
          <div key={m.nome} className={`rounded-2xl border p-4 ${m.etapa === 3 ? "border-orange-200 bg-orange-50/40" : "border-slate-200 bg-white"}`}>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex cursor-pointer items-center gap-3">
                <input type="checkbox" name={`l${m.etapa}`} defaultChecked={e.ligado} className="h-4 w-4 accent-marca-900" />
                <span className="font-bold text-marca-900">
                  <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#25D366] text-xs text-white">{m.etapa}</span>
                  {m.titulo}
                </span>
              </label>
              <span className="flex items-center gap-2 text-sm text-slate-600">
                <input name={`e${m.etapa}`} type="number" min={1} max={m.etapa === 1 ? 72 : 28} defaultValue={e.depois} className={campoNum} />
                {m.etapa === 1 ? "horas" : "dias"} depois de concluir
              </span>
            </div>
            {semPrazo && <p className="mt-2 text-sm text-orange-800">Só sai com o prazo de 30 dias ligado (Comunicação &gt; E-mails do certificado).</p>}
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-semibold text-marca-900">Ver mensagem</summary>
              <Balao texto={m.texto} exemplos={m.exemplos} />
            </details>
          </div>
        );
      })}
      {erro === "dias" && <p className="text-sm text-red-700">1ª de 1 a 72 horas; 2ª e 3ª de 1 a 28 dias, a 3ª depois da 2ª.</p>}
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
        <span>No máximo</span>
        <input name="max" type="number" min={1} defaultValue={cfg.maxPorDia} className={campoNum} />
        <Dica texto="A Meta começa liberando 250 pessoas por dia num número novo e aumenta sozinha conforme as mensagens são bem recebidas.">
          <span>mensagens por dia</span>
        </Dica>
        {erro === "max" && <span className="w-full text-red-700">Informe um número a partir de 1.</span>}
      </div>
      <button className="rounded-full bg-marca-900 px-6 py-3 font-bold text-white hover:bg-marca-700">Salvar</button>
    </form>
  );
}

/** Como a mensagem aparece no WhatsApp, com os dados de exemplo no lugar de {{1}}, {{2}}... */
function Balao({ texto, exemplos }: { texto: string; exemplos: readonly string[] }) {
  const t = texto.replace(/\{\{(\d)\}\}/g, (_, n) => exemplos[Number(n) - 1] ?? "");
  const partes = t.split(/(\*[^*]+\*)/g);
  return (
    <div className="mt-3 rounded-2xl bg-[#efeae2] p-4">
      <div className="max-w-md rounded-xl rounded-tl-none bg-white p-3 text-sm text-slate-800 shadow-sm">
        <p className="whitespace-pre-line">{partes.map((p, i) => (p.startsWith("*") ? <strong key={i}>{p.slice(1, -1)}</strong> : p))}</p>
        <p className="mt-2 text-xs text-slate-400">{RODAPE_WHATSAPP}</p>
        <p className="mt-2 border-t border-slate-100 pt-2 text-center text-sm font-semibold text-[#027eb5]">↗ {BOTAO_WHATSAPP.texto}</p>
      </div>
    </div>
  );
}

function Teste({ ok, erro }: { ok: boolean; erro?: string }) {
  return (
    <form id="teste" action={testarWhatsapp} className={`${cartao} scroll-mt-24`}>
      <h2 className="font-bold text-marca-900">Testar no meu celular</h2>
      {ok && <p className="mt-3 rounded-xl bg-green-50 p-3 text-sm text-green-800">Mandamos as 3 mensagens de exemplo. Confira o WhatsApp.</p>}
      {erro && <p className="mt-3 break-words rounded-xl bg-red-50 p-3 text-sm text-red-800">Não deu para mandar: {erro}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <input name="celular" inputMode="tel" placeholder="(11) 91234-5678" required className="w-52 rounded-xl border border-slate-300 px-3 py-2 text-marca-900" />
        <button className="rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold text-marca-900 hover:border-marca-900">Mandar as 3</button>
      </div>
    </form>
  );
}

const ROTULO: Record<StatusWhatsapp, { texto: string; cor: string; dica: string }> = {
  reservado: { texto: "enviando", cor: "bg-slate-100 text-slate-600", dica: "O site está mandando." },
  enviado: { texto: "enviado", cor: "bg-slate-100 text-slate-700", dica: "A Meta aceitou a mensagem." },
  entregue: { texto: "entregue ✓✓", cor: "bg-blue-100 text-blue-800", dica: "Chegou no celular da pessoa." },
  lido: { texto: "lido ✓✓", cor: "bg-green-100 text-green-800", dica: "A pessoa abriu a mensagem." },
  erro: { texto: "não enviado", cor: "bg-red-100 text-red-700", dica: "Deu erro ao mandar." },
  pulado: { texto: "pulado", cor: "bg-slate-100 text-slate-500", dica: "Não mandou." },
};

function Historico({ lista, sair }: { lista: RegistroWhatsapp[]; sair: number }) {
  return (
    <>
      <div className="mt-10 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold text-marca-900">Últimas mensagens</h2>
        <Dica texto="Pessoas que responderam SAIR. Elas não recebem mais nenhuma mensagem automática.">
          <span className="text-sm text-slate-500">{plural(sair, "pessoa pediu", "pessoas pediram")} para sair</span>
        </Dica>
      </div>
      {!lista.length ? (
        <div className="mt-4"><Vazio>Nenhuma mensagem ainda.</Vazio></div>
      ) : (
        <Recolhivel total={lista.length} className="mt-4">
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Quando</th>
                  <th className="px-5 py-3 font-semibold">Pessoa</th>
                  <th className="px-5 py-3 font-semibold">Curso</th>
                  <th className="px-5 py-3 font-semibold">Mensagem</th>
                  <th className="px-5 py-3 font-semibold">Resultado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100"><Itens>
                {lista.map((r) => {
                  const st = ROTULO[r.status];
                  return (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap px-5 py-3 text-slate-500">{dataHora(r.criadoEm)}</td>
                      <td className="px-5 py-3">
                        <Link href={`/admin/alunos/ficha?email=${encodeURIComponent(r.email)}`} className="text-marca-900 underline decoration-laranja-500 underline-offset-4">{r.nome ?? r.email}</Link>
                        {r.telefone && <span className="block text-xs text-slate-500">{celularBonito(r.telefone)}</span>}
                      </td>
                      <td className="px-5 py-3 text-slate-600">{r.cursoNome ?? r.cursoId}</td>
                      <td className="px-5 py-3 text-slate-600">{r.etapa}ª {MODELOS_WHATSAPP[r.etapa - 1]?.titulo}</td>
                      <td className="px-5 py-3">
                        <Dica texto={r.detalhe ?? st.dica}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${st.cor}`}>{st.texto}</span></Dica>
                      </td>
                    </tr>
                  );
                })}
              </Itens></tbody>
            </table>
          </div>
        </Recolhivel>
      )}
    </>
  );
}

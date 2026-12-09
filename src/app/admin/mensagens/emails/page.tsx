import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { emailConfigurado } from "@/lib/email";
import { obterConfigLembretes, type ConfigLembretes } from "@/lib/lembretes";
import {
  listarEmailsCertificado, NOME_EMAIL_CERTIFICADO, SEQUENCIA_CERTIFICADO, sequenciaCertificadoPronta, situacaoReal,
  type RegistroEmailCertificado, type TipoEmailCertificado,
} from "@/lib/lembrete-certificado";
import { AvisoSql, Titulo, Vazio } from "@/components/admin/Blocos";
import { dataCurta, PRAZO_DIAS } from "@/lib/prazo-acesso";
import { Dica } from "@/components/admin/Dica";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import { rodarCertificadoAgora, salvarEmailsCertificado, testeCertificado } from "./acoes";
import { ultimaRodadaCertificado, type UltimaRodadaCertificado } from "@/lib/rodada-certificado";

/**
 * Mensagens > E-mails: os 8 avisos para quem concluiu e não emitiu o certificado
 * e o e-mail com o certificado em PDF. (Antes ficava em Lembretes de estudo.)
 */
export const metadata: Metadata = { title: "E-mails" };
export const dynamic = "force-dynamic";
// O botão Rodar agora pode levar alguns minutos.
export const maxDuration = 300;

type Props = { searchParams: Promise<{ salvo?: string; erro?: string; teste?: string; erroTeste?: string; rodou?: string }> };

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const campoNum = "w-20 rounded-xl border border-slate-300 px-3 py-2 text-center text-marca-900";
const ficha = (email: string) => `/admin/alunos/ficha?email=${encodeURIComponent(email)}`;

function Aviso({ cor, children }: { cor: "verde" | "vermelho"; children: React.ReactNode }) {
  const c = cor === "verde" ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-800";
  return <p className={`mb-5 rounded-2xl border p-4 text-sm ${c}`}>{children}</p>;
}

export default async function EmailsPage({ searchParams }: Props) {
  await exigirAdmin("mensagens");
  const q = await searchParams;
  const [cfg, emailsCert, sequenciaOk, prazoOk, oitoOk, rodada] = await Promise.all([
    obterConfigLembretes(), listarEmailsCertificado(200), sequenciaCertificadoPronta().catch(() => true),
    sequenciaCertificadoPronta("comprar4").catch(() => true), sequenciaCertificadoPronta("comprar8").catch(() => true),
    ultimaRodadaCertificado().catch(() => null),
  ]);
  return (
    <>
      <Titulo descricao="E-mails automáticos que o site manda para os alunos sobre o certificado.">Mensagens</Titulo>
      {!emailConfigurado && <Aviso cor="vermelho">O Resend não está configurado na Vercel (RESEND_API_KEY): nenhum e-mail pode sair.</Aviso>}
      {emailsCert.tabelaFaltando && <AvisoSql arquivo="emails-certificado.sql" />}
      {!emailsCert.tabelaFaltando && !sequenciaOk && <AvisoSql arquivo="emails-certificado-3.sql" />}
      {!emailsCert.tabelaFaltando && sequenciaOk && !prazoOk && <AvisoSql arquivo="prazo-30-dias.sql" />}
      {!emailsCert.tabelaFaltando && sequenciaOk && prazoOk && !oitoOk && <AvisoSql arquivo="emails-certificado-8.sql" />}
      {q.salvo && <Aviso cor="verde">Configuração salva.</Aviso>}
      {q.teste && <Aviso cor="verde">Mandamos os 9 e-mails de exemplo para <strong>{q.teste}</strong>. Confira a caixa de entrada (e o spam).</Aviso>}
      {q.erroTeste && <Aviso cor="vermelho">Não deu para mandar o teste: {q.erroTeste}</Aviso>}
      <RodadaCertificado cfg={cfg} rodada={rodada} />
      <ConfigCertificado cfg={cfg} erro={q.erro} />
      <EmailsCertificado lista={emailsCert.lista} />
    </>
  );
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Faixa do topo: quando a rodada do certificado roda, botão Rodar agora e o resultado da última. */
function RodadaCertificado({ cfg, rodada }: { cfg: ConfigLembretes; rodada: UltimaRodadaCertificado | null }) {
  const c = cfg.certificado;
  const ligado = c.emails.some((e) => e.ligado) || c.prazo.ligado;
  const e = rodada?.certificado;
  return (
    <section className="mb-6 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-center gap-3">
        <Dica texto={ligado ? "Prepara os e-mails 2 a 8 de quem concluiu e não emitiu, e aplica o prazo de 30 dias." : "Nenhum e-mail do 2º ao 8º está ligado e o prazo está desligado."}>
          <span className={`rounded-full px-3 py-1 text-sm font-bold ${ligado ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"}`}>
            {ligado ? "● Ligado: todo dia às 9h e às 15h" : "○ Desligado"}
          </span>
        </Dica>
        {ligado && (
          <form action={rodarCertificadoAgora} className="ml-auto">
            <Dica texto="Prepara agora os e-mails do certificado e aplica o prazo, sem esperar o horário. Quem já recebeu um e-mail não recebe de novo. Pode levar até 5 minutos." temLink>
              <button className="rounded-full bg-laranja-500 px-4 py-2 text-sm font-bold text-marca-900 hover:bg-laranja-400">Rodar agora</button>
            </Dica>
          </form>
        )}
      </div>
      {rodada && e && (
        <div id="rodada" className={`mt-4 rounded-2xl p-4 text-sm ${rodada.erroGeral || e.erros ? "bg-red-50 text-red-800" : "bg-slate-50 text-slate-700"}`}>
          <p>
            <strong>Última rodada</strong> ({rodada.origem === "painel" ? "pelo botão" : "automática"}, {dataHora(rodada.quando)}):{" "}
            {plural(e.agendados, "e-mail agendado", "e-mails agendados")}
            {e.recuperados ? `, ${plural(e.recuperados, "atrasado mandado agora", "atrasados mandados agora")}` : ""}
            {e.erros ? `, ${plural(e.erros, "com erro", "com erro")}` : ""}.
            {" "}Prazo de 30 dias: {plural(rodada.prazo.retirados, "curso retirado", "cursos retirados")}
            {rodada.prazo.esperando ? `, ${rodada.prazo.esperando} esperando pagamento` : ""}.
          </p>
          {e.ficaramParaDepois > 0 && <p className="mt-1 text-slate-500">{plural(e.ficaramParaDepois, "ficou", "ficaram")} para a próxima rodada (o tempo acabou).</p>}
          {e.faltaSql && <p className="mt-1">Falta rodar o SQL emails-certificado-8.sql.</p>}
          {rodada.erroGeral && <p className="mt-1 break-words font-mono text-xs">{rodada.erroGeral}</p>}
        </div>
      )}
    </section>
  );
}

/** Bloco da configuração: e-mails do certificado (saem pelo agendamento do Resend, preparados pela rodada do certificado). */
function ConfigCertificado({ cfg, erro }: { cfg: ConfigLembretes; erro?: string }) {
  const c = cfg.certificado;
  const caixa = (nome: string, ligado: boolean, titulo: string, explica: React.ReactNode) => (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" name={nome} defaultChecked={ligado} className="mt-1 h-4 w-4 accent-marca-900" />
      <span>
        <span className="block font-semibold text-marca-900">{titulo}</span>
        <span className="block text-sm text-slate-500">{explica}</span>
      </span>
    </label>
  );
  const etapa = (n: number, cor: string, titulo: string, prever: TipoEmailCertificado, filhos: React.ReactNode) => (
    <div className={`rounded-2xl border p-4 ${cor}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold text-marca-900"><span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-marca-900 text-xs text-white">{n}</span>{titulo}</p>
        <a href={`/admin/lembretes/previa?certificado=${prever}`} target="_blank" rel="noopener" className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-marca-900 hover:border-marca-900">
          Ver e-mail
        </a>
      </div>
      <div className="mt-3 space-y-3">{filhos}</div>
    </div>
  );
  const tempoDias = (nome: string, valor: number, max: number) => (
    <div className="flex flex-wrap items-center gap-2 pl-7 text-sm text-slate-600">
      <span>Mandar</span><input name={nome} type="number" min={1} max={max} defaultValue={valor} className={campoNum} />
      <span>{valor === 1 ? "dia" : "dias"} depois que a pessoa concluiu o curso (se ainda não emitiu).</span>
    </div>
  );
  // E-mails 2 a 8: o que cada um mostra (os textos estão em src/lib/email.ts, emailSequenciaCertificado).
  const explica: Record<number, React.ReactNode> = {
    2: <>Para que serve: currículo, LinkedIn, processos seletivos, entrevista e horas complementares.</>,
    3: <>Prévia do certificado com o nome, a carga horária e o código de validação (criado na emissão).</>,
    4: <>Onde usar o certificado (5 dicas). Se houver depoimentos ativos em Loja virtual &gt; Depoimentos, mostra até 2 deles.</>,
    5: <>Desconto só para a pessoa (preço abaixo), com a data até quando vale. Sem desconto ligado: Pix, cartão e boleto.</>,
    6: <>Lembra que o desconto continua ativo, com o certificado e o nome da pessoa.</>,
    7: <>Selo <strong>FALTAM 5 DIAS</strong> + o desconto: a data em que o curso e o progresso saem da conta. Só sai com o prazo de 30 dias ligado.</>,
    8: <>Selo <strong>ÚLTIMO AVISO</strong> + o desconto: faltam 2 dias e é o último e-mail. Só sai com o prazo de 30 dias ligado.</>,
  };
  const cores = ["", "", "border-slate-200 bg-white", "border-slate-200 bg-white", "border-slate-200 bg-white", "border-slate-200 bg-white",
    "border-orange-200 bg-orange-50/40", "border-red-200 bg-red-50/40", "border-red-200 bg-red-50/60"];
  return (
    <form id="certificado" action={salvarEmailsCertificado} className="scroll-mt-24 space-y-4 rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 sm:p-8">
      <h2 className="text-lg font-bold text-marca-900">E-mails do certificado</h2>
      <p className="-mt-2 text-sm text-slate-500">
        Oito avisos para quem concluiu um curso gratuito e ainda não emitiu o certificado. Saem sozinhos no horário certo,
        cada um no máximo 1 vez por aluno e curso. Todos têm o quadrinho com a data em que o curso sai da conta.
        <strong> Se a pessoa comprar, os que faltam são cancelados.</strong>
      </p>
      {etapa(1, "border-slate-200 bg-white", NOME_EMAIL_CERTIFICADO.comprar.slice(3), "comprar", <>
        {caixa("cLigado", c.ligado, "Ligado",
          <>Dá os parabéns, mostra o certificado com o nome da pessoa (sem preço) e tem o botão <strong>Emitir meu certificado</strong>.</>)}
        <div className="flex flex-wrap items-center gap-2 pl-7 text-sm text-slate-600">
          <span>Mandar</span><input name="cHoras" type="number" min={1} max={72} defaultValue={c.horas} className={campoNum} />
          <span>{c.horas === 1 ? "hora" : "horas"} depois que a pessoa concluiu o curso.</span>
          {erro === "horas" && <span className="w-full text-red-700">Informe de 1 a 72 horas.</span>}
        </div>
      </>)}
      {SEQUENCIA_CERTIFICADO.slice(1).map((tipo, i) => {
        const n = i + 2;
        const e = c.emails[i];
        return (
          <div key={tipo}>
            {etapa(n, cores[n], NOME_EMAIL_CERTIFICADO[tipo].slice(3), tipo, <>
              {caixa(`e${n}Ligado`, e.ligado, "Ligado", explica[n])}
              {tempoDias(`e${n}Dias`, e.dias, n >= 7 ? PRAZO_DIAS - 1 : 60)}
            </>)}
          </div>
        );
      })}
      {erro === "diasCert" && <p className="text-sm text-red-700">Informe os dias um depois do outro (de 1 a 60), e o 7º e o 8º antes do 30º dia.</p>}
      <div className="rounded-2xl border border-green-200 bg-green-50/50 p-4">
        {caixa("descontoLigado", c.desconto.ligado, "Desconto no certificado do 5º ao 8º e-mail",
          <>Quem recebeu o 5º e-mail paga o Certificado Individual por este preço até o curso sair da conta. Entra sozinho, sem cupom; pacotes não mudam.</>)}
        <div className="mt-3 flex flex-wrap items-center gap-2 pl-7 text-sm text-slate-600">
          <span>Preço com desconto: R$</span>
          <input name="descontoPreco" inputMode="decimal" defaultValue={(c.desconto.precoCentavos / 100).toFixed(2).replace(".", ",")} className={campoNum} />
          {erro === "desconto" && <span className="w-full text-red-700">Informe um preço de pelo menos R$ 5,00 e menor que o preço do Certificado Individual.</span>}
        </div>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
        {caixa("prazoLigado", c.prazo.ligado, `Prazo de ${PRAZO_DIAS} dias para quem não paga o certificado`,
          <>Quem conclui um curso gratuito e não paga o certificado fica com o curso e o progresso por {PRAZO_DIAS} dias.
            Depois disso, na rodada das 9h, o curso sai da área do aluno e o progresso é apagado. Pagou ou emitiu: fica para sempre.
            Quem gerou Pix ou boleto nos últimos 4 dias ganha uns dias a mais, esperando o pagamento. A regra está nos Termos de uso (item 5)
            e aparece com a data exata em todos os 8 e-mails e no quadro do certificado.
            {c.prazo.inicio && <> Começou a valer em <strong>{dataCurta(c.prazo.inicio)}</strong>: quem concluiu antes conta os {PRAZO_DIAS} dias a partir desse dia.</>}</>)}
      </div>
      <p className="text-xs text-slate-500">Do 2º ao 8º, são preparados na rodada do certificado (9h e 15h) e guardados no Resend para sair no horário exato. Quem ficou sem algum recebe só o último que venceu: ninguém recebe vários de uma vez.</p>
      <div className="border-t border-slate-100 pt-4">
        {caixa("cEntrega", c.entrega, "Mandar o certificado por e-mail quando for emitido",
          <>Separado dos avisos: na hora em que o certificado é emitido, a pessoa recebe o PDF anexo, o link para baixar de novo e o link de validação. Vale para todos os certificados (pagos e grátis).</>)}
      </div>
      <div className="flex flex-wrap gap-2">
        <a href="/admin/lembretes/previa?certificado=entrega" target="_blank" rel="noopener" className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-marca-900 hover:border-marca-900">
          Ver e-mail: {NOME_EMAIL_CERTIFICADO.entrega}
        </a>
        <button formAction={testeCertificado} formNoValidate className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-marca-900 hover:border-marca-900">
          Mandar os 9 para o meu e-mail
        </button>
      </div>
      <button className="rounded-full bg-marca-900 px-6 py-3 font-bold text-white hover:bg-marca-700">Salvar</button>
    </form>
  );
}

const ROTULO_STATUS: Record<RegistroEmailCertificado["status"], { texto: string; cor: string; dica: string }> = {
  reservado: { texto: "preparando", cor: "bg-slate-100 text-slate-600", dica: "O site está preparando este e-mail." },
  agendado: { texto: "agendado", cor: "bg-blue-100 text-blue-800", dica: "Guardado no Resend: sai sozinho no horário mostrado." },
  cancelado: { texto: "cancelado ✓", cor: "bg-green-100 text-green-800", dica: "Não precisou: a pessoa comprou antes do horário." },
  enviado: { texto: "enviado", cor: "bg-slate-100 text-slate-600", dica: "E-mail entregue ao Resend." },
  erro: { texto: "não enviado", cor: "bg-red-100 text-red-700", dica: "Deu erro ao enviar." },
};

function EmailsCertificado({ lista }: { lista: RegistroEmailCertificado[] }) {
  return (
    <>
      <h2 id="emails-certificado" className="mt-12 scroll-mt-24 text-xl font-bold text-marca-900">Últimos e-mails do certificado</h2>
      <p className="mt-1 text-sm text-slate-500">Os últimos 200: os 8 avisos para quem não emitiu e os certificados mandados em PDF.</p>
      {!lista.length ? (
        <div className="mt-4"><Vazio>Nenhum e-mail do certificado ainda.</Vazio></div>
      ) : (
        <Recolhivel total={lista.length} className="mt-4">
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3 font-semibold">Sai / saiu em</th>
                <th className="px-5 py-3 font-semibold">Pessoa</th>
                <th className="px-5 py-3 font-semibold">Curso</th>
                <th className="px-5 py-3 font-semibold">E-mail</th>
                <th className="px-5 py-3 font-semibold">Resultado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100"><Itens>
              {lista.map((r) => {
                const st = ROTULO_STATUS[situacaoReal(r)];
                return (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap px-5 py-3 text-slate-500">{dataHora(r.agendadoPara ?? r.criadoEm)}</td>
                    <td className="px-5 py-3">
                      <Link href={ficha(r.email)} className="text-marca-900 underline decoration-laranja-500 underline-offset-4">{r.nome ?? r.email}</Link>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{r.cursoNome ?? r.cursoId}</td>
                    <td className="px-5 py-3 text-slate-600">{NOME_EMAIL_CERTIFICADO[r.tipo]}</td>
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


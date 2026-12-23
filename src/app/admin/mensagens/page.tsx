import type { Metadata } from "next";
import { exigirAdmin } from "@/lib/admin";
import { obterConfigLoja } from "@/lib/dados";
import { listarMensagens } from "@/lib/dados/mensagens";
import { filaDeAtendimento, type Prioridade } from "@/lib/dados/prioridade-suporte";
import { canalDaMensagem } from "@/lib/suporte";
import { AvisoSql, Numero, Titulo, Vazio } from "@/components/admin/Blocos";
import { CartaoMensagem } from "@/components/admin/CartaoMensagem";
import { FiltrosMensagens } from "@/components/admin/FiltrosMensagens";
import { cortarLista, quantosMostrar, VerMais } from "@/components/admin/ListaCurta";

export const metadata: Metadata = { title: "Suporte aos alunos" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | undefined>> };

const CAMINHO = "/admin/mensagens";
const GRUPOS: { p: Prioridade; titulo: string; dica: string; cor: "verde" | "laranja" | "marca" | "cinza"; ponto: string }[] = [
  { p: 1, titulo: "Comprou ou quer pagar", dica: "Já comprou curso ou certificado, tem um pagamento em aberto nos últimos 7 dias ou escreveu sobre pagamento.", cor: "verde", ponto: "bg-emerald-600" },
  { p: 2, titulo: "Concluiu, sem certificado", dica: "Terminou um curso e ainda não emitiu o certificado.", cor: "laranja", ponto: "bg-laranja-500" },
  { p: 3, titulo: "Estudou nos últimos 7 dias", dica: "Está estudando agora: abriu ou concluiu alguma aula nos últimos 7 dias.", cor: "marca", ponto: "bg-marca-700" },
  { p: 4, titulo: "Demais", dica: "Quem ainda não estuda, parou há mais de 7 dias ou escreveu com um e-mail que não é de aluno.", cor: "cinza", ponto: "bg-slate-400" },
];

export default async function Suporte({ searchParams }: Props) {
  await exigirAdmin("mensagens");
  const q = await searchParams;
  const status = q.status === "resolvidas" ? "resolvidas" : "novas";
  const tipo = q.tipo ?? "";
  const [{ lista: todas, tabelaFaltando }, loja] = await Promise.all([
    listarMensagens(status === "novas" ? "nova" : "resolvida"),
    obterConfigLoja().catch(() => null),
  ]);
  // Conta do Gmail usada para responder: o e-mail de contato da loja (Configurações da loja).
  const conta = loja?.emailContato?.trim() || "contato@tecpromultiensino.com.br";
  const doCanal = todas.filter((m) => canalDaMensagem(m) === "suporte");
  const { fila, falhou } = await filaDeAtendimento(doCanal);
  const lista = doCanal.filter((m) => !tipo || m.tipo === tipo);
  const grupos = GRUPOS.map((g) => ({ ...g, mensagens: lista.filter((m) => fila.get(m.id)!.prioridade === g.p) }));

  return (
    <>
      <Titulo>Suporte aos alunos</Titulo>
      {tabelaFaltando && <AvisoSql arquivo="mensagens-ajuda.sql" />}
      {falhou && <p className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Não deu para conferir as compras e as aulas agora. A ordem abaixo pode estar incompleta: atualize a página em instantes.</p>}

      {status === "novas" && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {grupos.map((g) => <Numero key={g.p} rotulo={g.titulo} valor={String(g.mensagens.length)} cor={g.cor} href={`#p${g.p}`} dica={g.dica} />)}
        </div>
      )}

      <FiltrosMensagens caminho={CAMINHO} status={status} tipo={tipo} tipos={[...new Set(doCanal.map((m) => m.tipo))]} />

      {!lista.length ? (
        <div className="mt-6"><Vazio>{status === "novas" ? "Nenhuma mensagem nova. Tudo em dia!" : "Nenhuma mensagem aqui."}</Vazio></div>
      ) : status === "novas" ? (
        grupos.filter((g) => g.mensagens.length).map((g) => (
          <section key={g.p} id={`p${g.p}`} className="mt-8 scroll-mt-20">
            <h2 className="flex items-center gap-2 text-lg font-bold text-marca-900">
              <span className={`h-2.5 w-2.5 rounded-full ${g.ponto}`} aria-hidden /> {g.p}. {g.titulo}
              <span className="text-sm font-semibold text-slate-400">{g.mensagens.length}</span>
            </h2>
            <ul className="mt-3 space-y-3">
              {cortarLista(g.mensagens, quantosMostrar(q, `f${g.p}`)).map((m) => <CartaoMensagem key={m.id} m={m} conta={conta} motivo={fila.get(m.id)!.motivo} />)}
            </ul>
            <VerMais total={g.mensagens.length} caminho={CAMINHO} q={q} chave={`f${g.p}`} ancora={`p${g.p}`} />
          </section>
        ))
      ) : (
        <div id="lista" className="mt-6 scroll-mt-20">
          <ul className="space-y-3">{cortarLista(lista, quantosMostrar(q)).map((m) => <CartaoMensagem key={m.id} m={m} conta={conta} motivo={fila.get(m.id)!.motivo} />)}</ul>
          <VerMais total={lista.length} caminho={CAMINHO} q={q} ancora="lista" />
        </div>
      )}
    </>
  );
}

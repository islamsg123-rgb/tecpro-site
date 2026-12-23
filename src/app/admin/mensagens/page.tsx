import type { Metadata } from "next";
import { exigirAdmin } from "@/lib/admin";
import { obterConfigLoja } from "@/lib/dados";
import { listarMensagens } from "@/lib/dados/mensagens";
import { filaDeAtendimento, type NaFila } from "@/lib/dados/prioridade-suporte";
import { canalDaMensagem } from "@/lib/suporte";
import { AvisoSql, Titulo, Vazio } from "@/components/admin/Blocos";
import { CaixaDeMensagens, CartaoMensagem, type EtiquetaMensagem } from "@/components/admin/CartaoMensagem";
import { FiltrosMensagens } from "@/components/admin/FiltrosMensagens";
import { cortarLista, quantosMostrar, VerMais } from "@/components/admin/ListaCurta";

export const metadata: Metadata = { title: "Suporte aos alunos" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | undefined>> };

const CAMINHO = "/admin/mensagens";

/**
 * Uma lista só, já na ordem de atendimento (Islam, 2026-12-23: a tela com quadros e grupos confundia).
 * Prioritários = quem comprou ou quer pagar, depois quem concluiu sem certificado, depois quem estudou nos últimos 7 dias.
 */
function etiqueta(f: NaFila): EtiquetaMensagem | null {
  if (f.prioridade === 1) return { texto: f.motivo === "Já comprou" ? "Já comprou" : "Quer pagar", cor: "bg-emerald-100 text-emerald-800" };
  if (f.prioridade === 2) return { texto: "Concluiu o curso", cor: "bg-amber-100 text-amber-900" };
  if (f.prioridade === 3) return { texto: "Estudando", cor: "bg-marca-50 text-marca-700" };
  return null;
}

export default async function Suporte({ searchParams }: Props) {
  await exigirAdmin("mensagens");
  const q = await searchParams;
  const ver = q.ver === "outros" || q.ver === "resolvidas" ? q.ver : "prioritarios";
  const tipo = q.tipo ?? "";
  const [novas, resolvidas, loja] = await Promise.all([
    listarMensagens("nova"),
    ver === "resolvidas" ? listarMensagens("resolvida") : null,
    obterConfigLoja().catch(() => null),
  ]);
  // Conta do Gmail usada para responder: o e-mail de contato da loja (Configurações da loja).
  const conta = loja?.emailContato?.trim() || "contato@tecpromultiensino.com.br";
  const doSuporte = [...novas.lista, ...(resolvidas?.lista ?? [])].filter((m) => canalDaMensagem(m) === "suporte");
  const { fila, falhou } = await filaDeAtendimento(doSuporte);
  const posicao = (id: number) => fila.get(id)!;
  const abertas = doSuporte.filter((m) => m.status === "nova");
  // A ordenação mantém as mais recentes primeiro dentro de cada posição.
  const prioritarios = abertas.filter((m) => posicao(m.id).prioridade < 4).sort((a, b) => posicao(a.id).prioridade - posicao(b.id).prioridade);
  const outros = abertas.filter((m) => posicao(m.id).prioridade === 4);
  const daLista = ver === "resolvidas" ? doSuporte.filter((m) => m.status === "resolvida") : ver === "outros" ? outros : prioritarios;
  const lista = daLista.filter((m) => !tipo || m.tipo === tipo);

  return (
    <>
      <Titulo>Suporte aos alunos</Titulo>
      {novas.tabelaFaltando && <AvisoSql arquivo="mensagens-ajuda.sql" />}
      {falhou && <p className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Não deu para conferir as compras e as aulas agora. A lista pode estar incompleta: atualize a página em instantes.</p>}

      <FiltrosMensagens
        caminho={CAMINHO} ver={ver} tipo={tipo} mensagens={daLista}
        listas={[{ id: "prioritarios", rotulo: "Prioritários", n: prioritarios.length }, { id: "outros", rotulo: "Outros", n: outros.length }, { id: "resolvidas", rotulo: "Resolvidas" }]}
      />

      <div id="lista" className="mt-4 scroll-mt-20">
        {!lista.length ? (
          <Vazio>{ver === "resolvidas" || tipo ? "Nenhuma mensagem aqui." : "Nenhuma mensagem nova. Tudo em dia!"}</Vazio>
        ) : (
          <>
            <CaixaDeMensagens>{cortarLista(lista, quantosMostrar(q)).map((m) => <CartaoMensagem key={m.id} m={m} conta={conta} motivo={posicao(m.id).motivo} etiqueta={etiqueta(posicao(m.id))} />)}</CaixaDeMensagens>
            <VerMais total={lista.length} caminho={CAMINHO} q={q} ancora="lista" />
          </>
        )}
      </div>
    </>
  );
}

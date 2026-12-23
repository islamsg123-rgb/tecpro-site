import type { Metadata } from "next";
import { exigirAdmin } from "@/lib/admin";
import { obterConfigLoja } from "@/lib/dados";
import { listarMensagens } from "@/lib/dados/mensagens";
import { canalDaMensagem } from "@/lib/suporte";
import { AvisoSql, Titulo, Vazio } from "@/components/admin/Blocos";
import { CaixaDeMensagens, CartaoMensagem } from "@/components/admin/CartaoMensagem";
import { FiltrosMensagens } from "@/components/admin/FiltrosMensagens";
import { cortarLista, quantosMostrar, VerMais } from "@/components/admin/ListaCurta";

export const metadata: Metadata = { title: "Problemas relatados" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | undefined>> };

const CAMINHO = "/admin/mensagens/problemas";

/** O que chega pelo botão "Relatar problema" (loja e outras páginas), sem fila: do mais recente para o mais antigo. */
export default async function Problemas({ searchParams }: Props) {
  await exigirAdmin("mensagens");
  const q = await searchParams;
  const ver = q.ver === "resolvidas" ? "resolvidas" : "novas";
  const tipo = q.tipo ?? "";
  const [{ lista: todas, tabelaFaltando }, loja] = await Promise.all([
    listarMensagens(ver === "novas" ? "nova" : "resolvida"),
    obterConfigLoja().catch(() => null),
  ]);
  const conta = loja?.emailContato?.trim() || "contato@tecpromultiensino.com.br";
  const doCanal = todas.filter((m) => canalDaMensagem(m) === "problema");
  const lista = doCanal.filter((m) => !tipo || m.tipo === tipo);

  return (
    <>
      <Titulo>Problemas relatados</Titulo>
      {tabelaFaltando && <AvisoSql arquivo="mensagens-ajuda.sql" />}
      <FiltrosMensagens
        caminho={CAMINHO} ver={ver} tipo={tipo} mensagens={doCanal}
        listas={[{ id: "novas", rotulo: "Novas", n: ver === "novas" ? doCanal.length : undefined }, { id: "resolvidas", rotulo: "Resolvidas" }]}
      />
      <div id="lista" className="mt-4 scroll-mt-20">
        {!lista.length ? (
          <Vazio>{ver === "novas" ? "Nenhum problema novo. Tudo em dia!" : "Nenhuma mensagem aqui."}</Vazio>
        ) : (
          <>
            <CaixaDeMensagens>{cortarLista(lista, quantosMostrar(q)).map((m) => <CartaoMensagem key={m.id} m={m} conta={conta} />)}</CaixaDeMensagens>
            <VerMais total={lista.length} caminho={CAMINHO} q={q} ancora="lista" />
          </>
        )}
      </div>
    </>
  );
}

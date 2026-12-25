import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAluno } from "@/lib/area-aluno";
import { acessoVendaCarteirinha, OPCOES_CARTEIRINHA, requisitosCarteirinha, validadeCarteirinha } from "@/lib/carteirinha-venda";
import { obterAluno } from "@/lib/dados";
import { dadosExtrasAluno } from "@/lib/dados/painel";
import { PedidoCarteirinha } from "@/components/aluno/PedidoCarteirinha";
import { IconeCheck, IconeChevron } from "@/components/Icones";

export const metadata: Metadata = { title: "Pedir carteirinha", robots: { index: false } };

function Passo({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="flex items-center gap-3 text-xl font-bold text-marca-900">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-marca-900 text-sm text-laranja-500">{n}</span>
        {titulo}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default async function PedirCarteirinha() {
  const aluno = await exigirAluno();
  const acesso = await acessoVendaCarteirinha();
  if (!acesso) notFound();
  const [{ temCertificado, emAndamento, cumpre }, registro, extras] = await Promise.all([
    requisitosCarteirinha(aluno.email),
    obterAluno(aluno.email).catch(() => null),
    dadosExtrasAluno(aluno.email).catch(() => null),
  ]);
  const requisitos = [
    { ok: temCertificado, texto: "Ter emitido pelo menos 1 certificado" },
    { ok: emAndamento.length > 0, texto: "Estar estudando um curso" },
  ];
  // Quem testa pelo painel vê a tela inteira, mesmo sem cumprir os requisitos.
  const mostrarPedido = cumpre || acesso === "previa";

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link prefetch={false} href="/minha-conta" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-marca-900">
        <IconeChevron className="h-4 w-4 rotate-90" /> Meus cursos
      </Link>
      {acesso === "previa" && (
        <p className="mt-4 rounded-2xl border border-laranja-500/40 bg-laranja-300/20 p-4 text-sm text-marca-900">
          <strong>Venda desligada.</strong> Só você, pelo painel, vê esta tela. O pagamento abaixo é de verdade.
        </p>
      )}
      <h1 className="mt-4 text-3xl font-extrabold text-marca-900 sm:text-4xl">Carteirinha de estudante</h1>
      <p className="mt-2 text-slate-600">Emitida pela FESN. Pedindo hoje, vale até {validadeCarteirinha()}.</p>

      {!cumpre && (
        <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-6">
          <p className="font-bold text-marca-900">Para pedir, você precisa:</p>
          <ul className="mt-3 space-y-2">
            {requisitos.map((r) => (
              <li key={r.texto} className="flex items-center gap-2 text-slate-700">
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${r.ok ? "bg-green-600 text-white" : "border-2 border-slate-300"}`}>
                  {r.ok && <IconeCheck className="h-3.5 w-3.5" />}
                </span>
                {r.texto} <span className={`text-sm font-bold ${r.ok ? "text-green-700" : "text-slate-400"}`}>· {r.ok ? "feito" : "falta"}</span>
              </li>
            ))}
          </ul>
          <Link prefetch={false} href={emAndamento.length ? "/minha-conta" : "/cursos?tipo=gratuitos"} className="mt-5 inline-block rounded-full bg-laranja-500 px-6 py-3 font-bold text-marca-900 hover:bg-laranja-400">
            {emAndamento.length ? "Continuar estudando" : "Ver cursos grátis"}
          </Link>
        </div>
      )}

      {mostrarPedido && (
        <>
          <Passo n={1} titulo="Baixe o comprovante de matrícula">
            {emAndamento.length ? (
              <>
                <p className="text-sm text-slate-600">A FESN pede este documento depois do pagamento.</p>
                <ul className="mt-3 space-y-3">
                  {emAndamento.map((c) => (
                    <li key={c.curso.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4">
                      <span className="font-semibold text-marca-900">{c.curso.nome}</span>
                      <a href={`/minha-conta/carteirinha/comprovante?curso=${encodeURIComponent(c.curso.slug)}`} className="rounded-full bg-marca-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-marca-800">
                        Baixar PDF
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm text-slate-600">Aparece aqui quando houver um curso em andamento.</p>
            )}
          </Passo>

          <Passo n={2} titulo="Escolha e pague">
            <PedidoCarteirinha
              opcoes={OPCOES_CARTEIRINHA}
              nome={registro?.nome ?? ""}
              email={aluno.email}
              telefone={extras?.telefone ?? ""}
            />
          </Passo>

          <Passo n={3} titulo="Envie seus documentos para a FESN">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 text-slate-700">
              <p>Depois do pagamento, a FESN manda um formulário para o seu e-mail. Tenha em mãos:</p>
              <ul className="mt-3 space-y-2 text-sm">
                {["Comprovante de matrícula (o PDF do passo 1)", "Documento com foto", "Uma foto do seu rosto"].map((t) => (
                  <li key={t} className="flex gap-2"><IconeCheck className="h-5 w-5 shrink-0 text-green-600" /> {t}</li>
                ))}
              </ul>
            </div>
          </Passo>

          <p className="mt-8 text-sm text-slate-500">
            A análise e a emissão são feitas pela FESN. A meia-entrada segue a Lei 12.933/2013 e a conferência de cada evento, por isso a Tecpro não garante a aceitação em todos os lugares.
            Dúvidas sobre o pedido:{" "}
            <a href="mailto:suporte@fesn.org.br" className="font-semibold text-marca-700 underline">suporte@fesn.org.br</a>.
          </p>
        </>
      )}
    </div>
  );
}

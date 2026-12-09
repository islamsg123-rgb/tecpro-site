import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/lib/admin";
import { listarAlunos, obterConfigLoja } from "@/lib/dados";
import { telefonesDosAlunos } from "@/lib/lembretes";
import { linkEmitirCertificado, linkWhatsapp, mensagemCertificado } from "@/lib/whatsapp-certificado";
import { BotaoWhatsCertificado } from "@/components/admin/BotaoWhatsCertificado";
import { chaveChamada, listarChamadasCertificado } from "@/lib/whatsapp-chamadas";
import { formatarPreco } from "@/lib/formatar";
import { listarFormados } from "@/lib/painel-resumo";
import { dataCurta, Numero, Titulo } from "@/components/admin/Blocos";
import { BotaoExportar } from "@/components/admin/BotaoExportar";
import { Dica } from "@/components/admin/Dica";
import { cortarLista, quantosMostrar, VerMais } from "@/components/admin/ListaCurta";
import { CLASSE_CABECALHO_TABELA, CLASSE_CAIXA, FiltroAbas, Iniciais } from "@/components/admin/Visual";

export const metadata: Metadata = { title: "Formados" };
export const dynamic = "force-dynamic";

export default async function Formados({ searchParams }: { searchParams: Promise<{ lista?: string; filtro?: string }> }) {
  const acesso = await exigirAdmin("alunos");
  const [formados, alunos, telefones, loja, chamadas] = await Promise.all([
    listarFormados(), listarAlunos(50_000), telefonesDosAlunos().catch(() => new Map<string, string>()), obterConfigLoja(),
    listarChamadasCertificado(),
  ]);
  const { lista, filtro = "" } = await searchParams;
  const nomes = new Map(alunos.map((a) => [a.email, a.nome]));
  const nome = (email: string) => nomes.get(email) ?? email;
  const precos = { individual: loja.precoCertIndividual, essencial: loja.precoCertEssencial, profissional: loja.precoCertProfissional };
  const mensagemPara = (f: (typeof formados)[number]) =>
    mensagemCertificado({ nome: nome(f.email), curso: f.cursoNome, link: linkEmitirCertificado(f.cursoSlug), precos });
  const exemplo = formados.find((f) => f.faltaPagarCertificado);
  const emitidos = formados.filter((f) => f.certificado).length;
  const faltaPagar = formados.filter((f) => f.faltaPagarCertificado).length;
  const podeEmitir = formados.filter((f) => !f.certificado && !f.faltaPagarCertificado).length;
  const gratis = formados.filter((f) => f.precoCertificadoCentavos !== null);
  const conversao = gratis.length ? Math.round((gratis.filter((f) => !f.faltaPagarCertificado).length / gratis.length) * 100) : null;
  const FILTROS_F = [
    { id: "", rotulo: "Todos", n: formados.length, ok: () => true },
    { id: "pagar", rotulo: "Falta pagar", n: faltaPagar, ok: (f: (typeof formados)[number]) => f.faltaPagarCertificado },
    { id: "emitir", rotulo: "Pode emitir", n: podeEmitir, ok: (f: (typeof formados)[number]) => !f.certificado && !f.faltaPagarCertificado },
    { id: "emitido", rotulo: "Com certificado", n: emitidos, ok: (f: (typeof formados)[number]) => Boolean(f.certificado) },
  ];
  const filtroAtual = FILTROS_F.find((x) => x.id === filtro) ?? FILTROS_F[0];
  const mostrados = formados.filter(filtroAtual.ok);

  return (
    <>
      <Titulo acao={<BotaoExportar tipo="certificados" />}>
        Formados
      </Titulo>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Numero rotulo="Cursos concluídos" valor={String(formados.length)} detalhe={`${new Set(formados.map((f) => f.email)).size} pessoas`} dica="Quantos cursos foram terminados (todas as aulas feitas). Embaixo, quantas pessoas diferentes concluíram." />
        <Numero rotulo="Certificados emitidos" valor={String(emitidos)} cor="verde" href="/admin/certificados" dica="Certificados que já foram gerados e têm código de validação." />
        <Numero rotulo="Conversão do certificado" valor={conversao === null ? "—" : `${conversao}%`} detalhe="de quem concluiu curso grátis, pagou" cor={conversao !== null && conversao >= 25 ? "verde" : "laranja"} dica="Dos cursos grátis concluídos, quantos já tiveram o certificado pago. Os e-mails do certificado e o prazo de 30 dias trabalham para subir este número." />
        <Numero rotulo="Falta pagar o certificado" valor={String(faltaPagar)} cor="laranja" href="/admin/alunos/formados?filtro=pagar#lista" dica="Alunos que concluíram um curso grátis e ainda não pagaram o certificado." />
      </div>
      {exemplo && (
        <details className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm">
          <summary className="cursor-pointer font-semibold text-emerald-900">Ver a mensagem que vai no botão Chamar no WhatsApp</summary>
          <p className="mt-2 text-xs text-emerald-900/80">Aparece em quem está com <strong>falta pagar</strong>. O nome, o curso e o link mudam para cada aluno. O link leva direto para a página de emitir o certificado daquele curso (se o aluno não estiver logado, ele entra e volta para lá).</p>
          <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-white p-4 font-sans text-[13px] leading-relaxed text-slate-700 ring-1 ring-emerald-100">{mensagemPara(exemplo)}</pre>
        </details>
      )}
      <div id="lista" className={`scroll-mt-24 ${CLASSE_CAIXA}`}>
      <div className="border-b border-slate-100 p-4">
        <FiltroAbas abas={FILTROS_F.map((x) => ({ rotulo: x.rotulo, conta: x.n, ativo: x.id === filtroAtual.id, href: x.id ? `/admin/alunos/formados?filtro=${x.id}#lista` : "/admin/alunos/formados#lista" }))} />
      </div>
      {!mostrados.length ? (
        <p className="p-10 text-center text-slate-500">{formados.length ? "Ninguém neste filtro." : "Ninguém concluiu um curso ainda."}</p>
      ) : (
        <div><div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className={CLASSE_CABECALHO_TABELA}>
              <tr>
                <th className="px-5 py-3 font-semibold">Aluno</th>
                <th className="px-5 py-3 font-semibold">Curso</th>
                <th className="px-5 py-3 font-semibold">Certificado</th>
                <th className="px-5 py-3 font-semibold">Emitido em</th>
                <th className="px-5 py-3 font-semibold">Chamar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cortarLista(mostrados, quantosMostrar({ lista })).map((f) => (
                <tr key={`${f.email}|${f.cursoId}`} className="hover:bg-marca-50/50">
                  <td className="px-5 py-3">
                    <Link href={`/admin/alunos/ficha?email=${encodeURIComponent(f.email)}`} className="flex items-center gap-3">
                      <Iniciais nome={f.certificado?.nomeAluno ?? nome(f.email)} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-marca-900 hover:underline">{f.certificado?.nomeAluno ?? nome(f.email)}</span>
                        <span className="block truncate text-xs text-slate-500">{f.email}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-5 py-3 text-slate-700">{f.cursoNome}</td>
                  <td className="px-5 py-3">
                    {f.certificado ? (
                      <Dica temLink texto="Certificado já emitido. Este é o código de validação. Clique para abrir a página que confirma que ele é verdadeiro.">
                        <Link href={`/validar/${f.certificado.codigo}`} className="rounded-full bg-green-100 px-2.5 py-1 font-mono text-xs font-semibold text-green-800">{f.certificado.codigo}</Link>
                      </Dica>
                    ) : f.faltaPagarCertificado ? (
                      <Dica texto="Concluiu um curso grátis. O certificado é pago e o aluno ainda não pagou. Aparece aqui mesmo que ele não tenha clicado em emitir.">
                        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">falta pagar {f.precoCertificadoCentavos ? formatarPreco(f.precoCertificadoCentavos) : ""}</span>
                      </Dica>
                    ) : (
                      <Dica texto="Certificado liberado (curso pago ou certificado já pago), mas o aluno ainda não clicou para gerar.">
                        <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-800">pode emitir</span>
                      </Dica>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-slate-500">{dataCurta(f.certificado?.emitidoEm)}</td>
                  <td className="px-5 py-3">
                    {f.faltaPagarCertificado ? (
                      <BotaoWhatsCertificado email={f.email} cursoId={f.cursoId} chamadas={chamadas.get(chaveChamada(f.email, f.cursoId))} url={telefones.get(f.email.trim().toLowerCase()) ? linkWhatsapp(telefones.get(f.email.trim().toLowerCase())!, mensagemPara(f)) : null} />
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-100 pb-4"><VerMais total={mostrados.length} caminho="/admin/alunos/formados" q={{ lista, filtro: filtro || undefined }} ancora="lista" /></div>
        </div>
      )}
      </div>
    </>
  );
}

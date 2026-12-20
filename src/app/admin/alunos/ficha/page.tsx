import type { Metadata } from "next";
import Link from "next/link";
import { cursosDoAluno } from "@/lib/area-aluno";
import { situacaoCertificado, type EstadoCertificado } from "@/lib/certificados";
import { atividadesDoAluno, certificadosDoEmail, obterAluno, obterConfigLoja, saldoCreditos } from "@/lib/dados";
import { linkEmitirCertificado, linkWhatsapp, mensagemCertificado } from "@/lib/whatsapp-certificado";
import { BotaoWhatsCertificado } from "@/components/admin/BotaoWhatsCertificado";
import { chaveChamada, listarChamadasCertificado } from "@/lib/whatsapp-chamadas";
import { provaDaAula } from "@/lib/provas";
import { dataBR, dataHoraBR, diasDesde } from "@/lib/admin-relatorios";
import { BarraProgresso } from "@/components/aluno/Progresso";
import { eDono, exigirAdmin } from "@/lib/admin";
import { getCursos } from "@/lib/cursos";
import { formatarPreco } from "@/lib/formatar";
import { cobrancasDoEmail, clientePorEmail } from "@/lib/pagamentos";
import { listarCarrinhos } from "@/lib/dados/carrinhos";
import { cursosRetiradosPeloPrazo } from "@/lib/prazo-certificado";
import { cursosRemovidos, dadosExtrasAluno, listarPesquisas, obterFuncionario } from "@/lib/dados/painel";
import { ESTADOS } from "@/lib/estados";
import { DIAS_PARA_INATIVO } from "@/lib/painel-resumo";
import { TabelaVendas } from "@/components/admin/TabelaVendas";
import { EtiquetaAluno } from "@/components/admin/Blocos";
import { adicionarCursoAluno, corrigirNomeCertificadoAcao, corrigirDatasCertificadoAcao, removerCursoAluno, salvarDadosAlunoAcao, excluirAlunoAcao, acaoNoCursoAluno, desfazerAulaLiberada } from "../../acoes";
import { aulasDaLiberacao, aulasLiberadasDoAluno, type AulaLiberada } from "@/lib/dados/aulas-liberadas";
import { AcoesNoCurso } from "@/components/admin/AcoesNoCurso";
import { situacaoDaAula, type SituacaoAula } from "@/lib/regras-aula";
import { AvisoVisivel } from "@/components/AvisoVisivel";
import type { CursoDoAluno } from "@/lib/area-aluno";
import { IconeChevron } from "@/components/Icones";
import { Dica } from "@/components/admin/Dica";
import { SenhaDoAluno } from "@/components/admin/SenhaDoAluno";
import { aceitesDoAluno } from "@/lib/dados/aceite-termos";
import { versaoPorExtenso } from "@/lib/termos";
import { situacaoSenha } from "@/lib/dados/senha-aluno";
import { SITE_OFICIAL } from "@/lib/site";
import { datasCorrigidas, isoParaDia } from "@/lib/datas-certificado";
import { HistoricoEmails } from "@/components/admin/HistoricoEmails";
import { emailsDoAluno, semearEmailsDemo } from "@/lib/dados/emails";
import { Itens, Recolhivel } from "@/components/ListaRecolhida";
import { BotaoSegurar } from "@/components/animacoes/BotaoSegurar";

export const metadata: Metadata = { title: "Ficha do aluno" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ email?: string; salvo?: string; erro?: string; curso?: string; acao?: string; n?: string }> };

const avisos: Record<string, [string, boolean]> = {
  "salvo:dados": ["Dados salvos.", true],
  "salvo:cert-nome": ["Nome corrigido no cadastro e no certificado. O código de validação continua o mesmo; o PDF e a página de validação já mostram o nome novo.", true],
  "salvo:cert-email": ["Nome corrigido no cadastro e no certificado, e o PDF corrigido foi enviado para o e-mail do aluno. O código de validação continua o mesmo.", true],
  "salvo:cert-sem-email": ["Nome corrigido no certificado, mas o e-mail com o PDF não saiu. Use o botão Baixar PDF abaixo e mande pelo WhatsApp, ou tente reenviar de novo.", false],
  "salvo:cert-erro": ["Os dados foram salvos, mas não deu para corrigir o nome no certificado agora. Tente de novo na seção Certificados emitidos.", false],
  "erro:cert-erro": ["Não deu para corrigir o nome no certificado agora. Tente de novo em instantes.", false],
  "erro:cert-sem-nome": ["Preencha o nome do aluno em Dados do aluno e salve antes.", false],
  "salvo:datas": ["Datas corrigidas no certificado. O código de validação continua o mesmo; o PDF e a página de validação já mostram as datas novas.", true],
  "salvo:datas-email": ["Datas corrigidas no certificado, e o PDF corrigido foi enviado para o e-mail do aluno.", true],
  "salvo:datas-original": ["O certificado voltou às datas originais.", true],
  "salvo:datas-original-email": ["O certificado voltou às datas originais, e o PDF foi enviado para o e-mail do aluno.", true],
  "salvo:datas-sem-email": ["Datas salvas, mas o e-mail com o PDF não saiu. Use o botão Baixar PDF e mande pelo WhatsApp.", false],
  "erro:datas-conclusao": ["Preencha a data de conclusão.", false],
  "erro:datas-futuro": ["As datas não podem ser depois de hoje.", false],
  "erro:datas-ordem": ["A data de início precisa ser antes da data de conclusão.", false],
  "erro:datas-motivo": ["Escreva o motivo da correção (fica guardado na ficha).", false],
  "erro:datas-erro": ["Não deu para corrigir as datas agora. Tente de novo em instantes.", false],
  "salvo:curso": ["Curso liberado para o aluno.", true],
  "salvo:removido": ["Curso removido. O aluno não vê mais esse curso (dá para devolver abaixo).", true],
  "salvo:devolvido": ["Curso devolvido ao aluno.", true],
  "salvo:novo": ["Aluno cadastrado e curso liberado.", true],
  "salvo:liberada": ["Aula liberada. A próxima aula já está aberta para o aluno.", true],
  "salvo:pulo": ["Pronto. O aluno já está na aula nova.", true],
  "salvo:concluido": ["Curso concluído para o aluno. Os e-mails do certificado saem normalmente.", true],
  "salvo:certificado": ["Certificado emitido. O PDF foi para o e-mail do aluno.", true],
  "erro:pulo": ["O aluno já passou dessa aula. Atualize a página e confira.", false],
  "erro:ja-concluido": ["Este curso já estava concluído.", false],
  "erro:ja-certificado": ["O certificado deste curso já foi emitido.", false],
  "erro:sem-permissao-acoes": ["Você não tem permissão para pular aula, concluir ou certificar. Peça ao dono em Funcionários.", false],
  "erro:cert-sem-nome-acao": ["Preencha o nome do aluno em Dados do aluno e salve antes de certificar.", false],
  "erro:certificar": ["Não deu para emitir o certificado agora. Tente de novo em instantes.", false],
  "erro:acao": ["Não deu para fazer isso agora. Atualize a página e tente de novo.", false],
  "salvo:desfeita": ["Liberação desfeita. A aula voltou a ficar pendente para o aluno.", true],
  "erro:liberar": ["Esta aula não é mais a aula atual do aluno (ele pode ter avançado). Atualize a página e confira.", false],
  "erro:desfazer-certificado": ["O certificado deste curso já foi emitido, então a liberação não pode mais ser desfeita.", false],
  "erro:cpf": ["CPF inválido.", false],
  "erro:telefone": ["Telefone inválido.", false],
  "erro:colunas": ["Falta rodar o SQL novo no Supabase (painel-completo.sql) para salvar isso.", false],
  "erro:excluir-dono": ["Só o dono do site pode excluir alunos.", false],
  "erro:excluir-admin": ["Não é possível excluir o dono do site nem a sua própria conta.", false],
  "erro:excluir-funcionario": ["Esta pessoa é funcionária do painel. Tire-a da aba Funcionários antes de excluir.", false],
  "erro:excluir-confirmacao": ["O e-mail digitado não confere. Nada foi excluído.", false],
  "erro:excluir-demo": ["No modo demonstração não dá para excluir alunos.", false],
  "erro:excluir-falhou": ["Não foi possível excluir agora (o banco não respondeu). Tente de novo; se continuar, veja a aba Diagnóstico.", false],
  "erro:banco": ["Não foi possível salvar agora.", false],
  "erro:curso": ["Escolha um curso.", false],
  "erro:matricula": ["A Escola Avançada não aceitou a matrícula. Veja o motivo em Alunos > Últimas tentativas de matrícula (no fim da página Alunos). Se faltar CPF ou telefone, preencha os dados acima.", false],
};

const nomeEtapa: Record<string, string> = { inicio: "abriu a aula", video: "assistiu ao vídeo", prova: "passou na prova", teste: "curso concluído pelo modo teste" };
const nomeCert: Record<EstadoCertificado, [string, string, string]> = {
  em_andamento: ["Em andamento", "bg-slate-100 text-slate-600", "O aluno ainda não terminou todas as aulas deste curso."],
  aguardando_pagamento: ["Concluiu, falta pagar", "bg-amber-100 text-amber-800", "Concluiu um curso grátis. O certificado é pago e o aluno ainda não pagou."],
  disponivel: ["Pode emitir", "bg-blue-100 text-blue-800", "Certificado liberado (curso pago ou certificado já pago), mas o aluno ainda não clicou para gerar."],
  emitido: ["Emitido", "bg-green-100 text-green-800", "Certificado já gerado. Clique no código ao lado para ver a validação."],
};

export default async function Ficha({ searchParams }: Props) {
  const acesso = await exigirAdmin("alunos");
  const params = await searchParams;
  const email = String(params.email ?? "").trim().toLowerCase();
  const [registro, { lista: carrinhosTodos }] = await Promise.all([email ? obterAluno(email) : null, listarCarrinhos(50_000)]);
  const carrinhos = carrinhosTodos.filter((c) => c.email === email);
  if (!email || (!registro && !carrinhos.length)) {
    return (
      <>
        <Voltar />
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">Aluno não encontrado.</p>
      </>
    );
  }

  const [cursos, atividades, extras, asaas, pagamentos, removidos, todosCursos, { lista: pesquisasTodas }, loja, chamadasWhats, retiradosPrazo, aceites] = await Promise.all([
    registro ? cursosDoAluno(email).catch(() => null) : Promise.resolve([]),
    atividadesDoAluno(email),
    dadosExtrasAluno(email),
    clientePorEmail(email),
    cobrancasDoEmail(email).catch(() => null),
    cursosRemovidos(email),
    getCursos(),
    listarPesquisas(500),
    obterConfigLoja(),
    listarChamadasCertificado(),
    cursosRetiradosPeloPrazo(email),
    aceitesDoAluno(email).catch(() => null),
  ]);
  const [emitidos, datasCert] = await Promise.all([certificadosDoEmail(email).catch(() => null), datasCorrigidas()]);
  const hojeDia = isoParaDia(new Date().toISOString());
  const diaIso = (d: string) => `${d}T12:00:00-03:00`;
  const pesquisas = pesquisasTodas.filter((p) => p.email === email);
  // Mais avançados primeiro; empate: o que teve atividade mais recente.
  const ultimaNo = (id: string) => atividades.find((x) => x.cursoId === id)?.quando ?? "";
  cursos?.sort((a, b) => b.pct - a.pct || ultimaNo(b.curso.id).localeCompare(ultimaNo(a.curso.id)));
  const certs = cursos ? await Promise.all(cursos.map((c) => situacaoCertificado(email, c))) : [];
  const liberadas = await aulasLiberadasDoAluno(email).catch(() => [] as AulaLiberada[]);
  // Aula em que o aluno está parado em cada curso (a primeira que falta).
  const atuais = cursos
    ? await Promise.all(cursos.map((c) => (c.feitas < c.total ? situacaoDaAula(email, c, c.liberadaAte).catch(() => null) : null)))
    : [];
  const creditos = await saldoCreditos(email).catch(() => 0);
  const ultima = atividades[0]?.quando ?? null;
  const dias = diasDesde(ultima);
  const situacao = dias === null ? "interessado" : dias >= DIAS_PARA_INATIVO ? "inativo" : "ativo";
  const nome = registro?.nome ?? carrinhos[0]?.nome ?? asaas?.nome ?? email;
  const telefone = extras.telefone ?? asaas?.telefone ?? carrinhos.find((c) => c.telefone)?.telefone ?? "";
  const precosCert = { individual: loja.precoCertIndividual, essencial: loja.precoCertEssencial, profissional: loja.precoCertProfissional };
  const whatsCertificado = (curso: { nome: string; slug: string }) =>
    telefone ? linkWhatsapp(telefone, mensagemCertificado({ nome, curso: curso.nome, link: linkEmitirCertificado(curso.slug), precos: precosCert })) : null;
  const cpf = extras.cpf ?? asaas?.cpf ?? "";
  const nomeCurso = (id: string) => todosCursos.find((c) => c.id === id)?.nome ?? `curso ${id}`;
  const idsAtuais = new Set((cursos ?? []).map((c) => c.curso.id));
  const paraAdicionar = [...todosCursos].filter((c) => !idsAtuais.has(c.id)).sort((a, b) => a.nome.localeCompare(b.nome));
  const pagos = (pagamentos ?? []).filter((p) => p.situacao === "pago");
  const avisoBase = params.salvo ? avisos[`salvo:${params.salvo}`] : params.erro ? avisos[`erro:${params.erro}`] : null;
  const avisoGeral: [string, boolean] | null = params.salvo === "pulo" && params.n ? [`Pronto. O aluno já está na aula ${Number(params.n) || ""}.`, true] : avisoBase;
  // Aviso de liberar/desfazer aula aparece dentro do cartão do curso, não no topo.
  const doCertificado = /^(cert-|datas)/.test(String(params.salvo ?? params.erro ?? ""));
  const aviso = params.curso || doCertificado ? null : avisoGeral;
  const avisoAcao = params.curso && params.acao ? avisoGeral : null;
  const avisoCurso = params.curso && !params.acao ? avisoGeral : null;
  const campo = "mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-normal";
  const funcionario = await obterFuncionario(email).catch(() => null);
  const senha = await situacaoSenha(email).catch(() => null);
  semearEmailsDemo(email);
  const emails = await emailsDoAluno(email).catch(() => null);
  const nomeMudanca = { criada: "Senha criada pelo painel", trocada: "Senha trocada pelo painel", email: "E-mail para criar a senha enviado pelo painel" } as const;
  const senhaProtegida = eDono(email)
    ? "Este e-mail é do dono do site. A senha dele só pode ser trocada em Minha senha, pela própria pessoa."
    : funcionario ? "Esta pessoa é funcionária do painel. Por segurança, ela mesma troca a senha em Minha senha."
    : null;
  const protegido =
    email === acesso.email.toLowerCase() ? "Esta é a sua própria conta. Ela não pode ser excluída por aqui."
    : eDono(email) ? "Este e-mail é do dono do site e não pode ser excluído por aqui."
    : funcionario ? "Esta pessoa é funcionária do painel. Para excluí-la, tire-a primeiro da aba Funcionários."
    : null;

  const tituloAula = (cursoId: string, aulaId: string) => {
    const c = cursos?.find((x) => x.curso.id === cursoId);
    const [id, etapa] = aulaId.split("#");
    const aula = c?.aulas.find((a) => a.id === id);
    return { curso: c?.curso.nome ?? nomeCurso(cursoId), aula: aula?.titulo ?? `aula ${id}`, etapa: etapa ? nomeEtapa[etapa] ?? etapa : "concluiu a aula" };
  };

  // Histórico: o que o aluno fez + as aulas liberadas (e desfeitas) pelo painel, com quem e por quê.
  type LinhaHistorico = { quando: string; etapa: string; aula: string; curso: string; extra?: string; painel?: boolean };
  const historico: LinhaHistorico[] = [
    // A aula liberada pelo painel não aparece também como "concluiu a aula" (não foi o aluno que concluiu).
    ...atividades.slice(0, 100)
      .filter((a) => !liberadas.some((l) => !l.desfeitaEm && l.cursoId === a.cursoId && aulasDaLiberacao(l).includes(a.aulaId)))
      .map((a) => ({ quando: a.quando, ...tituloAula(a.cursoId, a.aulaId) })),
    ...liberadas.flatMap((l) => {
      const base = { aula: textoLiberacao(l), curso: l.cursoNome, painel: true };
      const etapa = l.tipo === "pulo" ? "pulou de aula pelo painel" : l.tipo === "concluir" ? "curso concluído pelo painel" : l.tipo === "certificado" ? "certificado emitido pelo painel" : "aula liberada pelo painel";
      const linhas: LinhaHistorico[] = [{ ...base, quando: l.quando, etapa: `${etapa} · por ${l.quem}`, extra: l.motivo ? `Motivo: ${l.motivo}` : undefined }];
      if (l.desfeitaEm) linhas.push({ ...base, quando: l.desfeitaEm, etapa: `liberação desfeita · por ${l.desfeitaPor ?? "?"}` });
      return linhas;
    }),
  ].sort((a, b) => b.quando.localeCompare(a.quando));

  return (
    <>
      <Voltar />
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-marca-900 sm:text-[28px]">{nome}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <EtiquetaAluno s={situacao} />
            {email}{registro ? ` · código na Escola Avançada ${registro.eaUsuarioId}` : " · ainda sem matrícula"}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          {creditos > 0 && (
            <p className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-green-800">
              Certificados no pacote: <strong>{creditos}</strong>
            </p>
          )}
          <p className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-600">
            Total pago: <strong className="text-marca-900">{formatarPreco(pagos.reduce((s, p) => s + p.valorCentavos, 0))}</strong>
          </p>
          <p className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-600">
            Última atividade: <strong className="text-marca-900">{ultima ? `${dataHoraBR(ultima)} (${dias === 0 ? "hoje" : dias === 1 ? "ontem" : `há ${dias} dias`})` : "nunca estudou"}</strong>
          </p>
          {telefone && (
            <a href={`https://wa.me/${telefone.replace(/\D/g, "").length <= 11 ? "55" : ""}${telefone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="rounded-2xl bg-emerald-600 px-4 py-3 font-semibold text-white hover:bg-emerald-700">
              WhatsApp
            </a>
          )}
        </div>
      </div>

      {aviso && (
        <p className={`mt-6 rounded-2xl border p-4 text-sm ${aviso[1] ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700"}`}>{aviso[0]}</p>
      )}

      <h2 id="dados" className="mt-10 scroll-mt-24 text-xl font-bold text-marca-900">Dados do aluno</h2>
      <form action={salvarDadosAlunoAcao} className="mt-4 grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm sm:grid-cols-2">
        <input type="hidden" name="email" value={email} />
        <label className="font-semibold text-marca-900">Nome<input name="nome" defaultValue={registro?.nome ?? nome} disabled={!registro} className={campo} /></label>
        {registro && emitidos && emitidos.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-marca-900 sm:col-span-2">
            <label className="flex items-start gap-2 font-semibold">
              <input type="checkbox" name="corrigirCertificados" className="mt-0.5 size-4 accent-laranja-500" />
              <span>Corrigir o nome também {emitidos.length === 1 ? "no certificado já emitido" : `nos ${emitidos.length} certificados já emitidos`}</span>
            </label>
            <label className="mt-2 flex items-start gap-2 pl-6">
              <input type="checkbox" name="reenviarCertificados" defaultChecked className="mt-0.5 size-4 accent-laranja-500" />
              <span>Mandar o certificado corrigido (PDF) para o e-mail do aluno</span>
            </label>
            <p className="mt-2 pl-6 text-slate-600">Marque só quando o aluno pedir a correção. O código de validação continua o mesmo e nada é cobrado de novo.</p>
          </div>
        )}
        <label className="font-semibold text-marca-900">E-mail (login)<input value={email} readOnly className={`${campo} bg-slate-50`} /></label>
        <label className="font-semibold text-marca-900">CPF<input name="cpf" defaultValue={cpf} disabled={!registro} className={campo} /></label>
        <label className="font-semibold text-marca-900">Telefone / WhatsApp<input name="telefone" defaultValue={telefone} disabled={!registro} className={campo} /></label>
        <label className="font-semibold text-marca-900">Cidade<input name="cidade" defaultValue={extras.cidade ?? ""} disabled={!registro} className={campo} /></label>
        <label className="font-semibold text-marca-900">Estado
          <select name="estado" defaultValue={extras.estado ?? ""} disabled={!registro} className={`${campo} bg-white`}>
            <option value="">—</option>
            {ESTADOS.map(([uf, n]) => <option key={uf} value={uf}>{n}</option>)}
          </select>
        </label>
        <label className="font-semibold text-marca-900 sm:col-span-2">Observações internas <span className="font-normal text-slate-400">(só a equipe vê)</span>
          <textarea name="observacoes" rows={2} defaultValue={extras.observacoes ?? ""} disabled={!registro} className={campo} />
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          {registro ? (
            <button className="rounded-full bg-marca-900 px-6 py-2.5 font-semibold text-white hover:bg-marca-800">Salvar dados</button>
          ) : (
            <p className="text-slate-500">Esta pessoa só preencheu o contato no checkout. Libere um curso abaixo para virar aluno.</p>
          )}
          {extras.colunasFaltando && <p className="text-amber-700">Para salvar todos os dados (incluindo cidade e estado), rode o SQL novo no Supabase.</p>}
          {asaas && <p className="text-xs text-slate-400">CPF e telefone vêm do cadastro de pagamento quando não foram editados aqui.</p>}
        </div>
      </form>

      {senha === null ? (
        <p className="mt-10 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">Não conseguimos consultar a conta de login agora (seção Senha de acesso). Tente de novo em instantes.</p>
      ) : (
        <SenhaDoAluno
          email={email}
          nome={nome}
          telefone={telefone}
          linkEntrar={`${SITE_OFICIAL}/entrar`}
          podeCriar={acesso.dono}
          protegido={senhaProtegida}
          temLogin={senha.temLogin}
          ultimoLogin={senha.ultimoLogin ? dataHoraBR(senha.ultimoLogin) : null}
          historico={senha.historico.map((h) => ({ quando: dataHoraBR(h.quando), texto: `${nomeMudanca[h.tipo] ?? h.tipo} · por ${h.quem}` }))}
        />
      )}

      {emitidos && emitidos.length > 0 && (
        <>
          <h2 id="certificados" className="mt-10 scroll-mt-24 text-xl font-bold text-marca-900">Certificados emitidos</h2>
          {!params.curso && doCertificado && avisoGeral && (
            <AvisoVisivel className={`mt-4 rounded-2xl border p-4 text-sm ${avisoGeral[1] ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700"}`}>{avisoGeral[0]}</AvisoVisivel>
          )}
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {emitidos.map((c) => {
              const nomeCadastro = (registro?.nome ?? "").replace(/\s+/g, " ").trim();
              const diferente = Boolean(nomeCadastro) && nomeCadastro.toLowerCase() !== c.nomeAluno.toLowerCase();
              const dt = datasCert[c.codigo];
              return (
                <li key={c.codigo} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
                  <p className="font-bold text-marca-900">{c.cursoNome}</p>
                  <p className="mt-1 text-slate-500">Emitido em {dataBR(c.emitidoEm)} · <Link href={`/validar/${c.codigo}`} className="font-mono text-marca-700 underline">{c.codigo}</Link></p>
                  <p className="mt-3 text-xs text-slate-500">Nome que aparece no certificado</p>
                  <p className="font-semibold text-marca-900">{c.nomeAluno}</p>
                  <p className="mt-3 text-xs text-slate-500">Datas que aparecem no certificado</p>
                  <p className="font-semibold text-marca-900">
                    {dt?.inicio ? `Início ${dataBR(diaIso(dt.inicio))} · ` : ""}Conclusão {dataBR(dt?.conclusao ? diaIso(dt.conclusao) : c.emitidoEm)}
                  </p>
                  {dt && (
                    <p className="mt-1 text-xs text-slate-500">Corrigidas em {dataHoraBR(dt.quando)} por {dt.quem}{dt.motivo ? ` · Motivo: ${dt.motivo}` : ""}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a href={`/certificados/${c.codigo}/pdf`} target="_blank" rel="noopener" className="rounded-full border border-slate-300 px-4 py-1.5 text-xs font-semibold text-marca-900 hover:bg-slate-50">Baixar PDF</a>
                  </div>
                  <details className="group mt-3 rounded-xl border border-slate-200 text-xs">
                    <summary className="cursor-pointer list-none px-3 py-2 font-semibold text-marca-700 hover:bg-slate-50">Corrigir datas do certificado</summary>
                    <form action={corrigirDatasCertificadoAcao} className="space-y-3 border-t border-slate-200 p-3">
                      <input type="hidden" name="email" value={email} />
                      <input type="hidden" name="codigo" value={c.codigo} />
                      <div className="grid grid-cols-2 gap-3">
                        <label className="block">
                          <span className="text-slate-500">Início do curso</span>
                          <input type="date" name="inicio" defaultValue={dt?.inicio ?? ""} max={hojeDia} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
                        </label>
                        <label className="block">
                          <span className="text-slate-500">Conclusão</span>
                          <input type="date" name="conclusao" required defaultValue={dt?.conclusao ?? isoParaDia(c.emitidoEm)} max={hojeDia} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
                        </label>
                      </div>
                      <label className="block">
                        <span className="text-slate-500">Motivo</span>
                        <input name="motivo" required maxLength={300} placeholder="Ex.: aluno pediu as datas reais do curso" defaultValue="" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
                      </label>
                      <label className="flex items-start gap-2">
                        <input type="checkbox" name="reenviar" defaultChecked className="mt-0.5 size-4 accent-laranja-500" />
                        <span>Mandar o certificado corrigido (PDF) para o e-mail do aluno</span>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button className="rounded-full bg-laranja-500 px-4 py-1.5 font-semibold text-white hover:bg-laranja-600">Salvar datas</button>
                        {dt && (
                          <button name="original" value="1" formNoValidate className="rounded-full border border-slate-300 px-4 py-1.5 font-semibold text-marca-900 hover:bg-slate-50">Voltar às datas originais</button>
                        )}
                      </div>
                    </form>
                  </details>
                  {diferente && (
                    <form action={corrigirNomeCertificadoAcao} className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                      <input type="hidden" name="email" value={email} />
                      <input type="hidden" name="codigo" value={c.codigo} />
                      <p>O nome no cadastro está diferente: <strong>{nomeCadastro}</strong></p>
                      <label className="mt-2 flex items-start gap-2">
                        <input type="checkbox" name="reenviar" defaultChecked className="mt-0.5 size-4 accent-laranja-500" />
                        <span>Mandar o certificado corrigido (PDF) para o e-mail do aluno</span>
                      </label>
                      <button className="mt-2 rounded-full bg-laranja-500 px-4 py-1.5 font-semibold text-white hover:bg-laranja-600">Usar o nome do cadastro no certificado</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <h2 id="cursos" className="mt-10 scroll-mt-24 text-xl font-bold text-marca-900">Cursos</h2>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
      {cursos === null ? (
        <p className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Não conseguimos consultar os cursos na Escola Avançada agora. Tente de novo em instantes (veja a aba API).
        </p>
      ) : !cursos.length ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">Nenhum curso liberado.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {cursos.map((c, i) => {
            const comProva = c.aulas.filter((a, n) => provaDaAula(c.curso.nome, n, a.titulo).length > 0).length;
            const aprovadas = new Set(
              atividades.filter((x) => x.cursoId === c.curso.id && x.aulaId.endsWith("#prova")).map((x) => x.aulaId),
            ).size;
            const s = certs[i];
            const [rotulo, cls, explica] = nomeCert[s.estado];
            const ultimaNoCurso = atividades.find((x) => x.cursoId === c.curso.id)?.quando;
            return (
              <div key={c.curso.id} id={`curso-${c.curso.id}`} className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-bold text-marca-900">{c.curso.nome}</p>
                  {c.curso.gratuito && <Dica texto="Curso grátis: o aluno estuda sem pagar e só paga se quiser o certificado no final." className="shrink-0"><span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-800">gratuito</span></Dica>}
                </div>
                <div className="mt-4 flex items-center gap-3">
                  <BarraProgresso pct={c.pct} />
                  <span className="w-12 text-right text-sm font-bold text-marca-900">{c.pct}%</span>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-xs text-slate-500">Aulas concluídas</dt><dd className="font-semibold text-marca-900">{c.feitas} de {c.total}</dd></div>
                  <div><dt className="text-xs text-slate-500">Provas aprovadas</dt><dd className="font-semibold text-marca-900">{comProva ? `${aprovadas} de ${comProva}` : "sem provas"}</dd></div>
                  <div><dt className="text-xs text-slate-500">Última atividade no curso</dt><dd className="font-semibold text-marca-900">{ultimaNoCurso ? dataHoraBR(ultimaNoCurso) : "—"}</dd></div>
                  <div>
                    <dt className="text-xs text-slate-500">Certificado</dt>
                    <dd className="mt-0.5">
                      <Dica texto={explica}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}>{rotulo}</span></Dica>
                      {s.certificado && (
                        <Link href={`/validar/${s.certificado.codigo}`} className="ml-2 font-mono text-xs text-marca-700 underline">{s.certificado.codigo}</Link>
                      )}
                    </dd>
                  </div>
                </dl>
                {avisoCurso && params.curso === c.curso.id && (
                  <AvisoVisivel className={`mt-4 rounded-xl border p-3 text-sm ${avisoCurso[1] ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700"}`}>{avisoCurso[0]}</AvisoVisivel>
                )}
                <AulaAtual c={c} s={atuais[i] ?? null} />
                <LiberadasNoCurso email={email} lista={liberadas.filter((l) => l.cursoId === c.curso.id && !l.desfeitaEm)} podeDesfazer={s.estado !== "emitido"} />
                {s.estado === "aguardando_pagamento" && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-3">
                    <p className="flex-1 text-xs text-amber-900">Concluiu e ainda não pagou o certificado. Chame no WhatsApp para dar os parabéns e lembrar de emitir.</p>
                    <BotaoWhatsCertificado
                      email={email} cursoId={c.curso.id} chamadas={chamadasWhats.get(chaveChamada(email, c.curso.id))}
                      url={whatsCertificado(c.curso)}
                      dicaSemCelular="Este aluno não tem celular cadastrado. Preencha o campo Telefone / WhatsApp nos dados do aluno, aqui nesta página, e salve."
                    />
                  </div>
                )}
                <details className="mt-4 text-sm">
                  <summary className="cursor-pointer text-xs font-semibold text-slate-400 hover:text-red-600">Remover este curso do aluno</summary>
                  <form action={removerCursoAluno} className="mt-2 rounded-xl bg-red-50 p-3">
                    <input type="hidden" name="email" value={email} />
                    <input type="hidden" name="cursoId" value={c.curso.id} />
                    <p className="text-xs text-red-800">O aluno deixa de ver este curso no site. O progresso fica guardado e dá para devolver depois.</p>
                    <button className="mt-2 rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-700">Sim, remover</button>
                  </form>
                </details>
              </div>
            );
          })}
        </div>
      )}
      </div>
      {cursos && cursos.length > 0 && acesso.permissoes.includes("acoes_curso") && (
        <AcoesNoCurso
          email={email}
          nomeAluno={registro?.nome ?? nome}
          cursos={cursos.map((c, i) => ({
            id: c.curso.id, nome: c.curso.nome, total: c.total, feitas: c.feitas, atual: c.liberadaAte,
            aulas: c.aulas.map((a) => a.titulo), certificado: certs[i]?.certificado?.codigo ?? null,
          }))}
          cursoInicial={params.curso}
          acao={acaoNoCursoAluno}
          aviso={avisoAcao}
        />
      )}
      </div>

      {removidos.size > 0 && (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-sm">
          <p className="font-semibold text-marca-900">Cursos removidos deste aluno</p>
          <ul className="mt-2 space-y-2">
            {Array.from(removidos).map((id) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-600">
                  {nomeCurso(id)}
                  {retiradosPrazo.has(id) && (
                    <span className="ml-2 text-xs text-slate-400">saiu pelo prazo de 30 dias sem certificado em {retiradosPrazo.get(id)} (progresso apagado)</span>
                  )}
                </span>
                <form action={removerCursoAluno}>
                  <input type="hidden" name="email" value={email} />
                  <input type="hidden" name="cursoId" value={id} />
                  <input type="hidden" name="desfazer" value="1" />
                  <button className="rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-marca-900 hover:border-marca-900">Devolver</button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form action={adicionarCursoAluno} className="mt-4 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm">
        <input type="hidden" name="email" value={email} />
        <label className="min-w-[240px] flex-1 font-semibold text-marca-900">Liberar outro curso para {registro ? "este aluno" : "esta pessoa"}
          <select name="cursoId" required defaultValue="" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal">
            <option value="" disabled>Escolha o curso…</option>
            {paraAdicionar.map((c) => <option key={c.id} value={c.id}>{c.nome}{removidos.has(c.id) ? " (removido antes)" : ""}</option>)}
          </select>
        </label>
        <button className="rounded-full bg-laranja-500 px-5 py-2.5 font-bold text-marca-900 hover:bg-laranja-400">Liberar curso</button>
        <p className="w-full text-xs text-slate-500">Libera na Escola Avançada sem cobrança (para bolsas, pagamentos por fora ou correções). O aluno recebe o e-mail de boas-vindas.</p>
      </form>

      <h2 className="mt-10 text-xl font-bold text-marca-900">Aceite dos termos</h2>
      <p className="mt-1 text-sm text-slate-500">Prova de que o aluno marcou a caixinha &quot;Li e concordo com os Termos de uso e a Política de privacidade&quot; na inscrição.</p>
      {aceites === null ? (
        <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">Não conseguimos consultar os aceites agora.</p>
      ) : !aceites.length ? (
        <p className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-500">Nenhum aceite registrado. Os aceites começaram a ser guardados em {versaoPorExtenso()}: inscrições anteriores não aparecem aqui.</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white text-sm">
          {aceites.map((a) => (
            <li key={`${a.cursoId}|${a.versao}|${a.onde}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
              <span>
                <strong className="text-marca-900">{nomeCurso(a.cursoId)}</strong>
                <span className="text-slate-500"> · {a.onde === "matricula-gratis" ? "matrícula grátis" : a.onde === "compra-curso" ? "compra do curso" : "compra do certificado"} · termos de {versaoPorExtenso(a.versao)}{a.reaproveitado ? " · 1 toque (aceite anterior)" : ""}</span>
              </span>
              <span className="text-xs text-slate-500">{dataHoraBR(a.em)}{a.ip ? ` · IP ${a.ip}` : ""}</span>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-10 text-xl font-bold text-marca-900">Pagamentos</h2>
      <div className="mt-4">
        {pagamentos === null ? (
          <p className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">Não conseguimos consultar os pagamentos agora.</p>
        ) : (
          <TabelaVendas vendas={pagamentos} />
        )}
      </div>

      {carrinhos.length > 0 && (
        <>
          <h2 className="mt-10 text-xl font-bold text-marca-900">Interesse e checkout</h2>
          <ul className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white text-sm">
            {carrinhos.map((c) => (
              <li key={`${c.cursoId}|${c.tipo}`} className="flex flex-wrap justify-between gap-2 px-5 py-3">
                <span><strong className="text-marca-900">{c.tipo === "certificado" ? "Certificado de " : ""}{nomeCurso(c.cursoId)}</strong> <span className="text-slate-500">· {c.etapa === "contato" ? "preencheu o contato" : c.etapa === "pagamento" ? "gerou o pagamento" : c.etapa}</span></span>
                <span className="text-slate-400">{dataBR(c.atualizadoEm)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {pesquisas.length > 0 && (
        <>
          <h2 className="mt-10 text-xl font-bold text-marca-900">Pesquisas respondidas</h2>
          <ul className="mt-4 space-y-2">
            {pesquisas.map((p) => (
              <li key={p.id} className="rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm">
                <span className="text-laranja-500">{"★".repeat(p.nota)}{"☆".repeat(5 - p.nota)}</span> <span className="text-slate-500">· {p.cursoNome} · {dataBR(p.criadoEm)}</span>
                {p.comentario && <p className="mt-1 text-slate-700">“{p.comentario}”</p>}
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 id="emails" className="mt-10 scroll-mt-24 text-xl font-bold text-marca-900">E-mails enviados</h2>
      <HistoricoEmails emails={emails} endereco={email} />

      <h2 className="mt-10 text-xl font-bold text-marca-900">Histórico nas aulas</h2>
      {!historico.length ? (
        <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">Ainda não abriu nenhuma aula.</p>
      ) : (
        <Recolhivel total={historico.length} className="mt-4"><ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white text-sm"><Itens>
          {historico.map((h, i) => (
            <li key={i} className={`flex flex-wrap gap-x-3 px-5 py-3 ${h.painel ? "bg-violet-50/60" : ""}`}>
              <span className="w-36 shrink-0 text-slate-400">{dataHoraBR(h.quando)}</span>
              <span className={`font-semibold ${h.painel ? "text-violet-800" : "text-marca-900"}`}>{h.etapa}</span>
              <span className="text-slate-600">{h.aula}</span>
              <span className="text-slate-400">· {h.curso}</span>
              {h.extra && <span className="w-full pl-0 text-xs text-slate-500 sm:pl-[9.75rem]">{h.extra}</span>}
            </li>
          ))}
        </Itens></ul></Recolhivel>
      )}

      {acesso.dono && (registro || carrinhos.length > 0) && (
        <ZonaExcluir email={email} nome={nome} protegido={protegido} cursos={cursos?.length ?? 0} eaUsuarioId={registro?.eaUsuarioId ?? null} />
      )}
    </>
  );
}

function ZonaExcluir({ email, nome, protegido, cursos, eaUsuarioId }: { email: string; nome: string; protegido: string | null; cursos: number; eaUsuarioId: string | null }) {
  return (
    <section id="excluir" className="mt-14 scroll-mt-24 rounded-2xl border-2 border-red-200 bg-white p-5 text-sm">
      <h2 className="text-lg font-bold text-red-700">Excluir aluno</h2>
      {protegido ? (
        <p className="mt-2 text-slate-600">{protegido}</p>
      ) : (
        <details className="mt-2">
          <summary className="cursor-pointer font-semibold text-red-700 hover:text-red-800">Quero excluir {nome === email ? "esta pessoa" : nome} do site</summary>
          <form action={excluirAlunoAcao} className="mt-4 space-y-4 rounded-xl bg-red-50 p-4 text-red-900">
            <input type="hidden" name="email" value={email} />
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="font-bold">Apaga de vez (não dá para desfazer)</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  <li>o login: o aluno não consegue mais entrar com este e-mail</li>
                  <li>nome, CPF, telefone, cidade e observações</li>
                  <li>o progresso nas aulas e as provas feitas</li>
                  <li>os contatos do checkout (carrinhos)</li>
                </ul>
              </div>
              <div>
                <p className="font-bold">Continua guardado, sem os dados pessoais</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  <li>pagamentos: o valor continua no Financeiro, como &quot;Aluno excluído&quot;</li>
                  <li>certificados já emitidos: o código continua válido na página de validação</li>
                  <li>notas das pesquisas de satisfação, sem nome</li>
                </ul>
              </div>
            </div>
            <p className="rounded-lg bg-white/70 p-3">
              <strong>Na Escola Avançada o aluno continua cadastrado</strong>
              {eaUsuarioId ? <> (código {eaUsuarioId}{cursos ? `, ${cursos} ${cursos === 1 ? "curso" : "cursos"}` : ""})</> : null}.
              Se quiser tirá-lo de lá também, faça pelo painel da Escola Avançada.
            </p>
            <label className="block font-semibold">
              Para confirmar, digite o e-mail do aluno: <span className="font-mono">{email}</span>
              <input name="confirmacao" required autoComplete="off" spellCheck={false} placeholder={email} className="mt-1 w-full rounded-xl border border-red-300 bg-white px-3 py-2 font-normal text-slate-900" />
            </label>
            <BotaoSegurar tempo={1500} className="rounded-full bg-red-600 px-6 py-2.5 font-bold text-white">Segure para excluir definitivamente</BotaoSegurar>
          </form>
        </details>
      )}
    </section>
  );
}

function Voltar() {
  return (
    <Link href="/admin/alunos" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-marca-900">
      <IconeChevron className="h-4 w-4 rotate-90" /> Voltar para alunos
    </Link>
  );
}

const faltaNaAula = (s: SituacaoAula) =>
  [!s.videoOk && "assistir ao vídeo (80%)", !s.provaOk && "passar na prova"].filter(Boolean).join(" e ");

/** Aula em que o aluno está parado (as ações de pular/concluir ficam em "Ações no curso", ao lado). */
function AulaAtual({ c, s }: { c: CursoDoAluno; s: SituacaoAula | null }) {
  if (c.feitas >= c.total) return null;
  const aula = c.aulas[c.liberadaAte];
  if (!aula) return null;
  const falta = s ? faltaNaAula(s) : "";
  return (
    <p className="mt-4 rounded-xl border border-violet-200 bg-violet-50/60 px-3 py-2.5 text-sm font-semibold text-violet-900">
      Aula atual: {c.liberadaAte + 1}. {aula.titulo}
      <span className="ml-1 font-normal text-violet-700">· {falta ? `falta ${falta}` : "falta clicar em Concluir"}</span>
    </p>
  );
}

/** Como a liberação aparece nas listas: uma aula, ou o lote (pulo, conclusão, certificado). */
function textoLiberacao(l: AulaLiberada): string {
  const lote = l.aulaIds ?? [];
  const faixa = !lote.length ? "" : lote.length === 1 ? `aula ${l.de}` : `aulas ${l.de} a ${(l.de ?? 1) + lote.length - 1}`;
  if (l.tipo === "pulo") return `Foi para a aula ${l.numero}. ${l.aulaTitulo}${faixa ? ` (${faixa} concluídas)` : ""}`;
  if (l.tipo === "concluir") return `Curso concluído${faixa ? ` (${faixa})` : ""}`;
  if (l.tipo === "certificado") return `Certificado sem cobrança${faixa ? ` (${faixa} concluídas)` : ""}`;
  return `Aula ${l.numero}. ${l.aulaTitulo}`;
}

/** Aulas deste curso liberadas pelo painel, com o botão Desfazer. */
function LiberadasNoCurso({ email, lista, podeDesfazer }: { email: string; lista: AulaLiberada[]; podeDesfazer: boolean }) {
  if (!lista.length) return null;
  return (
    <ul className="mt-3 space-y-2 text-xs">
      {lista.map((l) => (
        <li key={`${l.aulaId}-${l.quando}`} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <Dica texto="Feito pelo painel, não pelo aluno. Quem fez e o motivo também aparecem no Histórico nas aulas.">
            <span className="rounded-full bg-violet-100 px-2 py-0.5 font-semibold text-violet-800">pelo painel</span>
          </Dica>
          <span className="flex-1 text-slate-600">
            {textoLiberacao(l)} · por {l.quem} em {dataHoraBR(l.quando)}{l.motivo ? ` · ${l.motivo}` : ""}
          </span>
          {podeDesfazer && l === lista[0] && (
            <form action={desfazerAulaLiberada}>
              <input type="hidden" name="email" value={email} />
              <input type="hidden" name="cursoId" value={l.cursoId} />
              <input type="hidden" name="aulaId" value={l.aulaId} />
              <Dica texto="As aulas voltam a ficar pendentes para o aluno. Só a ação mais recente pode ser desfeita.">
                <button className="rounded-full border border-slate-300 bg-white px-3 py-1 font-semibold text-marca-900 hover:border-marca-900">Desfazer</button>
              </Dica>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}

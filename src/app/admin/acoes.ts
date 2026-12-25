"use server";

import { fonteVideo } from "@/lib/video";

import { estadoValido } from "@/lib/estados";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eDono, exigirAdmin } from "@/lib/admin";
import {
  apagarDepoimento, apagarFuncionario, apagarPesquisa, LISTA_SECOES, listarFuncionarios, obterDepoimento,
  salvarDepoimento, salvarFuncionario, type Secao, dadosExtrasAluno, definirCursoRemovido, salvarDadosAluno, obterFuncionario,
} from "@/lib/dados/painel";
import { excluirAluno } from "@/lib/dados/excluir-aluno";
import { certificadoDoAluno, certificadosDoEmail, corrigirNomeCertificados, definirAulaConcluida, esquecerContasDoPainel, obterAluno } from "@/lib/dados";
import { cursosDoAluno } from "@/lib/area-aluno";
import { emitirCertificadoPeloPainel, limparNome, situacaoCertificado } from "@/lib/certificados";
import { enviarCertificadoPorEmail, lembrarDeComprar } from "@/lib/lembrete-certificado";
import { salvarDatasCertificado } from "@/lib/datas-certificado";
import { aulasDaLiberacao, aulasLiberadasDoAluno, registrarAulaLiberada, registrarLiberacaoDesfeita } from "@/lib/dados/aulas-liberadas";
import { clientePorEmail, cobrancaParaLiberacao, pagamentoEmSimulacao } from "@/lib/pagamentos";
import { liberarAcesso } from "@/lib/pagamentos/liberacao";
import { cpfValido, emailValido, soDigitos, telefoneValido } from "@/lib/validacao";
import { getCursos } from "@/lib/cursos";
import { configuracoesDosCursos, definirCursoGratuito, definirCursosGratuitos, registrarEventoMatricula, salvarConfigLoja, salvarConfiguracaoCurso, salvarConfiguracoesCursos } from "@/lib/dados";
import { processarPagamento } from "@/lib/pagamentos/liberacao";
import {
  apagarCupom, marcarContatado, MENSAGENS_PADRAO, normCupom, obterCupom, salvarCupom, salvarMensagensProntas,
} from "@/lib/dados/carrinhos";

/** "197,90" / "197.90" / "R$ 197" -> centavos. Vazio -> null. */
function lerPreco(v: FormDataEntryValue | null): number | null | "invalido" {
  const t = String(v ?? "").replace(/[R$\s]/g, "").trim();
  if (!t) return null;
  const normal = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  const n = Number(normal);
  if (!Number.isFinite(n) || n < 5) return "invalido";
  return Math.round(n * 100);
}

export async function salvarCurso(f: FormData) {
  await exigirAdmin("cursos");
  const cursoId = String(f.get("cursoId"));
  if (!(await getCursos()).some((c) => c.id === cursoId)) redirect("/admin/cursos");

  const preco = lerPreco(f.get("preco"));
  const voltar = (q: string) => redirect(`/admin/cursos?${q}&curso=${cursoId}#curso-${cursoId}`);
  if (preco === "invalido") voltar("erro=preco");

  // Certificado: grátis nos cursos pagos; nos gratuitos, cobrado pelos pacotes (Configurações da loja).
  await salvarConfiguracaoCurso({
    cursoId,
    precoCentavos: preco as number | null,
    visivel: f.get("visivel") === "on",
    destaque: f.get("destaque") === "on",
    certificadoModo: null,
    certificadoPrecoCentavos: null,
  });
  await definirCursoGratuito(cursoId, f.get("gratuito") === "on");
  // Atualiza a vitrine, as páginas de curso e a área do aluno.
  revalidatePath("/", "layout");
  voltar("salvo=1");
}

/** Deixa todos os cursos gratuitos (certificado cobrado no final) ou volta todos a pagos. */
export async function gratuitoEmMassa(f: FormData) {
  await exigirAdmin("cursos");
  const cursos = await getCursos();
  await definirCursosGratuitos(String(f.get("acao")) === "pagos" ? [] : cursos.map((c) => c.id));
  revalidatePath("/", "layout");
  redirect("/admin/cursos?massa=1");
}

/** Configurações gerais (prazo de acesso do aluno). */
export async function salvarConfiguracoes(f: FormData) {
  await exigirAdmin("loja");
  const tipo = String(f.get("prazo"));
  let meses: number | null = null;
  if (tipo === "meses") {
    meses = Number(String(f.get("meses") ?? "").trim());
    if (!Number.isInteger(meses) || meses < 1 || meses > 120) redirect("/admin/configuracoes?erro=meses");
  }
  const whatsapp = String(f.get("whatsapp") ?? "").trim().slice(0, 30);
  const emailContato = String(f.get("emailContato") ?? "").trim().toLowerCase().slice(0, 120);
  const instagram = String(f.get("instagram") ?? "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//, "@").replace(/\/$/, "").slice(0, 60);
  const digitos = whatsapp.replace(/\D/g, "");
  if ((whatsapp && (digitos.length < 10 || digitos.length > 13)) || (emailContato && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailContato))) {
    redirect("/admin/configuracoes?erro=contato");
  }
  const precos = ["precoCertIndividual", "precoCertEssencial", "precoCertProfissional"].map((k) => lerPreco(f.get(k)));
  if (precos.some((p) => p === null || p === "invalido")) redirect("/admin/configuracoes?erro=precos#certificados");
  const extra = lerPreco(f.get("precoCertExtra"));
  if (extra === "invalido") redirect("/admin/configuracoes?erro=precos#certificados");
  const video = String(f.get("videoParabens") ?? "").trim();
  if (video && !fonteVideo(video)) redirect("/admin/configuracoes?erro=video#certificados");
  const ga = String(f.get("googleAnalyticsId") ?? "").trim().toUpperCase();
  if (ga && !/^G-[A-Z0-9]{4,20}$/.test(ga)) redirect("/admin/configuracoes?erro=ga#site");
  await salvarConfigLoja({
    mesesDeAcesso: meses,
    pesquisaNasAulas: f.get("pesquisaNasAulas") === "on",
    mostrarDepoimentos: f.get("mostrarDepoimentos") === "on",
    carteirinhaLigada: f.get("carteirinhaLigada") === "on",
    vendaCarteirinha: f.get("vendaCarteirinha") === "on",
    whatsapp, emailContato, instagram,
    precoCertIndividual: precos[0] as number,
    precoCertEssencial: precos[1] as number,
    precoCertProfissional: precos[2] as number,
    precoCertExtra: extra ?? 0,
    gateway: String(f.get("gateway")) === "asaas" ? "asaas" : "mercadopago",
    videoParabens: String(f.get("videoParabens") ?? "").trim().slice(0, 500),
    googleAnalyticsId: ga,
  });
  revalidatePath("/", "layout");
  redirect("/admin/configuracoes?salvo=1");
}

/** Refaz a matrícula de uma venda paga (útil depois de corrigir um problema). */
export async function matricularDeNovo(f: FormData) {
  await exigirAdmin("financeiro");
  const id = String(f.get("cobrancaId") ?? "");
  if (pagamentoEmSimulacao || !id) redirect("/admin/vendas");
  try {
    const { pago, comprador, produto } = await cobrancaParaLiberacao(id);
    if (!pago || !produto) {
      await registrarEventoMatricula("matrícula", false, `Cobrança ${id} não está paga ou não é de um curso.`);
    } else {
      await processarPagamento(id, comprador, produto);
    }
  } catch {
    /* o erro já ficou registrado nos eventos */
  }
  revalidatePath("/admin/alunos");
  redirect("/admin/alunos#eventos");
}

/* ---------- Carrinhos abandonados e cupons ---------- */

export async function alternarContatado(f: FormData) {
  await exigirAdmin("vendas");
  const tipo = String(f.get("tipo")) === "certificado" ? "certificado" : "curso";
  await marcarContatado(String(f.get("email")), String(f.get("cursoId")), tipo, String(f.get("contatado")) === "1");
  revalidatePath("/admin/carrinhos");
}

export async function salvarMensagens(f: FormData) {
  await exigirAdmin("vendas");
  const titulos = f.getAll("titulo").map(String);
  const textos = f.getAll("texto").map(String);
  const lista = titulos
    .map((t, i) => ({ titulo: t.trim().slice(0, 60), texto: (textos[i] ?? "").trim().slice(0, 1000) }))
    .filter((m) => m.titulo && m.texto);
  await salvarMensagensProntas(lista.length ? lista : MENSAGENS_PADRAO);
  redirect("/admin/carrinhos?mensagens=1#mensagens");
}

export async function criarCupom(f: FormData) {
  await exigirAdmin("vendas");
  const codigo = normCupom(String(f.get("codigo") ?? ""));
  const tipo = String(f.get("tipo")) === "valor" ? "valor" : "percentual";
  const aplicaEm = (["tudo", "cursos", "certificados"].includes(String(f.get("aplicaEm"))) ? String(f.get("aplicaEm")) : "tudo") as "tudo" | "cursos" | "certificados";
  const erro = (e: string) => redirect(`/admin/cupons?erro=${e}`);
  if (!/^[A-Z0-9_-]{3,30}$/.test(codigo)) erro("codigo");
  let valor: number;
  if (tipo === "percentual") {
    valor = Number(String(f.get("valor") ?? "").replace(",", "."));
    if (!Number.isInteger(valor) || valor < 1 || valor > 100) erro("valor");
  } else {
    const v = lerPreco(f.get("valor"));
    if (v === null || v === "invalido") erro("valor");
    valor = v as number;
  }
  const cursoId = String(f.get("cursoId") ?? "").trim() || null;
  const validade = String(f.get("validade") ?? "").trim() || null;
  if (validade && !/^\d{4}-\d{2}-\d{2}$/.test(validade)) erro("validade");
  const limite = String(f.get("limite") ?? "").trim();
  const limiteUsos = limite ? Number(limite) : null;
  if (limiteUsos !== null && (!Number.isInteger(limiteUsos) || limiteUsos < 1)) erro("limite");
  try {
    await salvarCupom({ codigo, tipo, valor: valor!, aplicaEm, cursoId, validade, limiteUsos, ativo: true });
  } catch {
    erro("banco");
  }
  redirect(`/admin/cupons?criado=${codigo}`);
}

export async function alternarCupom(f: FormData) {
  await exigirAdmin("vendas");
  const c = await obterCupom(String(f.get("codigo")));
  if (c) await salvarCupom({ ...c, ativo: !c.ativo });
  revalidatePath("/admin/cupons");
}

export async function excluirCupom(f: FormData) {
  await exigirAdmin("vendas");
  await apagarCupom(normCupom(String(f.get("codigo"))));
  revalidatePath("/admin/cupons");
}

/* ---------- Pesquisa de satisfação ---------- */

export async function excluirPesquisa(f: FormData) {
  await exigirAdmin("alunos");
  await apagarPesquisa(Number(f.get("id")));
  revalidatePath("/admin/pesquisa");
}

/* ---------- Funcionários ---------- */

export async function salvarFuncionarioAcao(f: FormData) {
  const quem = await exigirAdmin("funcionarios");
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const nome = String(f.get("nome") ?? "").trim().slice(0, 80);
  const erro = (e: string) => redirect(`/admin/funcionarios?erro=${e}`);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) erro("email");
  if (!nome) erro("nome");
  if (eDono(email)) erro("dono");
  let permissoes = f.getAll("permissoes").map(String).filter((p): p is Secao => (LISTA_SECOES as string[]).includes(p));
  // Só o dono pode dar acesso à própria aba de funcionários; um funcionário não pode dar mais do que tem.
  if (!quem.dono) permissoes = permissoes.filter((p) => quem.permissoes.includes(p) && p !== "funcionarios");
  try {
    await salvarFuncionario({ email, nome, permissoes, ativo: f.get("ativo") !== "off" });
  } catch {
    erro("banco");
  }
  redirect(`/admin/funcionarios?salvo=${encodeURIComponent(email)}`);
}

export async function alternarFuncionario(f: FormData) {
  await exigirAdmin("funcionarios");
  const { lista } = await listarFuncionarios();
  const atual = lista.find((x) => x.email === String(f.get("email")));
  if (atual) await salvarFuncionario({ ...atual, ativo: !atual.ativo });
  revalidatePath("/admin/funcionarios");
}

export async function excluirFuncionario(f: FormData) {
  await exigirAdmin("funcionarios");
  await apagarFuncionario(String(f.get("email")));
  revalidatePath("/admin/funcionarios");
}

/* ---------- Depoimentos (Loja virtual) ---------- */

export async function salvarDepoimentoAcao(f: FormData) {
  await exigirAdmin("loja");
  const id = Number(f.get("id") ?? 0) || undefined;
  const nome = String(f.get("nome") ?? "").trim().slice(0, 80);
  const texto = String(f.get("texto") ?? "").trim().slice(0, 1200);
  const voltar = (q: string) => redirect(`/admin/loja/depoimentos?${q}`);
  if (!nome || !texto) voltar("erro=campos");
  let foto = String(f.get("foto") ?? "");
  // A foto chega já reduzida pelo navegador (data:image/jpeg;base64,...). Limite de ~300 KB.
  if (foto && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(foto) || foto.length > 400_000)) voltar("erro=foto");
  if (f.get("removerFoto") === "on") foto = "";
  const antigo = id ? await obterDepoimento(id) : null;
  try {
    await salvarDepoimento({
      id,
      nome,
      texto,
      detalhe: String(f.get("detalhe") ?? "").trim().slice(0, 100) || null,
      foto: foto || (f.get("removerFoto") === "on" ? null : antigo?.foto ?? null),
      ativo: f.get("ativo") === "on",
      ordem: Number(f.get("ordem") ?? 0) || 0,
    });
  } catch {
    voltar("erro=banco");
  }
  revalidatePath("/");
  voltar("salvo=1");
}

export async function alternarDepoimento(f: FormData) {
  await exigirAdmin("loja");
  const d = await obterDepoimento(Number(f.get("id")));
  if (d) await salvarDepoimento({ ...d, ativo: !d.ativo });
  revalidatePath("/");
  revalidatePath("/admin/loja/depoimentos");
}

export async function excluirDepoimento(f: FormData) {
  await exigirAdmin("loja");
  await apagarDepoimento(Number(f.get("id")));
  revalidatePath("/");
  revalidatePath("/admin/loja/depoimentos");
}

/* ---------- Alunos: controle total ---------- */

const ficha = (email: string, q = "") => `/admin/alunos/ficha?email=${encodeURIComponent(email)}${q ? `&${q}` : ""}`;

export async function salvarDadosAlunoAcao(f: FormData) {
  const quem = await exigirAdmin("alunos");
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const cpf = soDigitos(String(f.get("cpf") ?? ""));
  const telefone = soDigitos(String(f.get("telefone") ?? ""));
  if (cpf && !cpfValido(cpf)) redirect(ficha(email, "erro=cpf#dados"));
  if (telefone && !telefoneValido(telefone)) redirect(ficha(email, "erro=telefone#dados"));
  const nome = String(f.get("nome") ?? "").replace(/\s+/g, " ").trim().slice(0, 100) || null;
  let erro: string | null = null;
  try {
    await salvarDadosAluno(email, {
      nome,
      cpf: cpf || null,
      telefone: telefone || null,
      observacoes: String(f.get("observacoes") ?? "").trim().slice(0, 2000) || null,
      cidade: String(f.get("cidade") ?? "").replace(/\s+/g, " ").trim().slice(0, 80) || null,
      estado: estadoValido(String(f.get("estado") ?? "")) ? String(f.get("estado")) : null,
    });
  } catch (e) {
    erro = e instanceof Error && e.message === "colunas" ? "colunas" : "banco";
  }
  // Nome salvo (o erro "colunas" ainda salva o nome): corrige também os certificados, se foi pedido.
  let resultado = "";
  if (erro !== "banco" && nome && f.get("corrigirCertificados")) {
    resultado = await atualizarNomeNosCertificados(email, nome, Boolean(f.get("reenviarCertificados")), quem.email);
  }
  revalidatePath("/admin/alunos");
  if (erro) redirect(ficha(email, `erro=${erro}#dados`));
  redirect(ficha(email, resultado ? `salvo=${resultado}#certificados` : "salvo=dados#dados"));
}

/** Põe o nome no(s) certificado(s) já emitido(s) e, se pedido, manda o PDF corrigido por e-mail. Devolve o código do aviso. */
async function atualizarNomeNosCertificados(email: string, nome: string, reenviar: boolean, quem: string, codigos?: string[]): Promise<string> {
  const nomeCert = limparNome(nome);
  let corrigidos: Awaited<ReturnType<typeof corrigirNomeCertificados>>;
  try {
    corrigidos = await corrigirNomeCertificados(email, nomeCert, codigos);
  } catch {
    return "cert-erro";
  }
  if (!corrigidos.length) return "dados";
  await registrarEventoMatricula(
    "nome no certificado", true,
    `${corrigidos.map((c) => c.codigo).join(", ")}: nome corrigido para "${nomeCert}" por ${quem}`,
  ).catch(() => undefined);
  if (!reenviar) return "cert-nome";
  try {
    for (const c of corrigidos) await enviarCertificadoPorEmail(c, true);
  } catch {
    return "cert-sem-email";
  }
  return "cert-email";
}

/** Botão da seção "Certificados emitidos": usa o nome do cadastro no certificado. */
export async function corrigirNomeCertificadoAcao(f: FormData) {
  const quem = await exigirAdmin("alunos");
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const codigo = String(f.get("codigo") ?? "");
  const nome = (await obterAluno(email))?.nome?.trim();
  if (!nome) redirect(ficha(email, "erro=cert-sem-nome#certificados"));
  const r = await atualizarNomeNosCertificados(email, nome, Boolean(f.get("reenviar")), quem.email, codigo ? [codigo] : undefined);
  revalidatePath("/admin/alunos");
  redirect(ficha(email, `${r === "cert-erro" ? "erro" : "salvo"}=${r}#certificados`));
}

/** Seção "Certificados emitidos": corrige a data de início e/ou de conclusão impressas no certificado. */
export async function corrigirDatasCertificadoAcao(f: FormData) {
  const quem = await exigirAdmin("alunos");
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const codigo = String(f.get("codigo") ?? "");
  const voltar = (q: string): never => redirect(ficha(email, `${q}#certificados`));
  const dia = (k: string) => {
    const v = String(f.get(k) ?? "").trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  };
  const cert = (await certificadosDoEmail(email).catch(() => [])).find((c) => c.codigo === codigo);
  if (!cert) voltar("erro=datas-erro");
  const original = f.get("original") === "1";
  const inicio = original ? null : dia("inicio");
  const conclusao = original ? null : dia("conclusao");
  const motivo = String(f.get("motivo") ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (!original) {
    if (!conclusao) voltar("erro=datas-conclusao");
    const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    if (conclusao! > hoje || (inicio && inicio > hoje)) voltar("erro=datas-futuro");
    if (inicio && inicio > conclusao!) voltar("erro=datas-ordem");
    if ((inicio ?? conclusao!) < "2000-01-01") voltar("erro=datas-ordem");
    if (!motivo) voltar("erro=datas-motivo");
  }
  try {
    await salvarDatasCertificado(codigo, inicio, conclusao, motivo, quem.email);
  } catch {
    voltar("erro=datas-erro");
  }
  const br = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");
  await registrarEventoMatricula(
    "datas no certificado", true,
    original
      ? `${codigo}: datas voltaram ao original por ${quem.email}`
      : `${codigo}: início ${br(inicio)}, conclusão ${br(conclusao)} por ${quem.email}. Motivo: ${motivo}`,
  ).catch(() => undefined);
  let r = original ? "datas-original" : "datas";
  if (f.get("reenviar")) {
    try {
      await enviarCertificadoPorEmail(cert!, true);
      r += "-email";
    } catch {
      r = "datas-sem-email";
    }
  }
  revalidatePath("/admin/alunos");
  voltar(`salvo=${r}`);
}

/** Libera um curso para o aluno (cria na Escola Avançada, se for o caso, e vincula). */
export async function adicionarCursoAluno(f: FormData) {
  const quem = await exigirAdmin("alunos");
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const cursoId = String(f.get("cursoId") ?? "");
  const curso = (await getCursos()).find((c) => c.id === cursoId);
  if (!curso) redirect(ficha(email, "erro=curso#cursos"));
  const [registro, extras, asaas] = await Promise.all([obterAluno(email), dadosExtrasAluno(email), clientePorEmail(email)]);
  const comprador = {
    nome: registro?.nome || asaas?.nome || email,
    email,
    cpf: extras.cpf || asaas?.cpf || "",
    telefone: extras.telefone || asaas?.telefone || "",
  };
  try {
    await definirCursoRemovido(email, cursoId, false, quem.email).catch(() => undefined);
    await liberarAcesso(`painel-${Date.now().toString(36)}`, comprador, cursoId);
  } catch {
    redirect(ficha(email, "erro=matricula#cursos"));
  }
  revalidatePath("/", "layout");
  redirect(ficha(email, "salvo=curso#cursos"));
}

/** Tira o curso do aluno no site (ele deixa de ver as aulas). Pode ser desfeito. */
export async function removerCursoAluno(f: FormData) {
  const quem = await exigirAdmin("alunos");
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const cursoId = String(f.get("cursoId") ?? "");
  const desfazer = f.get("desfazer") === "1";
  try {
    await definirCursoRemovido(email, cursoId, !desfazer, quem.email);
  } catch {
    redirect(ficha(email, "erro=colunas#cursos"));
  }
  await registrarEventoMatricula("painel", true, `${quem.email} ${desfazer ? "devolveu" : "removeu"} o curso ${cursoId} de ${email}`);
  revalidatePath("/", "layout");
  redirect(ficha(email, `salvo=${desfazer ? "devolvido" : "removido"}#cursos`));
}

/** Cadastro manual de aluno pelo painel, já com um curso liberado. */
export async function cadastrarAlunoAcao(f: FormData) {
  await exigirAdmin("alunos");
  const nome = String(f.get("nome") ?? "").trim().slice(0, 100);
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const cpf = soDigitos(String(f.get("cpf") ?? ""));
  const telefone = soDigitos(String(f.get("telefone") ?? ""));
  const cursoId = String(f.get("cursoId") ?? "");
  const erro = (e: string) => redirect(`/admin/alunos/novo?erro=${e}`);
  if (nome.length < 3) erro("nome");
  if (!emailValido(email)) erro("email");
  if (cpf && !cpfValido(cpf)) erro("cpf");
  if (!telefoneValido(telefone)) erro("telefone");
  if (!(await getCursos()).some((c) => c.id === cursoId)) erro("curso");
  try {
    await liberarAcesso(`painel-${Date.now().toString(36)}`, { nome, email, cpf, telefone }, cursoId);
    await salvarDadosAluno(email, { nome, cpf: cpf || null, telefone, observacoes: "Cadastrado pelo painel" }).catch(() => undefined);
  } catch {
    erro("matricula");
  }
  revalidatePath("/admin/alunos");
  redirect(ficha(email, "salvo=novo"));
}

/**
 * Exclui o aluno do site (login + dados). Só o dono, com o e-mail digitado de novo para confirmar.
 * Nunca exclui o dono, funcionários nem quem está logado.
 */
export async function excluirAlunoAcao(f: FormData) {
  const quem = await exigirAdmin("alunos");
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const confirmacao = String(f.get("confirmacao") ?? "").trim().toLowerCase();
  const voltar = (e: string) => redirect(ficha(email, `erro=${e}#excluir`));
  if (!quem.dono) voltar("excluir-dono");
  if (!emailValido(email)) redirect("/admin/alunos");
  if (email === quem.email.toLowerCase() || eDono(email)) voltar("excluir-admin");
  const funcionario = await obterFuncionario(email).catch(() => "erro" as const);
  if (funcionario === "erro") voltar("excluir-falhou");
  if (funcionario) voltar("excluir-funcionario");
  if (confirmacao !== email) voltar("excluir-confirmacao");
  const aluno = await obterAluno(email).catch(() => null);
  let r: Awaited<ReturnType<typeof excluirAluno>>;
  try {
    r = await excluirAluno(email);
  } catch (e) {
    console.error("[excluir aluno]", (e as Error).message);
    voltar((e as Error).message === "demonstracao" ? "excluir-demo" : "excluir-falhou");
    return;
  }
  const [usuario, dominio] = email.split("@");
  await registrarEventoMatricula(
    "painel",
    true,
    `${quem.email} excluiu o aluno ${usuario.slice(0, 2)}***@${dominio}${aluno?.eaUsuarioId ? ` (código ${aluno.eaUsuarioId} na Escola Avançada, que continua lá)` : ""}`,
  ).catch(() => {});
  revalidatePath("/", "layout");
  const q = new URLSearchParams({ excluido: aluno?.nome || "1", ea: aluno?.eaUsuarioId ?? "", certs: String(r.certificados), pedidos: String(r.pedidos) });
  redirect(`/admin/alunos?${q}`);
}

/* ---------- Ações no curso (ficha do aluno): pular aula, concluir curso, certificar ---------- */

/**
 * Uma ação só para as três opções da seção "Ações no curso" da ficha:
 *  - "pulo":       conclui as aulas que faltam ANTES da aula escolhida (ela vira a aula atual do aluno);
 *  - "concluir":   conclui todas as aulas que faltam (o curso segue o caminho normal do certificado);
 *  - "certificar": conclui o que faltar e emite o certificado sem cobrança (só o dono).
 * Fica registrado no histórico com quem fez e o motivo, e dá para desfazer enquanto não houver certificado.
 */
export async function acaoNoCursoAluno(f: FormData) {
  const quem = await exigirAdmin("alunos");
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const cursoId = String(f.get("cursoId") ?? "");
  const tipo = String(f.get("tipo") ?? "") as "pulo" | "concluir" | "certificar";
  const motivo = String(f.get("motivo") ?? "").trim().slice(0, 300) || null;
  const voltar = (q: string): never => redirect(ficha(email, `${q}&curso=${cursoId}&acao=1#acoes`));
  if (tipo !== "pulo" && tipo !== "concluir" && tipo !== "certificar") voltar("erro=acao");
  if (!quem.permissoes.includes("acoes_curso")) voltar("erro=sem-permissao-acoes");
  const c = (await cursosDoAluno(email).catch(() => [])).find((x) => x.curso.id === cursoId);
  if (!c || !c.total) return voltar("erro=acao");

  // Até onde concluir: no pulo, até a aula anterior à escolhida; nos outros, até a última.
  let ate = c.total;
  if (tipo === "pulo") {
    ate = Number(f.get("aula"));
    if (!Number.isInteger(ate) || ate <= c.liberadaAte || ate >= c.total || c.feitas >= c.total) voltar("erro=pulo");
  }
  if (tipo === "certificar") {
    if (await certificadoDoAluno(email, cursoId)) voltar("erro=ja-certificado");
    const aluno = await obterAluno(email).catch(() => null);
    if (!aluno?.nome?.trim()) voltar("erro=cert-sem-nome-acao");
  }
  const faltando = c.aulas.map((a, i) => ({ a, i })).filter(({ a, i }) => i < ate && !c.concluidas.has(a.id));
  try {
    for (const { a } of faltando) await definirAulaConcluida(email, cursoId, a.id, true);
    if (faltando.length || tipo === "certificar") {
      const ultima = faltando[faltando.length - 1];
      await registrarAulaLiberada(email, {
        cursoId,
        aulaId: ultima?.a.id ?? c.aulas[c.total - 1].id,
        cursoNome: c.curso.nome,
        aulaTitulo: tipo === "pulo" ? c.aulas[ate].titulo : (ultima?.a.titulo ?? c.aulas[c.total - 1].titulo),
        numero: tipo === "pulo" ? ate + 1 : (ultima ? ultima.i + 1 : c.total),
        de: faltando.length ? faltando[0].i + 1 : undefined,
        aulaIds: faltando.map(({ a }) => a.id),
        tipo: tipo === "certificar" ? "certificado" : tipo,
        quem: quem.email,
        motivo,
      });
    }
  } catch {
    voltar("erro=banco");
  }
  esquecerContasDoPainel();
  revalidatePath("/", "layout");

  const atualizado = (await cursosDoAluno(email).catch(() => [])).find((x) => x.curso.id === cursoId);
  if (tipo === "certificar") {
    const aluno = await obterAluno(email).catch(() => null);
    try {
      if (!atualizado) throw new Error("curso não encontrado");
      await emitirCertificadoPeloPainel(email, atualizado, aluno?.nome ?? "");
    } catch (e) {
      console.error("[certificar pelo painel]", (e as Error).message);
      voltar("erro=certificar");
    }
    await registrarEventoMatricula("painel", true, `${quem.email} emitiu pelo painel o certificado de ${c.curso.nome} para ${email}`).catch(() => {});
    voltar("salvo=certificado");
  }
  if (tipo === "concluir" || ate >= c.total) {
    // Curso concluído: dispara os e-mails do certificado como se o aluno tivesse terminado sozinho.
    if (faltando.length && atualizado && (await situacaoCertificado(email, atualizado)).estado === "aguardando_pagamento") await lembrarDeComprar(email, cursoId);
    voltar(faltando.length ? "salvo=concluido" : "erro=ja-concluido");
  }
  voltar(`salvo=pulo&n=${ate + 1}`);
}

/** Desfaz uma aula liberada pelo painel (a aula volta a ficar pendente). */
export async function desfazerAulaLiberada(f: FormData) {
  const quem = await exigirAdmin("alunos");
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const cursoId = String(f.get("cursoId") ?? "");
  const aulaId = String(f.get("aulaId") ?? "");
  if (await certificadoDoAluno(email, cursoId)) redirect(ficha(email, `erro=desfazer-certificado&curso=${cursoId}#curso-${cursoId}`));
  const registro = (await aulasLiberadasDoAluno(email).catch(() => [])).find((l) => l.cursoId === cursoId && l.aulaId === aulaId && !l.desfeitaEm);
  const aulas = registro ? aulasDaLiberacao(registro) : [aulaId];
  try {
    for (const id of aulas) await definirAulaConcluida(email, cursoId, id, false);
    await registrarLiberacaoDesfeita(email, cursoId, aulaId, quem.email);
  } catch {
    redirect(ficha(email, `erro=banco&curso=${cursoId}#curso-${cursoId}`));
  }
  esquecerContasDoPainel();
  revalidatePath("/", "layout");
  redirect(ficha(email, `salvo=desfeita&curso=${cursoId}#curso-${cursoId}`));
}

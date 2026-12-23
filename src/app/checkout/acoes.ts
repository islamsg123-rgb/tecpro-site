"use server";

import { cookies, headers } from "next/headers";
import { COOKIE_ORIGEM, COOKIE_ORIGEM_PRIMEIRA, origemDoCookie, type Origem } from "@/lib/origem";
import { redirect } from "next/navigation";
import { getCursos } from "@/lib/cursos";
import { opcoesParcelas } from "@/lib/config-loja";
import { criarCobranca, gatewayAtivo } from "@/lib/pagamentos";
import { enderecoPorCep } from "@/lib/pagamentos/mercadopago";
import { ErroPagamento, type FormaPagamento, type NovaCobranca, type Produto } from "@/lib/pagamentos/tipos";
import { alunoLogado } from "@/lib/auth";
import { cursoDoAluno } from "@/lib/area-aluno";
import { situacaoCertificado } from "@/lib/certificados";
import { voltarCursoRetirado } from "@/lib/prazo-certificado";
import { liberarAcesso } from "@/lib/pagamentos/liberacao";
import { randomUUID } from "node:crypto";
import { aplicarCupom } from "@/lib/cupons";
import { pacotePorId } from "@/lib/pacotes-certificado";
import { obterConfigLoja } from "@/lib/dados";
import { descontoDoCertificado } from "@/lib/lembrete-certificado";
import { estadoValido } from "@/lib/estados";
import { salvarContatoAluno, salvarLocalidadeAluno } from "@/lib/dados/painel";
import { opcoesParcelas as parcelasPara } from "@/lib/config-loja";
import { contarUsoCupom, registrarCarrinho } from "@/lib/dados/carrinhos";
import { COOKIE_CONTATO_CHECKOUT, COOKIE_EMAIL_ENTRAR } from "@/lib/online-cookie";
import { registrarCadastroGratis } from "@/lib/dados/links-divulgacao";
import type { Curso } from "@/lib/types";
import { registrarAceiteTermos, type OndeAceitou } from "@/lib/dados/aceite-termos";
import { VERSAO_TERMOS } from "@/lib/termos";
import { dadosMatriculaRapida } from "@/lib/matricula-rapida";
import {
  cartaoValido, cepValido, cpfValido, emailEntregavel, soDigitos, telefoneValido, validadeValida,
} from "@/lib/validacao";

export interface EstadoCheckout {
  erro?: string;
  campos?: Record<string, string>;
}

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

type Item = { produto: Produto; descricao: string; valorCentavos: number };

async function itemDaCompra(tipo: string, curso: Curso, idPacote = "", extra = false): Promise<Item | { erro: string }> {
  if (tipo !== "certificado") {
    if (!curso.visivel) return { erro: "Este curso não está disponível para venda no momento." };
    if (curso.gratuito) return { erro: "Este curso é gratuito: volte à página do curso para se matricular." };
    return { produto: { tipo: "curso", cursoId: curso.id }, descricao: `Curso online: ${curso.nome}`, valorCentavos: curso.precoCentavos };
  }
  // Certificado: só para o aluno logado, que concluiu o curso e ainda não pagou.
  const aluno = await alunoLogado();
  if (!aluno) return { erro: "Entre na área do aluno para pagar o certificado." };
  const c = await cursoDoAluno(aluno.email, curso.slug);
  const s = await situacaoCertificado(aluno.email, c);
  if (s.estado !== "aguardando_pagamento" || s.regra.modo !== "pago") return { erro: "Este certificado não está aguardando pagamento." };
  // Individual ou pacote (3 ou 5 certificados): o preço vem das Configurações da loja, nunca do navegador.
  const pacote = await pacotePorId(idPacote || "individual");
  if (!pacote) return { erro: "Escolha uma opção de certificado." };
  // Desconto do 5º ao 8º e-mail do certificado: só no Individual, para quem recebeu o e-mail, até o fim do prazo.
  const desconto = pacote.id === "individual" ? await descontoDoCertificado(aluno.email, curso.id) : null;
  // "+1 certificado" marcado no pagamento do Individual: vira um pacote de 2 (1 para este curso + 1 crédito).
  // Não vale junto com o desconto dos e-mails.
  const precoExtra = (await obterConfigLoja()).precoCertExtra;
  if (extra && pacote.id === "individual" && !desconto && precoExtra > 0) {
    return {
      produto: { tipo: "certificado", cursoId: curso.id, email: aluno.email, quantidade: 2 },
      descricao: `Certificado: ${curso.nome} + 1 certificado extra (crédito)`,
      valorCentavos: pacote.precoCentavos + precoExtra,
    };
  }
  return {
    produto: { tipo: "certificado", cursoId: curso.id, email: aluno.email, quantidade: pacote.quantidade },
    descricao: pacote.quantidade > 1
      ? `${pacote.nome} (${pacote.quantidade} certificados): ${curso.nome} + ${pacote.quantidade - 1} créditos`
      : `Certificado: ${curso.nome}`,
    valorCentavos: desconto ? Math.min(desconto.precoCentavos, pacote.precoCentavos) : pacote.precoCentavos,
  };
}

/** cpfOpcional: na matrícula grátis o CPF não é pedido (só é conferido se vier preenchido). */
function lerComprador(f: FormData, cpfOpcional = false) {
  const comprador = {
    nome: texto(f, "nome"),
    email: texto(f, "email").toLowerCase(),
    cpf: soDigitos(texto(f, "cpf")),
    telefone: soDigitos(texto(f, "telefone")),
  };
  const campos: Record<string, string> = {};
  if (comprador.nome.split(/\s+/).length < 2) campos.nome = "Informe nome e sobrenome.";
  if (!emailEntregavel(comprador.email)) campos.email = "Confira o e-mail: ele parece estar escrito errado.";
  if (!(cpfOpcional && !comprador.cpf) && !cpfValido(comprador.cpf)) campos.cpf = "CPF inválido.";
  if (!telefoneValido(comprador.telefone)) campos.telefone = "Telefone inválido.";
  return { comprador, campos };
}

const MSG_TERMOS = "Para continuar, marque que leu e concorda com os termos.";

/** Guarda a prova do aceite: e-mail, curso, versão dos termos, data/hora, IP e navegador. */
async function guardarAceite(f: FormData, email: string, cursoId: string, onde: OndeAceitou, reaproveitado = false) {
  const h = await headers();
  await registrarAceiteTermos({
    email, cursoId, onde, ...(reaproveitado ? { reaproveitado: true } : {}),
    versao: texto(f, "termosVersao").slice(0, 20) || VERSAO_TERMOS,
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null,
    navegador: (h.get("user-agent") ?? "").slice(0, 300) || null,
  });
}

const tipoDoForm = (f: FormData) => (texto(f, "tipo") === "certificado" ? "certificado" : "curso") as "curso" | "certificado";

/**
 * Etapa 1 do checkout: guarda nome e contato antes do pagamento.
 * Assim, quem não terminar aparece em "Carrinhos abandonados" no painel.
 */
export async function salvarContato(f: FormData): Promise<EstadoCheckout & { ok?: boolean }> {
  const curso = (await getCursos()).find((c) => c.id === texto(f, "cursoId"));
  if (!curso) return { erro: "Curso não encontrado." };
  const { comprador, campos } = lerComprador(f);
  if (Object.keys(campos).length) return { erro: "Confira os campos destacados.", campos };
  await registrarCarrinho({
    email: comprador.email, cursoId: curso.id, tipo: tipoDoForm(f), etapa: "contato",
    nome: comprador.nome, telefone: comprador.telefone,
  });
  // Para o painel "Online agora" mostrar quem está na tela de pagamento (com nome e WhatsApp).
  (await cookies()).set(COOKIE_CONTATO_CHECKOUT, encodeURIComponent(comprador.email), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 });
  return { ok: true };
}

export type RespostaCupom =
  | { ok: true; codigo: string; valorCentavos: number; descontoCentavos: number; rotulo: string; parcelas: number[] }
  | { ok: false; erro: string };

/** Confere o cupom digitado no checkout e devolve o novo valor (o pagamento confere de novo). */
export async function conferirCupom(cursoId: string, tipo: string, codigo: string, pacote = "", extra = false): Promise<RespostaCupom> {
  const curso = (await getCursos()).find((c) => c.id === cursoId);
  if (!curso) return { ok: false, erro: "Curso não encontrado." };
  const item = await itemDaCompra(tipo, curso, pacote, extra);
  if ("erro" in item) return { ok: false, erro: item.erro };
  const r = await aplicarCupom(codigo, { tipo: item.produto.tipo, cursoId: curso.id, valorCentavos: item.valorCentavos });
  if (!r.ok) return r;
  return {
    ok: true, codigo: r.cupom.codigo, valorCentavos: r.valorFinalCentavos, descontoCentavos: r.descontoCentavos,
    rotulo: r.rotulo, parcelas: parcelasPara(r.valorFinalCentavos),
  };
}

export async function pagar(_anterior: EstadoCheckout, f: FormData): Promise<EstadoCheckout> {
  // O que está sendo comprado e o preço vêm SEMPRE do servidor, nunca do formulário.
  const curso = (await getCursos()).find((c) => c.id === texto(f, "cursoId"));
  if (!curso) return { erro: "Curso não encontrado." };
  const item = await itemDaCompra(texto(f, "tipo"), curso, texto(f, "pacote"), texto(f, "extra") === "1");
  if ("erro" in item) return item;

  const forma = texto(f, "forma") as FormaPagamento;
  if (!["PIX", "BOLETO", "CREDIT_CARD"].includes(forma)) return { erro: "Escolha a forma de pagamento." };

  const { comprador, campos } = lerComprador(f);

  // Cupom: conferido de novo aqui, nunca confiamos no valor vindo do navegador.
  const codigoCupom = texto(f, "cupom");
  let cupomUsado: string | null = null;
  if (codigoCupom) {
    const r = await aplicarCupom(codigoCupom, { tipo: item.produto.tipo, cursoId: curso.id, valorCentavos: item.valorCentavos });
    if (!r.ok) return { erro: r.erro };
    item.valorCentavos = r.valorFinalCentavos;
    item.descricao += ` (cupom ${r.cupom.codigo})`;
    cupomUsado = r.cupom.codigo;
  }

  const nova: NovaCobranca = {
    produto: item.produto,
    descricao: item.descricao,
    valorCentavos: item.valorCentavos,
    forma,
    comprador,
    // Por onde a pessoa chegou ao site (cookie gravado na chegada), para "De onde veio a venda".
    origem: await origemComPrimeira(),
  };

  const gateway = await gatewayAtivo();
  const parcelas = Number(texto(f, "parcelas")) || 1;

  if (forma === "CREDIT_CARD" && gateway === "mercadopago") {
    // O navegador já trocou o cartão por um token do Mercado Pago: o número do cartão não chega aqui.
    const token = texto(f, "mpToken");
    const bandeira = texto(f, "mpBandeira");
    if (!token || !bandeira) campos.numeroCartao = "Confira os dados do cartão.";
    // As parcelas (e os juros, pagos pelo comprador) vêm do Mercado Pago, que confere de novo ao cobrar.
    if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > 24) campos.parcelas = "Parcelamento inválido.";
    nova.cartaoMp = { token, bandeira, emissor: texto(f, "mpEmissor") || undefined };
    nova.parcelas = parcelas;
  } else if (forma === "CREDIT_CARD") {
    const cartao = {
      nomeNoCartao: texto(f, "nomeNoCartao"),
      numero: soDigitos(texto(f, "numeroCartao")),
      mesValidade: soDigitos(texto(f, "mesValidade")),
      anoValidade: soDigitos(texto(f, "anoValidade")),
      cvv: soDigitos(texto(f, "cvv")),
      cep: soDigitos(texto(f, "cep")),
      numeroEndereco: texto(f, "numeroEndereco"),
    };
    if (cartao.nomeNoCartao.length < 3) campos.nomeNoCartao = "Nome como está no cartão.";
    if (!cartaoValido(cartao.numero)) campos.numeroCartao = "Número do cartão inválido.";
    if (!validadeValida(cartao.mesValidade, cartao.anoValidade)) campos.validade = "Validade inválida.";
    if (cartao.cvv.length < 3 || cartao.cvv.length > 4) campos.cvv = "CVV inválido.";
    if (!cepValido(cartao.cep)) campos.cep = "CEP inválido.";
    if (!cartao.numeroEndereco) campos.numeroEndereco = "Informe o número.";
    if (!opcoesParcelas(item.valorCentavos).includes(parcelas)) campos.parcelas = "Parcelamento inválido.";
    nova.cartao = cartao;
    nova.parcelas = parcelas;
    const h = await headers();
    nova.ipComprador = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || undefined;
  } else if (forma === "BOLETO" && gateway === "mercadopago") {
    // O boleto do Mercado Pago exige endereço: pedimos só CEP e número e completamos pelo CEP.
    const cep = soDigitos(texto(f, "cepBoleto"));
    const numero = texto(f, "numeroBoleto").slice(0, 20);
    if (!cepValido(cep)) campos.cepBoleto = "CEP inválido.";
    if (!numero) campos.numeroBoleto = "Informe o número (ou S/N).";
    if (!campos.cepBoleto) {
      const end = await enderecoPorCep(cep);
      if (!end) campos.cepBoleto = "Não encontramos este CEP.";
      else nova.endereco = { cep, numero, ...end };
    }
  }

  if (f.get("termos") !== "on") campos.termos = MSG_TERMOS;
  if (Object.keys(campos).length) return { erro: "Confira os campos destacados.", campos };
  await guardarAceite(f, comprador.email, curso.id, item.produto.tipo === "certificado" ? "compra-certificado" : "compra-curso");

  let id: string;
  try {
    const cobranca = await criarCobranca(nova);
    id = cobranca.id;
    // Quem se matriculou grátis sem CPF passa a ter o CPF guardado (só se ainda não tiver um).
    await salvarContatoAluno(comprador.email, comprador.cpf, null, true).catch(() => undefined);
    if (cupomUsado) await contarUsoCupom(cupomUsado);
    // Pix/boleto gerado (ou cartão em análise): fica como "pagamento" até o aviso de pago chegar.
    if (cobranca.situacao !== "pago") {
      await registrarCarrinho({
        email: comprador.email, cursoId: curso.id, tipo: item.produto.tipo, etapa: "pagamento",
        nome: comprador.nome, telefone: comprador.telefone, forma, cobrancaId: id,
        valorCentavos: item.valorCentavos, cupom: cupomUsado,
      });
    }
  } catch (e) {
    if (e instanceof ErroPagamento) return { erro: e.message };
    console.error("[checkout]", e);
    return { erro: "Não conseguimos concluir agora. Tente novamente em instantes." };
  }
  redirect(`/checkout/pedido/${id}`);
}

export interface EstadoGratis {
  erro?: string;
  campos?: Record<string, string>;
  /** E-mail do aluno, quando a matrícula deu certo. */
  matriculadoEm?: string;
  /** Curso da matrícula feita (o botão leva direto para a 1ª aula). */
  slug?: string;
  /** A Escola Avançada recusou o cadastro sem CPF: o formulário passa a mostrar o campo. */
  pedirCpf?: boolean;
  /** Matrícula com 1 toque não deu (dados do cadastro incompletos): mostrar o formulário. */
  pedirFormulario?: boolean;
}

/** Cidade e estado aproximados pelo IP (cabeçalhos da Vercel). Só para conexões do Brasil. */
async function localidadeDaConexao(): Promise<{ cidade: string | null; estado: string | null }> {
  const h = await headers();
  if (h.get("x-vercel-ip-country") !== "BR") return { cidade: null, estado: null };
  const uf = (h.get("x-vercel-ip-country-region") ?? "").toUpperCase();
  let cidade = h.get("x-vercel-ip-city") ?? "";
  try { cidade = decodeURIComponent(cidade); } catch { /* fica como veio */ }
  cidade = cidade.replace(/\s+/g, " ").trim().slice(0, 80);
  return { cidade: cidade.length >= 2 ? cidade : null, estado: estadoValido(uf) ? uf : null };
}

/** Matrícula em curso gratuito: cria o aluno e libera o curso na Escola Avançada, sem cobrança. */
export async function matricularGratis(_anterior: EstadoGratis, f: FormData): Promise<EstadoGratis> {
  const curso = (await getCursos()).find((c) => c.id === texto(f, "cursoId"));
  // O servidor confere de novo que o curso é mesmo gratuito e está na vitrine.
  if (!curso || !curso.visivel || !curso.gratuito) return { erro: "Este curso não está disponível para matrícula gratuita." };

  // Matrícula com 1 toque (aluno logado, com nome e celular no cadastro e Termos já aceitos):
  // os dados vêm do cadastro, conferidos aqui no servidor, nunca do navegador.
  const rapida = texto(f, "rapido") === "1";
  let comprador: { nome: string; email: string; cpf: string; telefone: string };
  let campos: Record<string, string>;
  if (rapida) {
    const dados = await dadosMatriculaRapida();
    if (!dados) return { erro: "Confira seus dados para concluir a matrícula.", pedirFormulario: true };
    comprador = dados;
    campos = {};
  } else {
    // O CPF não é pedido no cadastro grátis (só no pagamento). Só aparece se a Escola Avançada recusar sem ele.
    ({ comprador, campos } = lerComprador(f, true));
  }
  // Cidade e estado não são mais pedidos no formulário grátis: vêm da localização aproximada
  // da conexão (a Vercel informa pelo IP). Se vierem no formulário, valem esses.
  const local = await localidadeDaConexao();
  const estadoDigitado = texto(f, "estado").toUpperCase();
  const cidadeDigitada = texto(f, "cidade").replace(/\s+/g, " ").slice(0, 80);
  const digitou = estadoValido(estadoDigitado) && cidadeDigitada.length >= 2;
  const estado = digitou ? estadoDigitado : local.estado;
  const cidade = digitou ? cidadeDigitada : local.cidade;
  if (!rapida && f.get("termos") !== "on") campos.termos = MSG_TERMOS;
  if (Object.keys(campos).length) return { erro: "Confira os campos destacados.", campos };
  // Na matrícula com 1 toque, o aceite registrado é o que o aluno já deu antes (marcado como "reaproveitado").
  await guardarAceite(f, comprador.email, curso.id, "matricula-gratis", rapida);

  await registrarCarrinho({
    email: comprador.email, cursoId: curso.id, tipo: "curso", etapa: "contato", nome: comprador.nome, telefone: comprador.telefone,
  });
  try {
    await liberarAcesso(`gratis-${randomUUID().slice(0, 8)}`, comprador, curso.id);
    // Curso que tinha saído pelo prazo de 30 dias volta para a conta, zerado (refaz desde a 1ª aula).
    await voltarCursoRetirado(comprador.email, curso.id);
    // Sem o SQL da cidade/estado, a matrícula segue normalmente.
    await salvarContatoAluno(comprador.email, comprador.cpf || null, comprador.telefone).catch((e) => console.warn("[matricula-gratis] cpf/celular", e));
    if (cidade && estado) {
      await salvarLocalidadeAluno(comprador.email, cidade, estado, !digitou).catch((e) => console.warn("[matricula-gratis] cidade/estado", e));
    }
    await registrarCarrinho({ email: comprador.email, cursoId: curso.id, tipo: "curso", etapa: "matriculado", valorCentavos: 0 });
    // De onde veio quem se cadastrou (painel > De onde vêm as vendas > Seus links de divulgação).
    await registrarCadastroGratis(comprador.email, curso.id, await origemComPrimeira());
  } catch (e) {
    console.error("[matricula-gratis]", e);
    // Plano B: se a Escola Avançada não aceitar o cadastro sem CPF, pedimos o CPF só nesse caso.
    const msg = e instanceof Error ? e.message : String(e);
    if (!comprador.cpf && /cpf|não devolveu o código do aluno/i.test(msg)) {
      return { erro: "Para liberar o curso, precisamos também do seu CPF.", campos: { cpf: "Informe o seu CPF." }, pedirCpf: true };
    }
    return { erro: "Não conseguimos concluir a matrícula agora. Tente novamente em alguns minutos." };
  }
  // A tela de entrar já vem com este e-mail (o botão "Começar" leva para lá e depois direto para a 1ª aula).
  (await cookies()).set(COOKIE_EMAIL_ENTRAR, encodeURIComponent(comprador.email), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 });
  return { matriculadoEm: comprador.email, slug: curso.slug };
}

/** Origem do cookie (última chegada) com a primeira chegada junto, para o painel mostrar as duas. */
async function origemComPrimeira(): Promise<Origem | null> {
  const jar = await cookies();
  const agora = origemDoCookie(jar.get(COOKIE_ORIGEM)?.value);
  if (!agora) return null;
  const primeira = origemDoCookie(jar.get(COOKIE_ORIGEM_PRIMEIRA)?.value);
  return primeira ? { ...agora, primeira } : agora;
}

/**
 * Regras do suporte, usadas na janela do site e no painel (não depende do servidor).
 *
 * Dois canais (pedido do Islam, 2026-12-23):
 *  - "suporte":  quem está estudando, emitindo certificado ou pagando;
 *  - "problema": o botão "Relatar problema" da loja e das outras páginas. Quem escolhe
 *    "Não consigo entrar" ou "Problema no pagamento" cai no suporte mesmo assim.
 * O canal é calculado pelo assunto e pela página, então vale também para as mensagens antigas.
 */

export const TIPOS_AJUDA = {
  aula: "Aula não avança",
  video: "Vídeo não abre",
  prova: "Prova da aula",
  certificado: "Certificado",
  pagamento: "Pagamento",
  acesso: "Não consigo entrar",
  erro: "Erro no site",
  duvida: "Dúvida sobre um curso",
  outro: "Outro assunto",
} as const;
export type TipoAjuda = keyof typeof TIPOS_AJUDA;
export type CanalAjuda = "suporte" | "problema";

export const naPaginaDaAula = (caminho: string) => /^\/minha-conta\/cursos\/[^/]+\/aulas\//.test(caminho);

/** Curso do aluno (aula, página do curso com o certificado) e pagamento têm suporte; o resto, "Relatar problema". */
export const canalDaPagina = (caminho: string): CanalAjuda =>
  /^\/(minha-conta\/cursos|checkout)\//.test(caminho) ? "suporte" : "problema";

export function canalDaMensagem(m: { tipo: string; pagina: string | null; logado: boolean }): CanalAjuda {
  if (m.tipo === "acesso" || m.tipo === "pagamento") return "suporte";
  if (canalDaPagina(m.pagina ?? "/") === "suporte") return "suporte";
  // Mensagens da janela antiga, que deixava escolher estes assuntos em qualquer página.
  return m.logado && (m.tipo === "video" || m.tipo === "certificado") ? "suporte" : "problema";
}

/* ---------- Respostas prontas ---------- */

export interface Resposta {
  p: string;
  r: string;
}

export interface Tema {
  id: TipoAjuda;
  rotulo: string;
  /** O que escrever, se a resposta pronta não resolver. */
  dica: string;
  respostas: Resposta[];
}

const ACESSO: Tema = {
  id: "acesso", rotulo: "Não consigo entrar",
  dica: "Com qual e-mail você tenta entrar? O que aparece na tela?",
  respostas: [
    { p: "Não sei ou nunca criei uma senha", r: "Na tela Entrar, digite o e-mail da sua matrícula e toque em Avançar. Se aparecer o campo de senha, toque em Esqueci a senha. Você recebe um código por e-mail e, com ele, cria a sua senha." },
    { p: "O código não chegou", r: "Olhe também o spam e a aba Promoções. Confira se o e-mail está escrito certinho e use o código mais recente: ele vale por 1 hora." },
    { p: "Entrei, mas meu curso não aparece", r: "Entre com o mesmo e-mail que você usou na matrícula. Com outro e-mail, a conta aparece vazia." },
    { p: "Errei meu e-mail na matrícula", r: "Escreva para a gente com o e-mail certo e o que foi digitado errado, para a equipe corrigir." },
  ],
};

const PAGAMENTO: Tema = {
  id: "pagamento", rotulo: "Problema no pagamento",
  dica: "Como você pagou (Pix, cartão ou boleto), em que dia e o que aconteceu?",
  respostas: [
    { p: "Paguei e ainda não liberou", r: "Pix e cartão costumam ser confirmados em poucos minutos. O boleto leva até 3 dias úteis. Entre na área do aluno com o mesmo e-mail que você usou no pagamento." },
    { p: "Preciso de um cupom para pagar?", r: "Não. O cupom é opcional: se você não tem um, deixe o campo vazio e continue." },
    { p: "O Pix ou o boleto não aparece", r: "Atualize a página. Se era boleto, confira o CPF, o CEP e o endereço e tente de novo. Se continuar, escreva para a gente e mande um print da tela." },
    { p: "Quero cancelar uma compra", r: "Compras feitas pelo site podem ser canceladas em até 7 dias. Escreva para a gente com o e-mail usado na compra." },
  ],
};

const CERTIFICADO: Tema = {
  id: "certificado", rotulo: "Certificado",
  dica: "De qual curso é o certificado e o que você precisa?",
  respostas: [
    { p: "O curso é grátis. Por que o certificado é pago?", r: "Nos cursos gratuitos, a matrícula e todas as aulas não custam nada. O certificado é opcional e tem uma taxa, que ajuda a manter a plataforma, os vídeos e o atendimento funcionando. Você só paga se quiser emitir. Nos cursos pagos, o certificado já está incluído." },
    { p: "Quando recebo o certificado?", r: "Depois de concluir todas as aulas e ter o pagamento confirmado, você emite o certificado na área do aluno, na hora. Ele é em PDF e também vai para o seu e-mail." },
    { p: "O certificado é reconhecido pelo MEC?", r: "Os cursos da Tecpro são cursos livres, que não dependem de autorização do MEC. O certificado tem um código que qualquer pessoa pode conferir na página Validar certificado." },
    { p: "Meu nome está errado", r: "Escreva para a gente com o seu nome completo, do jeito que deve aparecer no certificado." },
  ],
};

const AULA: Tema = {
  id: "aula", rotulo: "A aula não avança",
  dica: "O que aparece quando você tenta passar para a próxima aula?",
  respostas: [
    { p: "Como libero a próxima aula?", r: "São 3 passos: assistir a pelo menos 80% do vídeo, passar na prova e tocar em Concluir e ir para a próxima. As aulas abrem uma de cada vez." },
    { p: "Assisti ao vídeo e não contou", r: "Partes puladas não contam. Desça até o botão Concluir: ali aparece quanto você já viu e o botão Assistir o trecho que falta, que leva direto ao pedaço que faltou." },
    { p: "Aparece um cadeado na aula", r: "É normal. O cadeado sai quando você conclui a aula anterior." },
  ],
};

const VIDEO: Tema = {
  id: "video", rotulo: "O vídeo não abre",
  dica: "O que aparece na tela (tela preta, carregando, sem som)? Mande um print, se puder.",
  respostas: [
    { p: "Tela preta ou carregando sem parar", r: "Atualize a página e espere alguns segundos. Se continuar, troque o Wi-Fi pelos dados móveis (ou o contrário) e abra o site no Chrome ou no Safari, em vez de abrir por dentro do Instagram ou do TikTok." },
    { p: "O vídeo está sem som", r: "Aumente o volume com o vídeo tocando, tire o celular do modo silencioso e veja se o alto-falante do vídeo não está cortado. Desligue também o fone Bluetooth." },
    { p: "O vídeo da próxima aula não abre", r: "Se tiver um cadeado, ela ainda está trancada: conclua esta aula primeiro." },
  ],
};

const PROVA: Tema = {
  id: "prova", rotulo: "Problema na prova",
  dica: "Qual é o número da pergunta e o que aconteceu?",
  respostas: [
    { p: "Errei. Posso tentar de novo?", r: "Pode, quantas vezes precisar. Toque em Refazer a prova, marque as respostas e toque em Corrigir." },
    { p: "Não consigo trocar a resposta", r: "Depois de tocar em Corrigir, as respostas ficam travadas. Toque em Refazer a prova para marcar de novo." },
    { p: "Quantas preciso acertar?", r: "Nas provas com até 10 perguntas, todas. Nas que têm mais de 10, pelo menos 70%." },
    { p: "Acertei e o site marcou errado", r: "Escreva para a gente com o número da pergunta e a resposta que você marcou, para a equipe conferir." },
  ],
};

const OUTRO: Tema = {
  id: "outro", rotulo: "Outro assunto",
  dica: "Conte para a gente como podemos ajudar.",
  respostas: [
    { p: "Existe um aplicativo para baixar?", r: "Não precisa baixar nada. O curso funciona no navegador do celular, do tablet ou do computador, em www.tecpromultiensino.com.br." },
    { p: "Meu progresso fica salvo?", r: "Fica. Ao voltar, entre na área do aluno com o mesmo e-mail e toque em Continuar." },
    { p: "Quero desistir do curso", r: "Se o curso é gratuito, é só parar de assistir: nada será cobrado. Para excluir a sua conta, escreva para a gente." },
  ],
};

const ERRO: Tema = {
  id: "erro", rotulo: "Erro no site",
  dica: "O que você estava tentando fazer e o que aconteceu? Mande um print, se puder.",
  respostas: [],
};

/** Assuntos da janela, na ordem que faz mais sentido em cada página. */
export function temasDaPagina(caminho: string): Tema[] {
  if (canalDaPagina(caminho) === "problema") return [ACESSO, PAGAMENTO, ERRO];
  if (naPaginaDaAula(caminho)) return [AULA, VIDEO, PROVA, CERTIFICADO, PAGAMENTO, OUTRO];
  if (caminho.startsWith("/checkout/")) return [PAGAMENTO, ACESSO, CERTIFICADO, OUTRO];
  if (caminho.endsWith("/certificado")) return [CERTIFICADO, PAGAMENTO, OUTRO];
  return [CERTIFICADO, AULA, PAGAMENTO, OUTRO];
}

/* ---------- Situação da aula aberta ---------- */

export interface SituacaoDaAulaAberta {
  /** % do vídeo já visto; null = o player ainda não informou. */
  pctVideo: number | null;
  temVideo: boolean;
  videoOk: boolean;
  temProva: boolean;
  provaOk: boolean;
  feita: boolean;
}

/** A tela da aula guarda aqui a situação; a janela de suporte lê quando abre. */
let aulaAberta: SituacaoDaAulaAberta | null = null;
export const guardarAulaAberta = (s: SituacaoDaAulaAberta | null) => { aulaAberta = s; };
export const lerAulaAberta = () => aulaAberta;

/** O que falta nesta aula, em palavras. Vazio = nada falta (aula já concluída). */
export function oQueFalta(s: SituacaoDaAulaAberta): string[] {
  if (s.feita) return [];
  const f: string[] = [];
  if (s.temVideo && !s.videoOk) f.push(s.pctVideo === null ? "assistir a pelo menos 80% do vídeo" : `chegar a 80% do vídeo (você já viu ${s.pctVideo}%)`);
  if (s.temProva && !s.provaOk) f.push("passar na prova");
  f.push("tocar no botão Concluir");
  return f;
}

import { CNPJ_TECPRO } from "./site";

/**
 * Termos de uso e Política de privacidade: o texto fica aqui para aparecer igual
 * nas páginas /termos e /privacidade e na janela dos termos na inscrição.
 *
 * Ao mudar qualquer texto, troque VERSAO_TERMOS (data da mudança). Cada aluno fica
 * registrado com a versão que aceitou (painel > ficha do aluno).
 *
 * Texto-base: vale um advogado revisar.
 */
export const VERSAO_TERMOS = "2026-12-25";

/** Data da versão por extenso, ex.: 1º de dezembro de 2026. */
export function versaoPorExtenso(v = VERSAO_TERMOS): string {
  const [a, m, d] = v.split("-").map(Number);
  const meses = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  return `${d === 1 ? "1º" : d} de ${meses[m - 1]} de ${a}`;
}

export const EMAIL_CONTATO_TERMOS = "contato@tecpromultiensino.com.br";

export interface SecaoTexto {
  id?: string;
  t: string;
  p: string[];
}

export const SECOES_TERMOS: SecaoTexto[] = [
  {
    t: "1. Sobre a Tecpro",
    p: [
      `A Tecpro Multi Ensino (CNPJ ${CNPJ_TECPRO}) oferece cursos livres online. Ao se matricular em um curso, gratuito ou pago, você declara que leu e concorda com estes termos e com a nossa Política de privacidade.`,
    ],
  },
  {
    t: "2. Matrícula e acesso",
    p: [
      "O acesso é pessoal e intransferível. Você entra na área do aluno com o e-mail informado na matrícula.",
      "Nos cursos gratuitos, as aulas são liberadas na hora, sem custo. Nos cursos pagos, o acesso é liberado depois da confirmação do pagamento.",
    ],
  },
  {
    id: "gratuitos",
    t: "3. Cursos gratuitos: certificado opcional com taxa",
    p: [
      "Nos cursos gratuitos, a matrícula e todas as aulas são sem custo. O certificado de conclusão é opcional: quem quiser o certificado paga uma taxa ao final do curso.",
      "O valor da taxa aparece na área do aluno quando você conclui o curso, antes de qualquer pagamento. Também oferecemos pacotes com mais de um certificado. Pagamento por Pix, boleto ou cartão.",
      "A taxa do certificado ajuda a manter a plataforma, os vídeos e o atendimento funcionando, o que permite oferecer as aulas gratuitamente.",
      "Você não é obrigado a emitir o certificado. Quem não emite continua com o curso disponível pelo prazo do item 5.",
    ],
  },
  {
    id: "pagos",
    t: "4. Cursos pagos: certificado incluído",
    p: [
      "Nos cursos pagos, você paga somente o valor da matrícula, informado na página do curso. Ao concluir, o certificado é emitido sem nenhuma taxa extra.",
      "Nos cursos pagos, o curso e o seu progresso ficam disponíveis sem prazo para terminar.",
    ],
  },
  {
    id: "prazo",
    t: "5. Prazo de acesso nos cursos gratuitos",
    p: [
      "Nos cursos gratuitos, depois que você conclui todas as aulas, o curso e o seu progresso ficam disponíveis na sua área do aluno por 30 dias.",
      "Se você emitir o certificado dentro desse prazo (com o pagamento confirmado), o curso e o seu progresso ficam disponíveis sem prazo para terminar. O acesso permanente está incluído para quem emite o certificado.",
      "Se o certificado não for emitido em 30 dias, o curso sai da sua área do aluno e o progresso é apagado (aulas assistidas e atividades feitas). Para ter o certificado depois, será preciso se matricular de novo e refazer o curso desde a primeira aula.",
      "Avisamos por e-mail antes do fim do prazo. Um Pix ou boleto gerado e não pago não garante o acesso. Esta regra não vale para os cursos pagos.",
    ],
  },
  {
    t: "6. Conclusão do curso",
    p: ["Para concluir, é preciso assistir às aulas e ser aprovado nas atividades de cada aula, na ordem do curso."],
  },
  {
    t: "7. Certificado",
    p: [
      "O certificado é emitido pela Tecpro na área do aluno, com o nome informado na matrícula. Confira o seu nome com atenção: depois da emissão, correções são feitas pelo nosso atendimento.",
      "Todo certificado tem um código que pode ser conferido na página Validar certificado.",
      "Os cursos da Tecpro são cursos livres, que não dependem de autorização do MEC.",
    ],
  },
  {
    t: "8. Acesso sem prazo",
    p: [
      "Quando falamos em acesso sem prazo (ou vitalício), significa que o curso fica disponível para você enquanto a plataforma da Tecpro estiver em funcionamento.",
    ],
  },
  {
    t: "9. Arrependimento",
    p: ["Compras feitas pela internet podem ser canceladas em até 7 dias, conforme o artigo 49 do Código de Defesa do Consumidor. Para pedir, fale com o nosso atendimento."],
  },
  {
    t: "10. Dados pessoais",
    p: ["O que fazemos com os seus dados está explicado na Política de privacidade, disponível no rodapé do site e na tela de inscrição."],
  },
  {
    t: "11. Mudanças nestes termos",
    p: [
      "Estes termos podem ser atualizados. A data da versão aparece no topo da página, e guardamos qual versão cada aluno aceitou na inscrição.",
    ],
  },
  {
    t: "12. Contato",
    p: [`Dúvidas sobre estes termos: ${EMAIL_CONTATO_TERMOS}.`],
  },
];

export const SECOES_PRIVACIDADE: SecaoTexto[] = [
  {
    t: "1. Quem cuida dos seus dados",
    p: [
      `A Tecpro Multi Ensino (CNPJ ${CNPJ_TECPRO}) é a responsável pelos dados pessoais tratados neste site, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).`,
    ],
  },
  {
    t: "2. Quais dados coletamos",
    p: [
      "Na inscrição: nome, e-mail, celular, cidade e estado. No pagamento: CPF e, no boleto, o endereço. Os dados do cartão são enviados direto ao Mercado Pago e não ficam guardados no nosso site.",
      "Durante o curso: aulas assistidas, atividades feitas, certificados emitidos e mensagens enviadas ao atendimento.",
      "Na inscrição também guardamos a data, a hora, o endereço IP e a versão dos termos que você aceitou, como registro do seu aceite.",
      "Ao navegar: páginas visitadas e de onde você chegou ao site (por exemplo, Google ou Instagram).",
    ],
  },
  {
    t: "3. Para que usamos",
    p: [
      "Para fazer a sua matrícula, liberar as aulas, registrar o seu progresso, emitir e validar o certificado, cobrar pagamentos e emitir comprovantes.",
      "Para falar com você sobre os seus cursos por e-mail ou WhatsApp, por exemplo lembretes de estudo e avisos sobre o certificado e o prazo de acesso.",
      "Para entender como o site é usado e medir os resultados da nossa divulgação.",
    ],
  },
  {
    t: "4. Com quem compartilhamos",
    p: [
      "Somente com os serviços necessários para o site funcionar: a plataforma de ensino parceira que hospeda parte das aulas (para liberar o seu acesso), o Mercado Pago (pagamentos), o serviço de envio de e-mails, a hospedagem do site e o banco de dados.",
      "Se você pedir a carteirinha de estudante: a Monetizze (pagamento) e a FESN (emissão) recebem o seu nome, e-mail e celular.",
      "Usamos também o Google Analytics e o pixel da Meta (Facebook e Instagram) para medir visitas e anúncios. Não vendemos os seus dados.",
    ],
  },
  {
    t: "5. Cookies",
    p: [
      "Usamos cookies para manter você conectado na área do aluno, lembrar de onde você chegou ao site e medir as visitas. Você pode apagar os cookies nas configurações do seu navegador, mas a área do aluno pode deixar de funcionar.",
    ],
  },
  {
    t: "6. Por quanto tempo guardamos",
    p: [
      "Guardamos os seus dados enquanto você tiver cadastro conosco. Dados de pagamento e de emissão de certificado são guardados pelo tempo exigido por lei e para que o certificado possa ser validado.",
      "O progresso de um curso gratuito concluído sem certificado é apagado ao fim do prazo de 30 dias, como explicado nos Termos de uso.",
    ],
  },
  {
    t: "7. Seus direitos",
    p: [
      "Você pode pedir para ver, corrigir ou apagar os seus dados, saber com quem foram compartilhados e deixar de receber nossas mensagens. Basta escrever para " + EMAIL_CONTATO_TERMOS + ".",
    ],
  },
  {
    t: "8. Segurança",
    p: ["Usamos conexão segura (HTTPS) e acesso restrito aos dados. Nenhum sistema é 100% livre de falhas: se algo acontecer com os seus dados, avisaremos você."],
  },
];

import type { Pergunta } from "@/components/Duvidas";

/** Perguntas frequentes: as 6 primeiras aparecem na página inicial; a página /duvidas mostra todas. */
export const PERGUNTAS_FREQUENTES: Pergunta[] = [
  { p: "Os cursos grátis são grátis mesmo?", r: "Sim. Nos cursos marcados como grátis, a matrícula e todas as aulas não custam nada. Ao concluir, você tem a opção de emitir o certificado na área do aluno." },
  { p: "Como recebo o acesso ao curso?", r: "No curso grátis, o acesso é liberado na hora, assim que você faz a matrícula. No curso pago, assim que o pagamento é confirmado (no Pix e no cartão, costuma levar poucos minutos). Os dados de acesso também chegam por e-mail." },
  { p: "Por quanto tempo posso assistir às aulas?", r: "Você estuda no seu ritmo, nos horários que preferir. O prazo de acesso aparece na página de cada curso." },
  { p: "O curso tem certificado?", r: "Sim. Ao concluir todas as aulas, você emite o certificado de conclusão na área do aluno." },
  { p: "Posso estudar pelo celular?", r: "Pode. A plataforma funciona no celular, tablet e computador, com qualquer navegador." },
  { p: "Quais as formas de pagamento dos cursos pagos?", r: "Pix, boleto bancário e cartão de crédito." },
  { p: "Como faço para passar para a próxima aula?", r: "Assista a pelo menos 80% do vídeo e responda à prova da aula. Quando acertar, o botão Concluir libera a próxima aula." },
  { p: "Errei a prova. E agora?", r: "Sem problema: é só tocar em Refazer a prova. Você pode tentar quantas vezes precisar, e pode rever o vídeo antes." },
  { p: "Meu progresso fica salvo?", r: "Fica. Pode parar quando quiser: ao voltar na área do aluno, o botão Continuar leva você direto para a aula onde parou." },
  { p: "Posso fazer mais de um curso ao mesmo tempo?", r: "Pode. Todos os seus cursos ficam juntos em Meus cursos, na área do aluno." },
  { p: "Esqueci minha senha. Como entro?", r: "Na tela Entrar, digite seu e-mail e toque em Esqueci a senha. Um código chega no seu e-mail (olhe também o spam). Com ele você entra e pode criar uma senha nova em Minha senha." },
  { p: "Como alguém confere se meu certificado é verdadeiro?", r: "Todo certificado tem um código de verificação e um QR Code. Qualquer pessoa pode conferir na página Validar certificado, aqui no site." },
];

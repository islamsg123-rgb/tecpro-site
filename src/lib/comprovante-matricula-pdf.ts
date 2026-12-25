import "server-only";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { AZUL, centralizado, CINZA, CINZA_CLARO, dataPorExtenso, formatarCpf, LARANJA, ler, quebrar } from "./certificado-pdf";
import { CNPJ_TECPRO, SITE_OFICIAL } from "./site";

export interface DadosMatricula {
  nome: string;
  cpf: string | null;
  cursoNome: string;
  cargaHoraria: number;
}

/** Comprovante de matrícula (A4 em pé). Diz com clareza que é curso livre: quem analisa decide sabendo disso. */
export async function gerarPdfMatricula(d: DadosMatricula, agora = new Date()): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle("Comprovante de matrícula");
  pdf.setAuthor("Tecpro Multi Ensino");
  const [regular, semi, negrito, logo, assinatura] = await Promise.all([
    ler("src/assets/fontes/Poppins-400.ttf").then((b) => pdf.embedFont(b, { subset: true })),
    ler("src/assets/fontes/Poppins-600.ttf").then((b) => pdf.embedFont(b, { subset: true })),
    ler("src/assets/fontes/Poppins-700.ttf").then((b) => pdf.embedFont(b, { subset: true })),
    ler("public/logo-tecpro-transparente.png").then((b) => pdf.embedPng(b)),
    ler("src/assets/assinatura-coordenacao.png").then((b) => pdf.embedPng(b)),
  ]);

  const page = pdf.addPage([595, 842]);
  const W = page.getWidth();
  const H = page.getHeight();
  const M = 60;

  // Faixa azul com a logo
  page.drawRectangle({ x: 0, y: H - 120, width: W, height: 120, color: AZUL });
  page.drawRectangle({ x: 0, y: H - 124, width: W, height: 4, color: LARANJA });
  const la = 60;
  const ll = (logo.width / logo.height) * la;
  page.drawImage(logo, { x: (W - ll) / 2, y: H - 90, width: ll, height: la });

  centralizado(page, "COMPROVANTE DE MATRÍCULA", H - 180, negrito, 19);

  const cpf = formatarCpf(d.cpf);
  const texto = `Declaramos que ${d.nome}${cpf ? `, CPF ${cpf},` : ""} está regularmente matriculado(a) na Tecpro Multi Ensino, CNPJ ${CNPJ_TECPRO}, e com o curso abaixo em andamento nesta data.`;
  let y = H - 228;
  for (const linha of quebrar(texto, regular, 12, W - M * 2)) {
    page.drawText(linha, { x: M, y, size: 12, font: regular, color: AZUL });
    y -= 20;
  }

  y -= 18;
  const linhas: [string, string][] = [
    ["Aluno(a)", d.nome],
    ...(cpf ? ([["CPF", cpf]] as [string, string][]) : []),
    ["Curso", d.cursoNome],
    ["Tipo de curso", "Curso livre"],
    ["Modalidade", "Online (a distância)"],
    ["Carga horária", `${d.cargaHoraria} horas`],
    ["Situação", "Matriculado(a), curso em andamento"],
  ];
  const xValor = M + 130;
  for (const [rotulo, valor] of linhas) {
    page.drawText(rotulo, { x: M, y, size: 10, font: regular, color: CINZA });
    for (const linha of quebrar(valor, semi, 11.5, W - M - xValor)) {
      page.drawText(linha, { x: xValor, y, size: 11.5, font: semi, color: AZUL });
      y -= 16;
    }
    page.drawLine({ start: { x: M, y: y + 5 }, end: { x: W - M, y: y + 5 }, thickness: 0.6, color: CINZA_CLARO });
    y -= 14;
  }

  centralizado(page, `Emitido em ${dataPorExtenso(agora.toISOString())}`, y - 26, regular, 11, CINZA);

  // Assinatura institucional (a mesma do certificado)
  const as = 105;
  page.drawImage(assinatura, { x: (W - as) / 2, y: 153, width: as, height: (assinatura.height / assinatura.width) * as });
  page.drawLine({ start: { x: W / 2 - 120, y: 160 }, end: { x: W / 2 + 120, y: 160 }, thickness: 0.8, color: AZUL });
  centralizado(page, "Tecpro Multi Ensino", 143, semi, 11);
  centralizado(page, "Coordenação pedagógica", 128, regular, 9, CINZA);

  page.drawRectangle({ x: 0, y: 0, width: W, height: 6, color: LARANJA });
  centralizado(page, "Curso livre com base no Decreto nº 5.154, de 23 de julho de 2004.", 52, regular, 8, rgb(0.08, 0.08, 0.1));
  centralizado(page, `CNPJ ${CNPJ_TECPRO}  ·  ${SITE_OFICIAL.replace(/^https?:\/\//, "")}  ·  contato@tecpromultiensino.com.br`, 36, regular, 8, CINZA);
  return pdf.save();
}

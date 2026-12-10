import "server-only";
import type { Certificado } from "./dados";
import { dadosExtrasAluno } from "./dados/painel";
import { gerarPdfCertificado } from "./certificado-pdf";
import { titulosLocais } from "./conteudo-escola";
import { getModulos } from "./cursos";
import { slugify } from "./escola-avancada/adapter";
import { SITE_OFICIAL } from "./site";
import { comDatasDoCertificado } from "./datas-certificado";

/** Link permanente do PDF e da página de validação (sempre no endereço oficial). */
export const linkPdfCertificado = (codigo: string) => `${SITE_OFICIAL}/certificados/${codigo}/pdf`;
export const linkValidarCertificado = (codigo: string) => `${SITE_OFICIAL}/validar/${codigo}`;
export const nomeArquivoCertificado = (cert: Certificado) => `certificado-${slugify(cert.cursoNome)}.pdf`;

/** PDF do certificado. CPF vem do cadastro; se não tiver, o certificado sai sem ele. */
export async function pdfDoCertificado(cert: Certificado): Promise<Uint8Array> {
  const cpf = await dadosExtrasAluno(cert.email).then((d) => d.cpf).catch(() => null);
  const comDatas = await comDatasDoCertificado(cert);
  return gerarPdfCertificado({ ...comDatas, cpf, aulas: await aulasDoCurso(cert.cursoId) }, linkValidarCertificado(cert.codigo));
}

/** Títulos das aulas para o verso (conteúdo programático). Sem lista, o PDF sai só com a frente. */
async function aulasDoCurso(cursoId: string): Promise<string[]> {
  const locais = titulosLocais(cursoId).filter((t) => t.trim());
  if (locais.length) return locais;
  const mods = await getModulos(cursoId).catch(() => []);
  return mods.flatMap((m) => m.aulas.map((a) => a.titulo));
}

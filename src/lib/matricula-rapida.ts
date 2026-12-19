import "server-only";
import { alunoLogado } from "./auth";
import { obterAluno } from "./dados";
import { dadosExtrasAluno } from "./dados/painel";
import { aceitesDoAluno } from "./dados/aceite-termos";
import { VERSAO_TERMOS } from "./termos";
import { soDigitos, telefoneValido } from "./validacao";

export interface DadosMatriculaRapida {
  nome: string;
  email: string;
  cpf: string;
  telefone: string;
}

/**
 * Matrícula grátis com 1 toque: vale para o aluno que está logado, já tem nome e celular no cadastro
 * e já aceitou esta versão dos Termos de uso em outra matrícula ou compra.
 * Nesse caso não precisa preencher o formulário de novo nem marcar a caixinha outra vez.
 * Devolve null quando falta qualquer uma dessas coisas (aí aparece o formulário normal, já preenchido).
 */
export async function dadosMatriculaRapida(): Promise<DadosMatriculaRapida | null> {
  try {
    const logado = await alunoLogado();
    if (!logado) return null;
    const [registro, extras, aceites] = await Promise.all([
      obterAluno(logado.email),
      dadosExtrasAluno(logado.email),
      aceitesDoAluno(logado.email),
    ]);
    const nome = (registro?.nome ?? "").replace(/\s+/g, " ").trim();
    const telefone = soDigitos(extras?.telefone ?? "");
    if (nome.split(" ").length < 2 || !telefoneValido(telefone)) return null;
    if (!aceites.some((a) => a.versao === VERSAO_TERMOS)) return null;
    return { nome, email: logado.email, cpf: soDigitos(extras?.cpf ?? ""), telefone };
  } catch (e) {
    console.warn("[matricula-rapida]", e instanceof Error ? e.message : e);
    return null;
  }
}

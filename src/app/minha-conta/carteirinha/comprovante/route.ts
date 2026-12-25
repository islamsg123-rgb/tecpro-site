import { alunoLogado } from "@/lib/auth";
import { acessoVendaCarteirinha, requisitosCarteirinha } from "@/lib/carteirinha-venda";
import { gerarPdfMatricula } from "@/lib/comprovante-matricula-pdf";
import { obterAluno } from "@/lib/dados";
import { dadosExtrasAluno } from "@/lib/dados/painel";

/** Comprovante de matrícula em PDF, só do próprio aluno e só de curso em andamento. */
export async function GET(req: Request) {
  const aluno = await alunoLogado();
  if (!aluno) return Response.redirect(new URL("/entrar", req.url));
  if (!(await acessoVendaCarteirinha())) return new Response("Não encontrado", { status: 404 });
  const slug = new URL(req.url).searchParams.get("curso");
  const [{ emAndamento }, registro, extras] = await Promise.all([
    requisitosCarteirinha(aluno.email),
    obterAluno(aluno.email),
    dadosExtrasAluno(aluno.email).catch(() => null),
  ]);
  const c = emAndamento.find((x) => x.curso.slug === slug);
  if (!c) return new Response("Curso em andamento não encontrado", { status: 404 });
  const nome = registro?.nome?.trim();
  if (!nome) return new Response("Seu cadastro está sem nome. Fale com o suporte da Tecpro.", { status: 409 });
  const pdf = await gerarPdfMatricula({
    nome,
    cpf: extras?.cpf ?? null,
    cursoNome: c.curso.nome,
    cargaHoraria: c.curso.cargaHoraria,
  });
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="comprovante-matricula-${c.curso.slug}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}

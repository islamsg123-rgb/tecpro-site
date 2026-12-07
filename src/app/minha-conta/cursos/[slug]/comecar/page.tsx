import { notFound, redirect } from "next/navigation";
import { cursoDoAluno, exigirAluno } from "@/lib/area-aluno";

/**
 * Atalho "Começar o curso": leva direto para a aula que falta (para quem nunca começou, a 1ª aula).
 * Usado pelo botão dos e-mails de quem ainda não começou e pela tela de matrícula grátis concluída.
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export default async function Comecar({ params }: Props) {
  const { slug } = await params;
  const aluno = await exigirAluno();
  const c = await cursoDoAluno(aluno.email, slug);
  if (!c) notFound();
  const aula = c.proxima;
  redirect(aula ? `/minha-conta/cursos/${slug}/aulas/${encodeURIComponent(aula.id)}` : `/minha-conta/cursos/${slug}`);
}

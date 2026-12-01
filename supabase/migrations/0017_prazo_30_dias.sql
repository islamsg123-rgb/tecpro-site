-- Prazo de 30 dias para quem concluiu um curso gratuito e não pagou o certificado.
-- Deixa a tabela lembretes_certificado aceitar o 4º e-mail ("comprar4": último aviso do prazo)
-- e cria um índice para a ficha do aluno achar rápido os cursos que saíram pelo prazo.
-- Rodar no Supabase: SQL Editor > New query > colar tudo e clicar em Run.
-- Pode rodar mais de uma vez sem problema.

alter table public.lembretes_certificado drop constraint if exists lembretes_certificado_tipo_check;
alter table public.lembretes_certificado
  add constraint lembretes_certificado_tipo_check check (tipo in ('comprar', 'comprar2', 'comprar3', 'comprar4', 'entrega'));

create index if not exists cursos_removidos_por on public.cursos_removidos (removido_por);

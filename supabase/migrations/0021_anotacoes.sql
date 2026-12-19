-- Anotações do aluno em cada aula (bloco "Minhas anotações" embaixo do vídeo).
-- Rodar no Supabase: SQL Editor > New query > colar e executar.
create table if not exists public.anotacoes (
  email         text not null,           -- sempre em minúsculas
  curso_id      text not null,
  aula_id       text not null,
  texto         text not null default '',
  atualizado_em timestamptz not null default now(),
  primary key (email, curso_id, aula_id)
);

alter table public.anotacoes enable row level security;
grant select, insert, update, delete on public.anotacoes to service_role;

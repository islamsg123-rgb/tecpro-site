-- Pré-lista da carteirinha de estudante: alunos que tocaram em "Quero a minha" em Meus cursos.
-- Rodar no Supabase: SQL Editor > New query > colar e executar.
create table if not exists public.carteirinha_interesse (
  email            text primary key,       -- sempre em minúsculas
  nome             text,
  tinha_certificado boolean not null default false,  -- no dia do pedido
  estava_estudando  boolean not null default false,  -- no dia do pedido
  criado_em        timestamptz not null default now()
);

alter table public.carteirinha_interesse enable row level security;
grant select, insert, update, delete on public.carteirinha_interesse to service_role;

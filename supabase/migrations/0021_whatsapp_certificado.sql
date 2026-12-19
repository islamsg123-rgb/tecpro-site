-- WhatsApp automático do certificado (mensagens pela API oficial da Meta).
-- Rodar no Supabase: SQL Editor > New query > colar tudo e clicar em Run.
-- Pode rodar mais de uma vez sem problema.

create table if not exists public.whatsapp_certificado (
  id             bigserial primary key,
  etapa          smallint not null check (etapa between 1 and 3),  -- 1ª, 2ª ou 3ª mensagem
  email          text not null,
  curso_id       text not null,
  curso_nome     text,
  nome           text,
  telefone       text,                 -- 55 + DDD + número, como foi enviado
  wamid          text,                 -- id da mensagem na Meta (para saber se foi entregue/lida)
  status         text not null check (status in ('reservado', 'enviado', 'entregue', 'lido', 'erro', 'pulado')),
  detalhe        text,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  unique (etapa, email, curso_id)      -- cada mensagem sai no máximo 1 vez por aluno e curso
);
create index if not exists whatsapp_certificado_criado_em on public.whatsapp_certificado (criado_em desc);
create index if not exists whatsapp_certificado_wamid on public.whatsapp_certificado (wamid);
create index if not exists whatsapp_certificado_telefone on public.whatsapp_certificado (telefone);

alter table public.whatsapp_certificado enable row level security;
grant select, insert, update, delete on public.whatsapp_certificado to service_role;
grant usage, select on sequence public.whatsapp_certificado_id_seq to service_role;

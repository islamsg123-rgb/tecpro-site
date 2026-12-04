-- Sequência de 8 e-mails do certificado (2026-12-03).
-- Deixa a tabela lembretes_certificado aceitar os e-mails novos: comprar5 (3 dias), comprar6 (14 dias),
-- comprar7 (20 dias) e comprar8 (28 dias). Os antigos continuam: comprar (1 hora), comprar2 (1 dia),
-- comprar3 (7 dias) e comprar4 (25 dias).
-- Rodar no Supabase: SQL Editor > New query > colar tudo e clicar em Run.
-- Pode rodar mais de uma vez sem problema.

alter table public.lembretes_certificado drop constraint if exists lembretes_certificado_tipo_check;
alter table public.lembretes_certificado
  add constraint lembretes_certificado_tipo_check check (tipo in (
    'comprar', 'comprar2', 'comprar3', 'comprar4', 'comprar5', 'comprar6', 'comprar7', 'comprar8', 'entrega'
  ));

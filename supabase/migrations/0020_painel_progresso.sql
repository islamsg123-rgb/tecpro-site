-- Painel mais rápido, parte 2 (2026-12-08).
-- Cria uma "conta pronta" no banco para Lembretes e Progresso não lerem a tabela de progresso inteira
-- (mais de 95 mil linhas, de 1000 em 1000):
--   painel_progresso_pares() -> para cada aluno e curso: última atividade e as aulas concluídas
-- Ignora o que foi marcado pelo antigo "Modo teste".
-- Não muda nem apaga nenhum dado. Se não for rodado, o site continua funcionando (só fica mais lento).
-- Rodar no Supabase: SQL Editor > New query > colar tudo e clicar em Run. Pode rodar mais de uma vez.

create or replace function public.painel_progresso_pares()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(json_agg(json_build_array(email, curso_id, ultima, aulas)), '[]'::json)
  from (
    select p.email, p.curso_id, max(p.concluida_em) as ultima,
           coalesce(array_agg(p.aula_id) filter (where p.aula_id not like '%#%'), '{}') as aulas
    from public.progresso p
    where p.aula_id <> '#teste'
      and not exists (
        select 1 from public.progresso t
        where t.aula_id = '#teste' and t.email = p.email and t.curso_id = p.curso_id and t.concluida_em = p.concluida_em
      )
    group by p.email, p.curso_id
  ) x;
$$;

revoke all on function public.painel_progresso_pares() from public, anon, authenticated;
grant execute on function public.painel_progresso_pares() to service_role;

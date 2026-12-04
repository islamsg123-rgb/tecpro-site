-- Painel mais rápido (2026-12-04).
-- Cria duas "contas prontas" no banco para o painel não precisar ler a tabela de progresso inteira:
--   painel_ultima_atividade()  -> último dia em que cada aluno estudou
--   painel_aulas_por_curso()   -> quantas aulas cada aluno concluiu em cada curso
-- Não muda nem apaga nenhum dado. Se não for rodado, o site continua funcionando (só fica mais lento).
-- Rodar no Supabase: SQL Editor > New query > colar tudo e clicar em Run.
-- Pode rodar mais de uma vez sem problema.

create or replace function public.painel_ultima_atividade()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(json_object_agg(email, ultima), '{}'::json)
  from (select email, max(concluida_em) as ultima from public.progresso group by email) t;
$$;

create or replace function public.painel_aulas_por_curso()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(json_agg(json_build_array(email, curso_id, aulas, ultima)), '[]'::json)
  from (
    select email, curso_id, count(*) as aulas, max(concluida_em) as ultima
    from public.progresso
    where aula_id not like '%#%'
    group by email, curso_id
  ) t;
$$;

-- Só o servidor do site (chave secreta) pode usar.
revoke all on function public.painel_ultima_atividade() from public, anon, authenticated;
revoke all on function public.painel_aulas_por_curso() from public, anon, authenticated;
grant execute on function public.painel_ultima_atividade() to service_role;
grant execute on function public.painel_aulas_por_curso() to service_role;

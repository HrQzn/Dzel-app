-- ============================================================================
-- 007 — Cópia diária dos registros, dentro do próprio banco
-- ----------------------------------------------------------------------------
-- O plano gratuito do Supabase não faz cópia de segurança: uma exclusão por
-- engano, ou por uma conta mal usada, não tinha volta. Toda madrugada os
-- registros são copiados para o esquema "copias", que o app não enxerga.
-- Ficam guardados os últimos 30 dias, até o limite de 100 MB.
--
-- A foto do visitante não é copiada: fica dentro do próprio registro, é pesada
-- e não deve continuar guardada depois que o visitante for excluído.
--
-- Não substitui uma cópia fora do Supabase: se o projeto inteiro for apagado,
-- estas cópias vão junto.
-- ============================================================================

create schema if not exists copias;
revoke all on schema copias from public;

create table if not exists copias.diarias (
  dia      date        not null,
  tabela   text        not null,
  linhas   integer     not null,
  dados    jsonb       not null,
  feita_em timestamptz not null default now(),
  primary key (dia, tabela)
);
alter table copias.diarias enable row level security;  -- sem regra: só o dono do banco lê
revoke all on copias.diarias from public, anon, authenticated;

create or replace function copias.copiar_registros()
returns void
language plpgsql
set search_path = ''
as $$
declare
  hoje constant date := (now() at time zone 'America/Sao_Paulo')::date;
  qual text;
begin
  foreach qual in array array[
    'demandas', 'projetos', 'contratos', 'contratos_avaliacoes', 'ocorrencias',
    'eventos', 'crachas', 'visitantes', 'frota', 'profiles'
  ] loop
    begin
      -- vale a primeira cópia do dia: rodar de novo depois de uma perda não a troca
      execute format(
        'insert into copias.diarias (dia, tabela, linhas, dados)
         select $1, %L, count(*), coalesce(jsonb_agg(to_jsonb(r) - ''foto''), ''[]''::jsonb)
           from public.%I r
         on conflict (dia, tabela) do nothing', qual, qual) using hoje;
    exception when others then
      raise warning 'cópia de % não foi feita: %', qual, sqlerrm;  -- as outras seguem
    end;
  end loop;

  -- some o que passou de 30 dias e, se as cópias passarem de 100 MB, os dias mais antigos
  delete from copias.diarias c
   using (select dia, sum(sum(pg_column_size(dados))) over (order by dia desc) as acumulado
            from copias.diarias group by dia) d
   where d.dia = c.dia and c.dia < hoje
     and (c.dia < hoje - 30 or d.acumulado > 100 * 1024 * 1024);
end;
$$;
revoke all on function copias.copiar_registros() from public, anon, authenticated;

-- todo dia às 2h20 de São Paulo (5h20 UTC)
select cron.schedule('copia-diaria', '20 5 * * *', 'select copias.copiar_registros()');

-- primeira cópia, agora
select copias.copiar_registros();

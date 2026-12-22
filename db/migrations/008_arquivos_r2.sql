-- ============================================================================
-- 008 — Arquivos no Cloudflare R2, com controle de espaço
-- ----------------------------------------------------------------------------
-- Os dados e textos continuam aqui. Fotos, anexos e PDFs novos vão para o R2, por
-- meio do Worker em worker/. Esta migração guarda a lista do que está lá
-- (public.arquivos), decide quem pode ler, enviar e apagar, e não deixa o total
-- passar do limite, para a conta ficar dentro do uso gratuito.
--
-- O caminho é o mesmo no R2 e nos registros: r2/<área>/<ano>/<código>.<extensão>.
-- As funções que mudam a lista só atendem o Worker: pedem a chave dele, da qual
-- aqui fica só o resumo (interno.arquivos_config). Sem chave definida, recusam tudo.
--
-- Volta: db/rollback/008_arquivos_r2_ROLLBACK.sql
-- ============================================================================

create schema if not exists interno;
revoke all on schema interno from public;

create table interno.arquivos_config (
  unico      boolean primary key default true check (unico),
  chave_hash text,
  limite     bigint not null default 9000000000   -- 9 GB; o R2 dá 10 GB por mês
);
insert into interno.arquivos_config default values;
alter table interno.arquivos_config enable row level security;
revoke all on interno.arquivos_config from public, anon, authenticated;

create table public.arquivos (
  path        text primary key check (path ~ '^r2/(demandas|ocorrencias|projetos|contratos|visitantes)/[0-9]{4}/[a-z0-9-]+\.[a-z]+$'),
  pasta       text generated always as (split_part(path, '/', 2)) stored,
  tamanho     bigint not null check (tamanho > 0),
  tipo        text not null,
  enviado_por uuid default auth.uid(),
  criado_em   timestamptz not null default now()
);
alter table public.arquivos enable row level security;
revoke all on public.arquivos from public, anon, authenticated;
grant select on public.arquivos to authenticated;

create index demandas_foto_path on public.demandas (foto_path) where foto_path is not null;
create index visitantes_foto_r2 on public.visitantes (foto) where foto like 'r2/%';

-- Quem pode, por área ---------------------------------------------------------
create or replace function public.arquivos_pode(area text, acao text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.ativo and (p.is_admin or exists (
      select 1 from unnest(case when area = 'demandas' then array['demandas', 'predial', 'ar', 'limpeza'] else array[area] end) m
      where coalesce((p.permissoes -> m ->> acao)::boolean, false))))
$$;

-- Ler: mesma regra dos registros (migração 004). A foto da demanda abre para quem lê
-- a demanda e para quem enviou, enquanto ela ainda não foi salva.
create policy "Arquivos: admin ou quem vê a área lê" on public.arquivos
  for select to authenticated
  using (
    case when pasta = 'demandas' then
      exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.ativo and (p.is_admin or p.id = enviado_por))
      or exists (select 1 from public.demandas d where d.foto_path = arquivos.path)
    else public.arquivos_pode(pasta, 'ver') end
  );

create or replace function public.arquivos_liberados(caminhos text[])
returns setof text
language sql stable set search_path = ''
as $$ select path from public.arquivos where path = any (caminhos) $$;

-- Uso interno -------------------------------------------------------------------
create or replace function interno.conferir_chave(chave text)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from interno.arquivos_config
                 where chave_hash = encode(sha256(convert_to(chave, 'UTF8')), 'hex')) then
    raise exception 'Pedido não autorizado.' using errcode = '42501';
  end if;
end $$;

create or replace function interno.exigir_admin()
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and ativo and is_admin) then
    raise exception 'Só o administrador pode fazer isso.' using errcode = '42501';
  end if;
end $$;

-- O arquivo ainda está em algum registro?
create or replace function interno.arquivo_em_uso(a public.arquivos)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case a.pasta
    when 'demandas'    then exists (select 1 from public.demandas where foto_path = a.path)
    when 'visitantes'  then exists (select 1 from public.visitantes where foto = a.path)
    when 'contratos'   then exists (select 1 from public.contratos where pdf_path = a.path)
    when 'ocorrencias' then exists (select 1 from public.ocorrencias where anexos @> jsonb_build_array(jsonb_build_object('path', a.path)))
    when 'projetos'    then exists (select 1 from public.projetos where documentos @> jsonb_build_array(jsonb_build_object('path', a.path)))
  end
$$;

-- Chamadas pelo Worker, com o login de quem pediu --------------------------------
create or replace function public.arquivos_registrar(chave text, caminho text, bytes bigint, mime text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare teto bigint;
begin
  perform interno.conferir_chave(chave);
  if not public.arquivos_pode(split_part(caminho, '/', 2), 'editar') then
    raise exception 'Sua conta não pode enviar arquivos nesta área.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('arquivos'));  -- dois envios juntos não furam o limite
  select limite into teto from interno.arquivos_config;
  if (select coalesce(sum(tamanho), 0) from public.arquivos) + bytes > teto then
    raise exception 'O espaço de arquivos está cheio. Peça ao administrador para fazer uma limpeza.' using errcode = '53100';
  end if;
  insert into public.arquivos (path, tamanho, tipo) values (caminho, bytes, mime);
end $$;

-- Dos caminhos pedidos, os que a conta pode apagar: só arquivo fora de qualquer registro
create or replace function public.arquivos_apagaveis(chave text, caminhos text[])
returns setof text
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.conferir_chave(chave);
  return query select a.path from public.arquivos a
    where a.path = any (caminhos)
      and (public.arquivos_pode(a.pasta, 'editar') or public.arquivos_pode(a.pasta, 'excluir'))
      and not interno.arquivo_em_uso(a);
end $$;

create or replace function public.arquivos_dar_baixa(chave text, caminhos text[])
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.conferir_chave(chave);
  delete from public.arquivos a where a.path = any (caminhos)
    and (public.arquivos_pode(a.pasta, 'editar') or public.arquivos_pode(a.pasta, 'excluir'))
    and not interno.arquivo_em_uso(a);
end $$;

-- Limpeza (administrador) ---------------------------------------------------------
-- Contratos e projetos nunca entram: são documentos.
create or replace function interno.arquivos_da_limpeza(alvo text, dias integer)
returns setof public.arquivos
language sql stable security definer set search_path = ''
as $$
  -- um dia de folga: o arquivo sobe antes de o registro ser salvo
  select a.* from public.arquivos a
   where alvo = 'sem_registro' and a.criado_em < now() - interval '1 day' and not interno.arquivo_em_uso(a)
  union all
  select a.* from public.arquivos a join public.visitantes v on v.foto = a.path
   where alvo = 'visitantes' and v.saida < now() - make_interval(days => greatest(dias, 1))
  union all
  select a.* from public.arquivos a join public.demandas d on d.foto_path = a.path
   where alvo = 'demandas' and d.status = 'Concluído' and d.data_fim < now() - make_interval(days => greatest(dias, 1))
  union all
  select a.* from public.arquivos a
   where alvo = 'ocorrencias' and a.pasta = 'ocorrencias'
     and exists (select 1 from public.ocorrencias o where o.anexos @> jsonb_build_array(jsonb_build_object('path', a.path)))
     and not exists (select 1 from public.ocorrencias o where o.anexos @> jsonb_build_array(jsonb_build_object('path', a.path))
                     and (o.data_encerramento is null or o.data_encerramento >= now() - make_interval(days => greatest(dias, 1))))
$$;

create or replace function public.arquivos_resumo()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir_admin();
  return jsonb_build_object(
    'limite', (select limite from interno.arquivos_config),
    'usado', (select coalesce(sum(tamanho), 0) from public.arquivos),
    'banco', pg_database_size(current_database()),
    'areas', (select coalesce(jsonb_object_agg(pasta, jsonb_build_object('n', n, 'bytes', b)), '{}'::jsonb)
              from (select pasta, count(*) n, sum(tamanho) b from public.arquivos group by pasta) x));
end $$;

create or replace function public.arquivos_limpeza_previa(alvo text, dias integer)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir_admin();
  return (select jsonb_build_object('n', count(distinct path), 'bytes', coalesce(sum(tamanho), 0))
          from (select distinct path, tamanho from interno.arquivos_da_limpeza(alvo, dias)) x);
end $$;

create or replace function public.arquivos_limpeza_lista(chave text, alvo text, dias integer)
returns setof text
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.conferir_chave(chave);
  perform interno.exigir_admin();
  return query select distinct path from interno.arquivos_da_limpeza(alvo, dias) order by path limit 500;
end $$;

-- Depois que o R2 apagou: tira o arquivo dos registros e da lista. O registro fica.
create or replace function public.arquivos_limpeza_baixa(chave text, caminhos text[])
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.conferir_chave(chave);
  perform interno.exigir_admin();
  update public.demandas set foto_path = null where foto_path = any (caminhos);
  update public.visitantes set foto = null where foto = any (caminhos);
  update public.ocorrencias o
     set anexos = (select coalesce(jsonb_agg(x order by i), '[]'::jsonb)
                   from jsonb_array_elements(o.anexos) with ordinality e(x, i)
                   where not coalesce(x ->> 'path' = any (caminhos), false))
   where jsonb_typeof(o.anexos) = 'array'
     and exists (select 1 from jsonb_array_elements(o.anexos) x where x ->> 'path' = any (caminhos));
  delete from public.arquivos where path = any (caminhos);
end $$;

-- Acessos ----------------------------------------------------------------------
revoke all on all functions in schema interno from public, anon, authenticated;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname like 'arquivos\_%' loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

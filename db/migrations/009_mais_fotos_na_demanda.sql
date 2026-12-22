-- ============================================================================
-- 009 — Até 6 fotos por demanda
-- ----------------------------------------------------------------------------
-- A primeira foto continua em foto_path (nada é convertido); as outras, até 5, ficam
-- em mais_fotos, na ordem em que saem na O.S. As regras de leitura, exclusão e
-- limpeza dos arquivos (migração 008) passam a olhar as duas colunas.
--
-- Volta: db/rollback/009_mais_fotos_na_demanda_ROLLBACK.sql
-- ============================================================================

alter table public.demandas
  add column mais_fotos text[] not null default '{}'
  constraint demandas_mais_fotos_limite check (cardinality(mais_fotos) <= 5);
create index demandas_mais_fotos on public.demandas using gin (mais_fotos);

drop policy "Arquivos: admin ou quem vê a área lê" on public.arquivos;
create policy "Arquivos: admin ou quem vê a área lê" on public.arquivos
  for select to authenticated
  using (
    case when pasta = 'demandas' then
      exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.ativo and (p.is_admin or p.id = enviado_por))
      or exists (select 1 from public.demandas d where d.foto_path = arquivos.path)
      or exists (select 1 from public.demandas d where d.mais_fotos @> array[arquivos.path])
    else public.arquivos_pode(pasta, 'ver') end
  );

create or replace function interno.arquivo_em_uso(a public.arquivos)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case a.pasta
    when 'demandas'    then exists (select 1 from public.demandas where foto_path = a.path)
                         or exists (select 1 from public.demandas where mais_fotos @> array[a.path])
    when 'visitantes'  then exists (select 1 from public.visitantes where foto = a.path)
    when 'contratos'   then exists (select 1 from public.contratos where pdf_path = a.path)
    when 'ocorrencias' then exists (select 1 from public.ocorrencias where anexos @> jsonb_build_array(jsonb_build_object('path', a.path)))
    when 'projetos'    then exists (select 1 from public.projetos where documentos @> jsonb_build_array(jsonb_build_object('path', a.path)))
  end
$$;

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
  select a.* from public.arquivos a join public.demandas d on d.foto_path = a.path or d.mais_fotos @> array[a.path]
   where alvo = 'demandas' and d.status = 'Concluído' and d.data_fim < now() - make_interval(days => greatest(dias, 1))
  union all
  select a.* from public.arquivos a
   where alvo = 'ocorrencias' and a.pasta = 'ocorrencias'
     and exists (select 1 from public.ocorrencias o where o.anexos @> jsonb_build_array(jsonb_build_object('path', a.path)))
     and not exists (select 1 from public.ocorrencias o where o.anexos @> jsonb_build_array(jsonb_build_object('path', a.path))
                     and (o.data_encerramento is null or o.data_encerramento >= now() - make_interval(days => greatest(dias, 1))))
$$;

create or replace function public.arquivos_limpeza_baixa(chave text, caminhos text[])
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform interno.conferir_chave(chave);
  perform interno.exigir_admin();
  update public.demandas set foto_path = null where foto_path = any (caminhos);
  update public.demandas
     set mais_fotos = array(select f from unnest(mais_fotos) with ordinality u(f, i) where f <> all (caminhos) order by i)
   where mais_fotos && caminhos;
  update public.visitantes set foto = null where foto = any (caminhos);
  update public.ocorrencias o
     set anexos = (select coalesce(jsonb_agg(x order by i), '[]'::jsonb)
                   from jsonb_array_elements(o.anexos) with ordinality e(x, i)
                   where not coalesce(x ->> 'path' = any (caminhos), false))
   where jsonb_typeof(o.anexos) = 'array'
     and exists (select 1 from jsonb_array_elements(o.anexos) x where x ->> 'path' = any (caminhos));
  delete from public.arquivos where path = any (caminhos);
end $$;

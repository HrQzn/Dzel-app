-- ============================================================================
-- 010: Arquivo sem registro pode ser limpo 2 horas depois do envio (eram 24)
-- ----------------------------------------------------------------------------
-- A folga existe porque o arquivo sobe antes de o registro ser salvo. Se a gravação
-- da demanda falhar e a pessoa tentar de novo mais de 1 hora depois, o app reenvia
-- a foto (assets/js/14-extras.js), para o registro nunca apontar para um arquivo já
-- limpo. Os outros prazos da limpeza não mudam.
--
-- Volta: db/rollback/010_limpeza_em_2_horas_ROLLBACK.sql
-- ============================================================================

create or replace function interno.arquivos_da_limpeza(alvo text, dias integer)
returns setof public.arquivos
language sql stable security definer set search_path = ''
as $$
  -- duas horas de folga: o arquivo sobe antes de o registro ser salvo
  select a.* from public.arquivos a
   where alvo = 'sem_registro' and a.criado_em < now() - interval '2 hours' and not interno.arquivo_em_uso(a)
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

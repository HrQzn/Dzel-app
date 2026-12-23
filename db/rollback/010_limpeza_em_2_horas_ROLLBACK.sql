-- Volta da 010: arquivo sem registro só entra na limpeza 24 horas depois do envio.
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

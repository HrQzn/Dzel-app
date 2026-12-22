-- ============================================================================
-- Migração 004 — cada conta lê só os registros das áreas que enxerga no app
-- ============================================================================
-- Administrador lê tudo. As outras contas leem a área em que têm "Ver", que é o
-- que as telas já mostram. Continua valendo só para conta ativa.
--
-- Demandas: quem tem "Demandas (Geral)" lê todas. Quem tem só Predial, Ar ou
-- Limpeza lê as da própria área (função areas_da_demanda, abaixo).
-- Contratos: também para quem tem Ocorrências ou Projetos, porque os
-- formulários dessas abas usam a lista de contratos.
--
-- Como o banco só altera ou exclui o que a conta consegue ler, a regra vale
-- também para alterar e excluir demandas de outra área.
--
-- Volta: db/rollback/004_ler_exige_ver_ROLLBACK.sql
-- ============================================================================

-- Áreas técnicas de uma demanda: a aba em que o app a mostra e a da contratada.
-- A primeira parte repete getCategoriaDemanda (assets/js/02-dados-sla.js): se a
-- regra de lá mudar, mude aqui também. A segunda garante que a área continue
-- lendo o que ela mesma registra, mesmo quando o texto leva a demanda para outra
-- aba (ex.: Limpeza com a palavra "porta" aparece em Predial).
CREATE OR REPLACE FUNCTION public.areas_da_demanda(titulo text, setor text, contratada text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT CASE
           WHEN c LIKE '%AR CONDICIONADO%' OR t LIKE '%AR CONDICIONADO%' THEN ARRAY['ar']
           WHEN c LIKE '%PREDIAL%' OR t ~ 'PREDIAL|ELÉTRICA|PINTURA|PORTA|FECHADURA' THEN ARRAY['predial']
           WHEN c LIKE '%LIMPEZA%' OR t ~ 'LIMPEZA|COPA|CAFÉ|ÁGUA' THEN ARRAY['limpeza']
           ELSE ARRAY[]::text[]
         END
      || CASE WHEN c LIKE '%PREDIAL%' THEN ARRAY['predial'] ELSE ARRAY[]::text[] END
      || CASE WHEN c LIKE '%LIMPEZA%' THEN ARRAY['limpeza'] ELSE ARRAY[]::text[] END
  FROM (SELECT upper(coalesce(contratada, '')) AS c,
               upper(coalesce(titulo, '') || ' ' || coalesce(setor, '')) AS t) x
$$;
REVOKE ALL ON FUNCTION public.areas_da_demanda(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.areas_da_demanda(text, text, text) TO authenticated, service_role;

ALTER POLICY "Logado Vê Demandas" ON public.demandas
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
        OR COALESCE((p.permissoes -> 'demandas' ->> 'ver')::boolean, false))
    )
    OR public.areas_da_demanda(titulo, setor, contratada) && (
      SELECT array_agg(a.area)
      FROM public.profiles p
      CROSS JOIN unnest(ARRAY['predial', 'ar', 'limpeza']) AS a(area)
      WHERE p.id = (SELECT auth.uid()) AND p.ativo
        AND COALESCE((p.permissoes -> a.area ->> 'ver')::boolean, false)
    )
  );
ALTER POLICY "Logado Vê Demandas" ON public.demandas RENAME TO "Demandas: admin ou quem vê a área lê";

ALTER POLICY "Logado Vê Visitantes" ON public.visitantes
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'visitantes' ->> 'ver')::boolean, false))
  ));
ALTER POLICY "Logado Vê Visitantes" ON public.visitantes RENAME TO "Visitantes: admin ou quem vê a área lê";

ALTER POLICY "Logado Vê Frota" ON public.frota
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'veiculos' ->> 'ver')::boolean, false))
  ));
ALTER POLICY "Logado Vê Frota" ON public.frota RENAME TO "Garagem: admin ou quem vê a área lê";

ALTER POLICY "Logado Vê Eventos" ON public.eventos
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'eventos' ->> 'ver')::boolean, false))
  ));
ALTER POLICY "Logado Vê Eventos" ON public.eventos RENAME TO "Eventos: admin ou quem vê a área lê";

ALTER POLICY "Logado Vê Crachas" ON public.crachas
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'crachas' ->> 'ver')::boolean, false))
  ));
ALTER POLICY "Logado Vê Crachas" ON public.crachas RENAME TO "Crachás: admin ou quem vê a área lê";

ALTER POLICY "Logado Vê Ocorrências" ON public.ocorrencias
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'ocorrencias' ->> 'ver')::boolean, false))
  ));
ALTER POLICY "Logado Vê Ocorrências" ON public.ocorrencias RENAME TO "Ocorrências: admin ou quem vê a área lê";

ALTER POLICY "Projetos: usuário ativo vê" ON public.projetos
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'projetos' ->> 'ver')::boolean, false))
  ));
ALTER POLICY "Projetos: usuário ativo vê" ON public.projetos RENAME TO "Projetos: admin ou quem vê a área lê";

ALTER POLICY "Contratos: usuário ativo vê" ON public.contratos
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'contratos' ->> 'ver')::boolean, false)
      OR COALESCE((p.permissoes -> 'ocorrencias' ->> 'ver')::boolean, false)
      OR COALESCE((p.permissoes -> 'projetos' ->> 'ver')::boolean, false))
  ));
ALTER POLICY "Contratos: usuário ativo vê" ON public.contratos RENAME TO "Contratos: admin ou quem usa a lista lê";

ALTER POLICY "Avaliações: usuário ativo vê" ON public.contratos_avaliacoes
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'contratos' ->> 'ver')::boolean, false))
  ));
ALTER POLICY "Avaliações: usuário ativo vê" ON public.contratos_avaliacoes RENAME TO "Avaliações: admin ou quem vê contratos lê";

-- Arquivos (fotos, anexos e PDFs). A primeira pasta do caminho diz de onde é o
-- arquivo. A foto de demanda segue a demanda: abre para quem lê a demanda (e para
-- quem enviou, enquanto ela ainda não foi salva).
DROP POLICY "Anexos: usuário ativo lê" ON storage.objects;
CREATE POLICY "Anexos: admin ou quem vê a área lê" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'anexos'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
        OR (split_part(objects.name, '/', 1) = 'ocorrencias' AND COALESCE((p.permissoes -> 'ocorrencias' ->> 'ver')::boolean, false))
        OR (split_part(objects.name, '/', 1) = 'projetos'    AND COALESCE((p.permissoes -> 'projetos'    ->> 'ver')::boolean, false))
        OR (split_part(objects.name, '/', 1) = 'contratos'   AND COALESCE((p.permissoes -> 'contratos'   ->> 'ver')::boolean, false))
        OR (split_part(objects.name, '/', 1) = 'demandas'    AND (
              objects.owner_id = p.id::text
              OR EXISTS (SELECT 1 FROM public.demandas d WHERE d.foto_path = objects.name))))
    )
  );

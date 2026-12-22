-- ============================================================================
-- Migração 005 — criar demanda exige "Editar" na área da própria demanda
-- ============================================================================
-- Administrador e quem tem Editar em "Demandas (Geral)" criam qualquer demanda. Quem
-- tem Editar só em Predial, Ar ou Limpeza cria as da própria área (função
-- areas_da_demanda, da migração 004).
--
-- Volta: db/rollback/005_criar_demanda_na_propria_area_ROLLBACK.sql
-- ============================================================================

ALTER POLICY "Demandas: admin ou quem edita cria" ON public.demandas
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
        OR COALESCE((p.permissoes -> 'demandas' ->> 'editar')::boolean, false))
    )
    OR public.areas_da_demanda(titulo, setor, contratada) && (
      SELECT array_agg(a.area)
      FROM public.profiles p
      CROSS JOIN unnest(ARRAY['predial', 'ar', 'limpeza']) AS a(area)
      WHERE p.id = (SELECT auth.uid()) AND p.ativo
        AND COALESCE((p.permissoes -> a.area ->> 'editar')::boolean, false)
    )
  );

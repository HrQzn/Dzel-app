-- ============================================================================
-- ROLLBACK da migração 004 — volta as regras de leitura anteriores
-- ============================================================================

ALTER POLICY "Demandas: admin ou quem vê a área lê" ON public.demandas
  TO public
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Demandas: admin ou quem vê a área lê" ON public.demandas RENAME TO "Logado Vê Demandas";

ALTER POLICY "Visitantes: admin ou quem vê a área lê" ON public.visitantes
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Visitantes: admin ou quem vê a área lê" ON public.visitantes RENAME TO "Logado Vê Visitantes";

ALTER POLICY "Garagem: admin ou quem vê a área lê" ON public.frota
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Garagem: admin ou quem vê a área lê" ON public.frota RENAME TO "Logado Vê Frota";

ALTER POLICY "Eventos: admin ou quem vê a área lê" ON public.eventos
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Eventos: admin ou quem vê a área lê" ON public.eventos RENAME TO "Logado Vê Eventos";

ALTER POLICY "Crachás: admin ou quem vê a área lê" ON public.crachas
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Crachás: admin ou quem vê a área lê" ON public.crachas RENAME TO "Logado Vê Crachas";

ALTER POLICY "Ocorrências: admin ou quem vê a área lê" ON public.ocorrencias
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Ocorrências: admin ou quem vê a área lê" ON public.ocorrencias RENAME TO "Logado Vê Ocorrências";

ALTER POLICY "Projetos: admin ou quem vê a área lê" ON public.projetos
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Projetos: admin ou quem vê a área lê" ON public.projetos RENAME TO "Projetos: usuário ativo vê";

ALTER POLICY "Contratos: admin ou quem usa a lista lê" ON public.contratos
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Contratos: admin ou quem usa a lista lê" ON public.contratos RENAME TO "Contratos: usuário ativo vê";

ALTER POLICY "Avaliações: admin ou quem vê contratos lê" ON public.contratos_avaliacoes
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo
  ));
ALTER POLICY "Avaliações: admin ou quem vê contratos lê" ON public.contratos_avaliacoes RENAME TO "Avaliações: usuário ativo vê";

DROP POLICY "Anexos: admin ou quem vê a área lê" ON storage.objects;
CREATE POLICY "Anexos: usuário ativo lê" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'anexos'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.ativo
    )
  );

DROP FUNCTION public.areas_da_demanda(text, text, text);

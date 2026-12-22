-- Volta da 008. ATENÇÃO: apaga a lista do que está no R2 (os arquivos continuam lá, mas
-- o app deixa de abri-los). Antes, deixe ARQUIVOS_URL vazio em assets/js/01-core.js.
do $$
declare f regprocedure;
begin
  drop policy if exists "Arquivos: admin ou quem vê a área lê" on public.arquivos;
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname like 'arquivos\_%' loop
    execute format('drop function %s', f);
  end loop;
end $$;
drop schema interno cascade;
drop table public.arquivos;
drop index if exists public.demandas_foto_path, public.visitantes_foto_r2;

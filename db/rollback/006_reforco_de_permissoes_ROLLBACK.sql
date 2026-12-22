-- ============================================================================
-- Volta da migração 006
-- ============================================================================
-- Devolve as políticas, as funções e os acessos de antes. Reabre as falhas que a 006
-- fechou: use só em emergência.
-- ============================================================================

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
      ('visitantes',  'visitantes',  'Visitantes',  'Permissao Editar Visitantes',  'Permissao Deletar Visitantes'),
      ('frota',       'veiculos',    'Garagem',     'Permissao Editar Frota',       'Permissao Deletar Frota'),
      ('eventos',     'eventos',     'Eventos',     'Permissao Editar Eventos',     'Permissao Deletar Eventos'),
      ('crachas',     'crachas',     'Crachás',     'Permissao Editar Crachas',     'Permissao Deletar Crachas'),
      ('ocorrencias', 'ocorrencias', 'Ocorrências', 'Permissao Editar Ocorrências', 'Permissao Deletar Ocorrências')
    ) AS v(tabela, modulo, nome, editar, excluir)
  LOOP
    EXECUTE format('ALTER POLICY %I ON public.%I TO public USING (
      ((SELECT profiles.is_admin FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true)
      OR ((SELECT ((profiles.permissoes -> %L) ->> ''editar'')::boolean FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true))',
      r.nome || ': admin ou quem edita altera', r.tabela, r.modulo);
    EXECUTE format('ALTER POLICY %I ON public.%I RENAME TO %I', r.nome || ': admin ou quem edita altera', r.tabela, r.editar);
    EXECUTE format('ALTER POLICY %I ON public.%I TO public USING (
      ((SELECT profiles.is_admin FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true)
      OR ((SELECT ((profiles.permissoes -> %L) ->> ''excluir'')::boolean FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true))',
      r.nome || ': admin ou quem exclui apaga', r.tabela, r.modulo);
    EXECUTE format('ALTER POLICY %I ON public.%I RENAME TO %I', r.nome || ': admin ou quem exclui apaga', r.tabela, r.excluir);
  END LOOP;
END $$;

ALTER POLICY "Demandas: admin ou quem edita a área altera" ON public.demandas
  TO public
  USING (
    ((SELECT profiles.is_admin FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true)
    OR ((SELECT ((profiles.permissoes -> 'demandas') ->> 'editar')::boolean FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true)
    OR ((SELECT ((profiles.permissoes -> 'predial') ->> 'editar')::boolean FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true)
    OR ((SELECT ((profiles.permissoes -> 'limpeza') ->> 'editar')::boolean FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true)
    OR ((SELECT ((profiles.permissoes -> 'ar') ->> 'editar')::boolean FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true)
  );
ALTER POLICY "Demandas: admin ou quem edita a área altera" ON public.demandas RENAME TO "Permissao Editar Demandas";

ALTER POLICY "Demandas: admin ou quem exclui na área apaga" ON public.demandas
  TO public
  USING (
    ((SELECT profiles.is_admin FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true)
    OR ((SELECT ((profiles.permissoes -> 'demandas') ->> 'excluir')::boolean FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true)
    OR ((SELECT ((profiles.permissoes -> 'predial') ->> 'excluir')::boolean FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true)
    OR ((SELECT ((profiles.permissoes -> 'limpeza') ->> 'excluir')::boolean FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true)
    OR ((SELECT ((profiles.permissoes -> 'ar') ->> 'excluir')::boolean FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true)
  );
ALTER POLICY "Demandas: admin ou quem exclui na área apaga" ON public.demandas RENAME TO "Permissao Deletar Demandas";

DROP TRIGGER IF EXISTS logs_carimbo ON public.logs_auditoria;
DROP FUNCTION IF EXISTS public.carimbar_log();
ALTER POLICY "Apenas Admin Vê Logs" ON public.logs_auditoria
  TO public
  USING ((SELECT profiles.is_admin FROM public.profiles WHERE profiles.id = (SELECT auth.uid())) = true);

CREATE OR REPLACE FUNCTION public.admin_create_user(email_input text, pass_input text, nome_input text, is_admin_input boolean, permissoes_input jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'auth', 'public', 'extensions'
AS $function$
declare
  new_id uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin = true) then
    raise exception 'Acesso negado: Apenas administradores podem criar usuários.';
  end if;

  new_id := gen_random_uuid();

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  values (
    '00000000-0000-0000-0000-000000000000', new_id, 'authenticated', 'authenticated',
    email_input, crypt(pass_input, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}',
    json_build_object('nome', nome_input, 'is_admin', is_admin_input, 'permissoes', permissoes_input)::jsonb,
    now(), now(), '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  )
  values (
    gen_random_uuid(), new_id,
    format('{"sub":"%s","email":"%s"}', new_id::text, email_input)::jsonb,
    'email', email_input, now(), now(), now()
  );

  -- Perfil definido aqui, nao pelo metadata do cliente
  insert into public.profiles (id, email, nome, is_admin, permissoes, ativo)
  values (new_id, email_input, nome_input, coalesce(is_admin_input, false),
          coalesce(permissoes_input, '{}'::jsonb), true)
  on conflict (id) do update set
    nome       = excluded.nome,
    email      = excluded.email,
    is_admin   = excluded.is_admin,
    permissoes = excluded.permissoes,
    ativo      = true;

  return new_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_delete_user(user_id_input uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'auth', 'public'
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true) THEN
    RAISE EXCEPTION 'Acesso negado: Apenas administradores podem excluir usuários.';
  END IF;
  IF user_id_input = auth.uid() THEN
    RAISE EXCEPTION 'Você não pode excluir o próprio usuário.';
  END IF;
  DELETE FROM auth.users WHERE id = user_id_input;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_get_users()
 RETURNS TABLE(usr_id uuid, usr_email character varying, usr_meta jsonb, usr_last_login timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'auth', 'public'
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true) THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;
  RETURN QUERY
  SELECT u.id, u.email::varchar, u.raw_user_meta_data, u.last_sign_in_at
  FROM auth.users u
  ORDER BY u.created_at DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_update_user_meta(user_id_input uuid, nome_input text, role_input text, is_admin_input boolean, permissoes_input jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'auth', 'public'
AS $function$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin = true) then
    raise exception 'Acesso negado: Apenas administradores podem editar usuários.';
  end if;

  update auth.users
     set raw_user_meta_data = json_build_object(
           'nome', nome_input, 'role', role_input,
           'is_admin', is_admin_input, 'permissoes', permissoes_input)::jsonb,
         updated_at = now()
   where id = user_id_input;

  update public.profiles
     set nome = nome_input,
         is_admin = coalesce(is_admin_input, false),
         permissoes = coalesce(permissoes_input, '{}'::jsonb),
         ativo = true
   where id = user_id_input;
end;
$function$;

CREATE OR REPLACE FUNCTION public.sincronizar_permissoes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  eh_admin boolean;
begin
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_admin = true
  ) into eh_admin;

  if TG_OP = 'INSERT' then
    insert into public.profiles (id, email, nome, is_admin, permissoes)
    values (
      new.id,
      new.email,
      new.raw_user_meta_data->>'nome',
      case when eh_admin then coalesce((new.raw_user_meta_data->>'is_admin')::boolean, false) else false end,
      case when eh_admin then coalesce((new.raw_user_meta_data->>'permissoes')::jsonb, '{}'::jsonb) else '{}'::jsonb end
    )
    on conflict (id) do update set
      nome = excluded.nome,
      is_admin = excluded.is_admin,
      permissoes = excluded.permissoes;
  else
    update public.profiles
       set nome  = coalesce(new.raw_user_meta_data->>'nome', nome),
           email = new.email
     where id = new.id;
    if not found then
      insert into public.profiles (id, email, nome, is_admin, permissoes)
      values (new.id, new.email, new.raw_user_meta_data->>'nome', false, '{}'::jsonb);
    end if;
  end if;
  return new;
end;
$function$;

DROP POLICY IF EXISTS "Anexos: admin ou quem edita a área envia" ON storage.objects;
CREATE POLICY "Anexos: usuário ativo envia" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'anexos' AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.ativo));

DROP POLICY IF EXISTS "Anexos: admin ou quem edita a área apaga" ON storage.objects;
CREATE POLICY "Anexos: admin ou quem edita apaga" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'anexos' AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.ativo AND (p.is_admin
      OR COALESCE((p.permissoes -> 'demandas' ->> 'editar')::boolean, false)
      OR COALESCE((p.permissoes -> 'predial' ->> 'editar')::boolean, false)
      OR COALESCE((p.permissoes -> 'ar' ->> 'editar')::boolean, false)
      OR COALESCE((p.permissoes -> 'limpeza' ->> 'editar')::boolean, false)
      OR COALESCE((p.permissoes -> 'ocorrencias' ->> 'editar')::boolean, false)
      OR COALESCE((p.permissoes -> 'projetos' ->> 'editar')::boolean, false)
      OR COALESCE((p.permissoes -> 'contratos' ->> 'editar')::boolean, false))
  ));

GRANT ALL ON ALL TABLES IN SCHEMA public TO anon;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon;
GRANT TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT UPDATE, DELETE ON public.logs_auditoria TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;

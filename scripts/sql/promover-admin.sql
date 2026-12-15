-- Script para promover a conta a administrador da plataforma NSIKU
-- Execute este script na sua base de dados de desenvolvimento

-- 1. Obter o ID da conta (vai mostrar na saída)
DO $$
DECLARE
  v_user_id text;
BEGIN
  -- Encontrar o utilizador pelo e-mail
  SELECT id INTO v_user_id
  FROM public."user"
  WHERE lower(email) = 'wiseramand@gmail.com';

  IF v_user_id IS NULL THEN
    RAISE NOTICE '❌ Conta não encontrada para wiseramand@gmail.com';
    RAISE NOTICE 'Verifique se já criou a conta em /sign-up';
  ELSE
    RAISE NOTICE '✓ Conta encontrada: %', v_user_id;
    
    -- 2. Promover a administrador da plataforma
    INSERT INTO public.nsiku_platform_admins (user_id, status, granted_by)
    VALUES (v_user_id, 'active', 'setup-script')
    ON CONFLICT (user_id) 
    DO UPDATE SET 
      status = 'active',
      granted_by = 'setup-script';
    
    RAISE NOTICE '✓ Conta promovida a administrador da plataforma!';
    RAISE NOTICE '';
    RAISE NOTICE 'Aceda a: http://localhost:3000/platform-admin';
  END IF;
END $$;

-- 3. Verificar o resultado
SELECT 
  pa.user_id,
  u.email,
  u.name,
  pa.status,
  pa.granted_by,
  pa.created_at
FROM public.nsiku_platform_admins pa
JOIN public."user" u ON u.id = pa.user_id
WHERE lower(u.email) = 'wiseramand@gmail.com';

-- 0012: Dados de seed para desenvolvimento local
-- Aplique APENAS numa base/branch de desenvolvimento isolada.
-- Cria planos, um contrato de serviço de teste e um admin da plataforma.
-- NÃO aplique em produção.

-- ─── Planos ────────────────────────────────────────────────────────────────

INSERT INTO public.nsiku_plans (
  id, name, description,
  monthly_price_kz, annual_price_kz,
  user_limit, storage_limit_mb, ai_monthly_limit,
  included_modules, is_active
)
VALUES
  (
    'essencial',
    'Essencial',
    'Para advogados em prática individual e pequenos escritórios que precisam de organização rigorosa.',
    45000, 486000,
    3, 5120, 50,
    '["cases","clients","documents","calendar","tasks"]'::jsonb,
    true
  ),
  (
    'profissional',
    'Profissional',
    'Para escritórios em crescimento que precisam de colaboração avançada e funcionalidades jurídicas completas.',
    95000, 1026000,
    15, 20480, 200,
    '["cases","clients","documents","finance","calendar","tasks","portal","intelligence"]'::jsonb,
    true
  ),
  (
    'corporativo',
    'Corporativo',
    'Para grandes escritórios com equipas multidisciplinares e necessidades avançadas de gestão.',
    195000, 2106000,
    NULL, 102400, 1000,
    '["cases","clients","documents","finance","calendar","tasks","portal","intelligence"]'::jsonb,
    true
  ),
  (
    'enterprise',
    'Enterprise',
    'Plano dedicado com condições negociadas, SLA garantido e suporte prioritário.',
    NULL, NULL,
    NULL, NULL, NULL,
    '["cases","clients","documents","finance","calendar","tasks","portal","intelligence"]'::jsonb,
    true
  )
ON CONFLICT (id) DO UPDATE SET
  name              = EXCLUDED.name,
  description       = EXCLUDED.description,
  monthly_price_kz  = EXCLUDED.monthly_price_kz,
  annual_price_kz   = EXCLUDED.annual_price_kz,
  user_limit        = EXCLUDED.user_limit,
  storage_limit_mb  = EXCLUDED.storage_limit_mb,
  ai_monthly_limit  = EXCLUDED.ai_monthly_limit,
  included_modules  = EXCLUDED.included_modules,
  is_active         = EXCLUDED.is_active,
  updated_at        = now();

-- ─── Contrato de serviço de desenvolvimento ────────────────────────────────
-- Substitua o e-mail abaixo pelo e-mail com que se vai registar.
-- O sistema verifica este e-mail ao criar o escritório.

INSERT INTO public.nsiku_service_contracts (
  email, plan_id, status, activated_by
)
SELECT
  'designcodem@gmail.com',   -- ← substitua pelo seu e-mail de desenvolvimento
  'profissional',
  'active',
  'seed-script'
WHERE NOT EXISTS (
  SELECT 1 FROM public.nsiku_service_contracts
  WHERE lower(email) = 'designcodem@gmail.com' AND status = 'active' AND firm_id IS NULL
);

-- ─── Admin da plataforma ────────────────────────────────────────────────────
-- Depois de registar a conta, copie o `id` da tabela `user` e substitua abaixo.
-- Execute apenas: UPDATE public.nsiku_platform_admins SET status = 'active' WHERE user_id = '<id>';
-- Ou use o INSERT abaixo com o id correto (descomentando após obter o id).

-- INSERT INTO public.nsiku_platform_admins (user_id, status, granted_by)
-- VALUES ('<user-id-da-conta-registada>', 'active', 'seed-script')
-- ON CONFLICT (user_id) DO UPDATE SET status = 'active';

# Scripts

Utilitários de desenvolvimento e operação. Nenhum destes scripts corre em produção.

## Base de dados / migrações
| Script | Função |
|---|---|
| `apply-migrations.mjs` / `apply-sql-migrations.mjs` | Aplica migrações SQL (usa `MIGRATION_DATABASE_URL`, role administrativa) |
| `migrate.js` / `check-migrations.mjs` | Wrapper drizzle-kit / verificação do journal |
| `seed-dev.ts` (`pnpm seed <email>`) | Seed de planos + contrato de serviço para desenvolvimento |
| `seed-plans.mjs` / `update-plan-prices.mjs` / `check-plans*.mjs` | Gestão dos planos NSIKU |
| `create-service-contracts-table.mjs` / `check-all-tables.mjs` | Inventário/criação de tabelas |
| `diagnose-neon.mjs` | Diagnóstico de ligação ao Neon |

## Administração
| Script | Função |
|---|---|
| `criar-admin.mjs` / `promover-admin.mjs` | Cria/promove administradores de plataforma |
| `reset-admin-for-signup.mjs` | Prepara conta admin para fluxo de sign-up |
| `set-admin-password.mjs` / `set-admin-password-direct.mjs` | Define password de admin — requer `ADMIN_EMAIL` e `ADMIN_PASSWORD` no env |
| `sql/promover-admin.sql` | SQL manual de promoção de admin |

## RLS / segurança multitenant (`rls/`)
| Script | Função |
|---|---|
| `rls-phase1-setup.mjs` | Cria `app_role` (requer `APP_ROLE_PASSWORD`) e infraestrutura RLS |
| `rls-approle-runtime-apply.mjs` | Grants/policies para a role de runtime |
| `rls-phase2-test.ts` … `rls-phase5-6-final.ts` | Fases históricas do rollout RLS |
| `rls-isolation-test.ts` / `rls-appRole-test.ts` / `rls-phase3-isolation-test.mjs` | Probes de isolamento (versões ad-hoc) |
| `rls-policies-*.sql` | Políticas e auditoria |
| `runtime-app-role-suite.ts` | Suite de verificação da role de runtime |

> **Nota:** a verificação automatizada e contínua de isolamento vive em
> `__tests__/rls/isolation.test.ts` (vitest, corre no CI). Os scripts `rls/`
> são o histórico do rollout e ferramentas de aplicação manual.

## Convenções
- Runtime usa sempre `DATABASE_URL` com `app_role` (sem BYPASSRLS).
- Migrações/DDL usam `MIGRATION_DATABASE_URL` com `neondb_owner`.
- Scripts com prefixo `_` (diagnósticos temporários) foram removidos do repositório.

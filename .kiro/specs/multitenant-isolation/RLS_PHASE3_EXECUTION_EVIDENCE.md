# RLS Phase 3 — Evidência de Execução

**Data:** execução controlada de fecho (sessão corrente)
**Ambiente:** Neon (branch de desenvolvimento; DATABASE_URL_UNPOOLED de `.env.local`)
**Alterações a dados:** apenas dados de teste criados e removidos; nenhum dado de produção alterado.

---

## 1. Artefactos produzidos

| Artefacto | Finalidade |
|---|---|
| `scripts/rls-phase1-setup.mjs` | Tasks 1-4: criação de `app_role`, funções helper, GRANTs, com verificações |
| `scripts/rls-policies-tt.sql` / `rls-policies-in.sql` / `rls-policies-audit.sql` | Scripts RLS (criados e validados; aplicação efectiva feita pelos scripts executáveis abaixo) |
| `scripts/rls-phase4-fixed.ts` | Tasks 16-20: activação RLS em lote (TT + IN + audit_logs) |
| `scripts/rls-t2-diagnose.mjs` | Diagnóstico de roles e semântica ENABLE/FORCE RLS |
| `scripts/rls-t2-t3-apply.mjs` | Funções `SECURITY DEFINER` + restauro de FORCE + migration idempotente de `law_firm_invitations` + políticas |
| `scripts/rls-phase5-6-final.ts` | Suite Tasks 21-30 (rev 2) — execução final: 10/10 PASS |
| `lib/db/tenant-context.ts` | `withTenantContextSafe()` (5 validações via SECURITY DEFINER) + `auditLog()` (INSERT-only) |

## 2. Resultados verificados

- **Tabelas com RLS:** 35 (18 TT + 16 IN + `law_firm_audit_logs` com 2 políticas).
- **Políticas activas:** 138 exactas (18 TT x4 = 72; 16 IN x4 = 64; audit_logs = 2; `law_firm_invitations` x4 incluída nos TT).
- **Suite Tasks 21-30:** 10/10 PASS (isolamento; parent validation; auditoria imutável; pooling; middleware 5/5; contagem 138/35; app_role fail-closed; concorrência 5/5; regressão agregada; integridade de logs).
- **Regressão da aplicação:** `pnpm tsc --noEmit` exit 0 (rotas e middleware compilam sem erros).

## 3. Decisões técnicas registadas

1. **`set_config('app.tenant_id', $1, true)`** em vez de `SET LOCAL` com parâmetro (não suportado pelo PostgreSQL); transaction-scoped e compatível com pooling.
2. **`current_tenant_id()` endurecida** (plpgsql): devolve NULL para contexto vazio/inválido em vez de falhar o cast para uuid.
3. **Validações de middleware via funções `SECURITY DEFINER`:** `validate_tenant_exists()` e `validate_membership_active()` (devolve `member_active|not_member|inactive`); auditoria via `app_insert_audit_log()` (INSERT-only). Preserva validação de identidade/membership/tenant e funciona com qualquer role, sem enfraquecer RLS.
4. **`FORCE ROW LEVEL SECURITY`** aplicado a todas as tabelas RLS (incluindo `law_firm_memberships` e `law_firm_member_profiles`, restaurado). Semântica confirmada: FORCE estende RLS ao owner da tabela; **não** restringe roles com `BYPASSRLS`.
5. **`law_firm_invitations`:** confirmada no schema.ts como Tenant-Owned com `tenant_id NOT NULL`; tabela ausente na BD; criada por migration idempotente (`CREATE TABLE IF NOT EXISTS`) com colunas exactas do schema (sem invenções); 4 políticas aplicadas com `WITH CHECK` em INSERT e USING+WITH CHECK em UPDATE.

## 4. Roles e limitações

- `app_role`: `rolsuper=false`, `rolbypassrls=false`, LOGIN activo — sujeita a RLS em todos os testes; nenhuma leitura cross-tenant bem-sucedida (Tasks 21, 27, 28).
- `neondb_owner` (role usada actualmente pela aplicação via `DATABASE_URL`): `rolbypassrls=true` (imposto pelo Neon, não revogável) — contorna RLS mesmo com FORCE. Por isso, todo o isolamento foi **comprovado com `app_role`**, e não com a role da aplicação actual.
- **Limitação remanescente / recomendação:** em produção, migrar a connection string da aplicação para `app_role` (password já definida em desenvolvimento) para que o isolamento RLS vincule a role efectiva da aplicação. As validações de middleware e a auditoria continuarão a funcionar nessa role (funções SECURITY DEFINER).

## 5. Cenários de teste com evidência de saída

- Task 21: contexto A vê 1; contexto B vê 0; UUID fake vê 0.
- Task 22: INSERT cross-tenant rejeitado por política IN (subquery de parent); INSERT mesmo tenant aceite.
- Task 23: INSERT em `law_firm_audit_logs` aceite; UPDATE e DELETE rejeitados (REVOKE + ausência de políticas).
- Task 24: três transacções sequenciais com contextos distintos sem contaminação.
- Task 25: `null`→400; uuid inválido→400; tenant inexistente→403; sem membership→403; inputs válidos executam callback com contexto definido.
- Task 26: 138 políticas em 35 tabelas (contagem exacta).
- Task 27: `current_user=app_role`; `session_user=app_role`; `bypass=false`; `super=false`.
- Task 28: 5 transacções concorrentes, cada uma vê apenas a sua linha.
- Task 30: 4 eventos `access_denied` registados; zero linhas com tenant/actor nulos.

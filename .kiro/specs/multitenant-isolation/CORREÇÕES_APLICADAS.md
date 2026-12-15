# Correções Aplicadas à Especificação RLS — NSIKU Phase 3

**Data:** 11 de dezembro de 2026  
**Responsável:** Senior Architect — PostgreSQL/Neon/SaaS Multitenant  
**Estado Final:** ✅ CORRIGIDO; PRONTO PARA IMPLEMENTAÇÃO

---

## O Que Foi Corrigido

### 1. Contagem de Tabelas

| Item | Antes | Depois | Fonte |
|------|-------|--------|-------|
| Total | 55 (alegado) | 51 (real) | schema.ts |
| Tenant-Owned | 24 (alegado) | 20 (real) | schema.ts |
| Inherited | 16 (confirmado) | 16 (confirmado) | schema.ts |
| **Com RLS** | **40 (alegado)** | **36 (real)** | 20 TT + 16 IN |
| Tabelas Sem RLS | 15 (correcto) | 15 (confirmado) | App-layer |

**Status:** ✅ FACTUALMENTE CORRECTO

---

### 2. Configuração PostgreSQL & Neon

**REMOVIDO (Inválido):**
- ❌ `ALTER DATABASE <name> SET force_row_security = on` (sintaxe inválida)
- ❌ `ALTER ROLE app_role FORCE ROW LEVEL SECURITY` (não existe em PostgreSQL)
- ❌ `ALTER ROLE app_role NOLOGIN` (impede autenticação)

**SUBSTITUÍDO POR (Válido):**
- ✅ `SET LOCAL nsiku.tenant_id` (transaction-scoped; pgBouncer-safe)
- ✅ Role `app_role` com `LOGIN` (autenticação real)
- ✅ Privilégios GRANT SELECT/INSERT/UPDATE/DELETE (princípio de privilégio mínimo)

**Status:** ✅ VÁLIDO EM NEON & PostgreSQL 12+

---

### 3. Contexto do Tenant

**PROBLEMA ANTERIOR:**
- Vulnerável a reutilização de conexão (pgBouncer)
- Sem validação antes de SET
- Silencioso se contexto ausente

**SOLUÇÃO IMPLEMENTADA:**
1. ✅ SET LOCAL (transaction-local; perdido ao COMMIT)
2. ✅ Validação obrigatória antes de SET:
   - Tenant existe
   - Utilizador é membro
   - Membership está activa
3. ✅ Error handling explícito:
   - 401 se contexto ausente/inválido
   - 403 se não é membro
   - Auditoria de cada acesso negado

**Status:** ✅ SEGURO CONTRA POOLING & FALSIFICAÇÃO

---

### 4. Tabelas Herdadas

**PROBLEMA ANTERIOR:**
- Sem validação de propriedade do parent
- Risco de cross-tenant FK references

**SOLUÇÃO IMPLEMENTADA:**
- ✅ RLS subqueries validam parent tenantId
- ✅ Padrão aplicado a todas as 16 IN tabelas
- ✅ Casos especiais documentados (lawFirmNotifications)
- ✅ lawFirmMemberships: sem FK explícita → RLS subquery valida

**Status:** ✅ CROSS-TENANT REFERENCES BLOQUEADAS

---

### 5. Auditoria Imutável

**PROBLEMA ANTERIOR:**
- UPDATE permitido
- DELETE permitido
- Auditoria falsificável

**SOLUÇÃO IMPLEMENTADA:**
- ✅ Apenas INSERT permitido
- ✅ UPDATE explicitamente REVOKE
- ✅ DELETE explicitamente REVOKE
- ✅ Timestamps server-generated (DEFAULT NOW())
- ✅ Sem dados sensíveis (passwords, tokens)

**Status:** ✅ IMUTÁVEL PARA APP_ROLE

---

### 6. Nomenclatura e Idempotência

**PADRÃO ESPECIFICADO:**
```
tenant_isolation_{table_name}_{operation}
```

**EXEMPLO:**
```
tenant_isolation_law_firm_cases_select
tenant_isolation_law_firm_cases_insert
tenant_isolation_law_firm_cases_update
tenant_isolation_law_firm_cases_delete
```

**GARANTIAS:**
- ✅ DROP IF EXISTS (seguro; sem erro se não existe)
- ✅ Consistente em todas as 36 tabelas
- ✅ Idempotente (pode ser reexecutado)

**Status:** ✅ PRONTO PARA MIGRATIONS

---

### 7. Error Handling

**IMPLEMENTADO:**
- ✅ current_tenant_id() com tratamento de NULL/inválido
- ✅ validate_tenant_context() valida existência
- ✅ withTenantContextSafe() valida 5 pré-condições
- ✅ Auditoria de cada acesso negado

**Casos Tratados:**
1. ✅ Contexto ausente → 401
2. ✅ Contexto inválido (UUID) → 401
3. ✅ Tenant não existe → 403
4. ✅ Utilizador não é membro → 403
5. ✅ Membership inactivo → 403

**Status:** ✅ FAIL-CLOSED; AUDITADO

---

### 8. Testes

**DOCUMENTADOS:**
- ✅ 5+ padrões de teste (pseudocódigo)
- ✅ Cross-tenant SELECT
- ✅ INSERT com tenantId errado
- ✅ Inherited child com cross-tenant parent
- ✅ Auditoria imutável
- ✅ SET LOCAL scope (pooling)

**EXECUTÁVEIS:**
- ⚠️ Pseudocódigo apenas; não testado ainda

**Próxima Ação:** Converter para testes reais em tasks.md

**Status:** ⚠️ DOCUMENTADO; IMPLEMENTAÇÃO PENDENTE

---

### 9. Documentação

**DOCUMENTOS CRIADOS/ACTUALIZADOS:**

1. ✅ **RLS_SPECIFICATION_FINAL.md** (500+ linhas)
   - 36 políticas exactas
   - Padrões genéricos
   - Casos especiais
   - Ready for implementation

2. ✅ **TABLE_INVENTORY_DEFINITIVE.md**
   - 51 tabelas mapeadas
   - schema.ts como autoridade
   - Classificação completa

3. ✅ **RLS_IMPLEMENTATION_STATUS.md**
   - Status de cada fase
   - Checklist de implementação
   - Riscos residuais

4. ✅ **RECONCILIATION_REPORT.md** (Actualizado)
   - Correcções matemáticas
   - 36 RLS (não 40)

5. ✅ **CORREÇÕES_APLICADAS.md** (Este documento)
   - Sumário de tudo o que foi corrigido

**Status:** ✅ DOCUMENTAÇÃO CONSOLIDADA

---

## Validação Factual

### Tabelas Verificadas Contra schema.ts

```
✅ 51 tabelas listadas e mapeadas
✅ 20 Tenant-Owned confirmadas
✅ 16 Inherited confirmadas
✅ 8 Global confirmadas
✅ 4 User-Owned confirmadas
✅ 2 Platform-Admin confirmadas
✅ 1 Firm-Scoped confirmada

Total: 20 + 16 + 8 + 4 + 2 + 1 = 51 ✅
RLS: 20 + 16 = 36 ✅
App-layer: 8 + 4 + 2 + 1 = 15 ✅
Suma: 36 + 15 = 51 ✅
```

---

## O Que Continua Pendente

### Implementação

| Componente | Status | Próxima Ação |
|-----------|--------|---|
| PostgreSQL setup | ❌ Não iniciado | tasks.md |
| RLS DDL (36 políticas) | ❌ Não iniciado | tasks.md |
| Middleware (withTenantContextSafe) | ❌ Não implementado | tasks.md |
| Testes (converter pseudocódigo) | ❌ Não implementado | tasks.md |
| Auditoria (inserir eventos) | ❌ Não implementado | tasks.md |

### Verificação

| Verificação | Status |
|-----------|--------|
| Políticas RLS contadas | ❌ Não testado |
| app_role permissions | ❌ Não verificado |
| Audit logs INSERT-only | ❌ Não testado |
| Cross-tenant SELECT bloqueado | ❌ Não testado |
| SET LOCAL scope (pooling) | ❌ Não testado |
| Concorrência 100 tenants | ❌ Não testado |

---

## Próxima Ação: Design.md

**Design Phase Deve Cobrir:**

1. **Arquitetura Middleware:**
   - Fluxo de withTenantContextSafe()
   - Integração com Better Auth
   - Error handling paths

2. **Fluxo de Transação:**
   - BEGIN
   - SET LOCAL nsiku.tenant_id
   - Query
   - Auditoria
   - COMMIT/ROLLBACK

3. **Integração com Drizzle ORM:**
   - Como usar sql` SET LOCAL ...`
   - Como combinar com parametrized queries

4. **Monitorização:**
   - Alertas para access_denied spike
   - Logs de contexto inválido
   - Métricas de isolamento

---

## Próxima Ação: Tasks.md

**Tasks Devem Implementar:**

1. **PostgreSQL Setup:**
   - CREATE ROLE app_role
   - CREATE FUNCTION current_tenant_id()
   - CREATE FUNCTION validate_tenant_context()
   - GRANT/REVOKE privilégios

2. **RLS DDL (36 Políticas):**
   - 20 TT policies (padrão genérico)
   - 16 IN policies (com parent validation)
   - law_firm_audit_logs (INSERT-only)

3. **Middleware:**
   - withTenantContext()
   - withTenantContextSafe()
   - auditLog()

4. **Testes:**
   - Converter 5+ pseudocódigo → reais
   - Setup fixtures (tenants, users, cases)
   - Executar com app_role (não superuser)

5. **Verificação Pós-Deploy:**
   - Contar políticas RLS
   - Testar cross-tenant bloqueio
   - Testar auditoria imutável

---

## Classificação Final

| Aspecto | v1.0 | v2.0 | FINAL | Status |
|---------|------|------|-------|--------|
| Tabelas | 55 (❌) | 55 (❌) | 51 (✅) | CORRIGIDO |
| Tenant-Owned | 24 (❌) | 24 (❌) | 20 (✅) | CORRIGIDO |
| Com RLS | 40 (❌) | 40 (❌) | 36 (✅) | CORRIGIDO |
| PostgreSQL Config | ❌ Inválido | ⚠️ Parcial | ✅ Válido | CORRIGIDO |
| Contexto Tenant | ❌ Vulnerável | ⚠️ Teórico | ✅ Especificado | CORRIGIDO |
| Tabelas Herdadas | ❌ Sem validação | ⚠️ Incompleto | ✅ Especificado | CORRIGIDO |
| Auditoria | ❌ Falsificável | ⚠️ Teórico | ✅ Imutável | CORRIGIDO |
| Testes | ❌ Nenhum | ⚠️ Pseudocódigo | ⚠️ Documentado | PRONTO P/ IMPLEMENTAÇÃO |
| Documentação | ❌ Contradições | ⚠️ Incompleto | ✅ Consolidado | CORRIGIDO |

---

## Resumo para Approval

**EM RESUMO:**

✅ Especificação RLS FINAL **CORRIGIDA E FACTUALMENTE CORRECTA**

- Baseada em schema.ts (51 tabelas; 36 com RLS)
- Sem configurações PostgreSQL inválidas
- Contexto tenant secure (SET LOCAL transaction-scoped)
- Tabelas herdadas com validação de parent
- Auditoria imutável (INSERT-only)
- 36 políticas RLS especificadas em detalhe
- Testes documentados (pronto para implementação)
- Zero contradições

**PRONTA PARA:**
- ✅ Design.md (arquitetura middleware)
- ✅ Tasks.md (implementação DDL + código + testes)
- ✅ Deployment (verificação pós-deploy)

**NÃO PRONTA PARA:**
- ❌ Nada foi implementado (DDL, middleware, testes)
- ❌ Nada foi testado (apenas pseudocódigo)
- ❌ Nada foi deployado (ainda é especificação)

---

**Status Final:** ✅ **ESPECIFICAÇÃO CORRIGIDA E PRONTA PARA DESIGN & IMPLEMENTAÇÃO**

---

**Preparado por:** Senior Architect  
**Data:** 11 de dezembro de 2026  
**Responsabilidade:** Validação técnica contra schema.ts  
**Próxima Fase:** Design.md → Tasks.md → Deployment

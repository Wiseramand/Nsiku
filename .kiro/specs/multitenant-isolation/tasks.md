# Implementation Plan: RLS Multitenant â€” Ordem Segura

**Data:** 11 de dezembro de 2026  
**VersÃ£o:** 2.0 â€” Ordem Segura de ImplementaÃ§Ã£o  
**Tabelas Alvo:** 36 (20 TT + 16 IN; 144+ polÃ­ticas RLS)  
**ResponsÃ¡vel:** Development Team  

---

## Overview

ImplementaÃ§Ã£o de Row Level Security (RLS) multitenant com ordem segura que preserva funcionamento da aplicaÃ§Ã£o durante a transiÃ§Ã£o. A ativaÃ§Ã£o de RLS Ã© feita tabela-por-tabela apÃ³s validaÃ§Ã£o.

**Ordem ObrigatÃ³ria:** PreparaÃ§Ã£o â†’ Middleware â†’ ValidaÃ§Ã£o â†’ RLS AtivaÃ§Ã£o â†’ Testes â†’ VerificaÃ§Ã£o

---

## Tasks

### FASE 1: PreparaÃ§Ã£o de Roles, PrivilÃ©gios e FunÃ§Ãµes (Sem RLS Ativada)

- [x] 1. Criar app_role com privilÃ©gios limitados (CREATE ROLE app_role; GRANT SELECT/INSERT/UPDATE/DELETE sem BYPASSRLS) â€“ Requisitos: 3.1; DuraÃ§Ã£o: 2 min

- [x] 2. Criar funÃ§Ã£o current_tenant_id() (READ: app.tenant_id setting) â€“ Requisitos: 2.3, 3.2; DependÃªncias: 1; DuraÃ§Ã£o: 2 min

- [x] 3. Criar funÃ§Ã£o validate_tenant_exists() (EXISTS query on law_firms) â€“ Requisitos: 2.3; DependÃªncias: 1; DuraÃ§Ã£o: 2 min

- [x] 4. GRANT SELECT em law_firms, law_firm_memberships, law_firm_roles para validaÃ§Ã£o prÃ©-RLS â€“ Requisitos: 2.4; DependÃªncias: 1; DuraÃ§Ã£o: 1 min

### FASE 2: Middleware de ValidaÃ§Ã£o de Tenant (Sem RLS Ativada)

**Objetivo:** Implementar validaÃ§Ã£o de membership ANTES de ativar RLS; a aplicaÃ§Ã£o jÃ¡ serÃ¡ tenant-safe.

- [-] 5. Implementar withTenantContextSafe() middleware com 5 validaÃ§Ãµes sequenciais (tenantId obrigatÃ³rio, UUID vÃ¡lido, tenant existe, user Ã© membro, membership ativo) â€“ Requisitos: 1.1-1.6, 3.1; DependÃªncias: 1-4; DuraÃ§Ã£o: 25 min

- [x] 6. Implementar auditLog() helper para registar access_denied e operaÃ§Ãµes â€“ Requisitos: 12.1-12.3; DependÃªncias: 1-4; DuraÃ§Ã£o: 10 min

- [-] 7. Integrar withTenantContextSafe() em 3+ rotas existentes (GET /api/workspace/cases, POST /api/workspace/cases, GET /api/workspace/notifications) com testes locais â€“ Requisitos: 4.1-4.6, 5.1-5.6; DependÃªncias: 5, 6; DuraÃ§Ã£o: 30 min

- [~] 8. Validar middleware com testes: active member sucede; non-member/inactive/invalid falham com 400/403 â€“ Requisitos: 1.3-1.5; DependÃªncias: 5-7; DuraÃ§Ã£o: 15 min

### FASE 3: PreparaÃ§Ã£o de RLS DDL (Sem Ativar Ainda)

**Objetivo:** Preparar SQL scripts de criaÃ§Ã£o de RLS policies; nÃ£o executar ainda.

- [-] 9. Criar SQL script para 20 TT: 4 polÃ­ticas Ã— 20 = 80 (SELECT, INSERT, UPDATE, DELETE; pattern: tenantId = current_tenant_id()) â€“ Requisitos: 3.3, 5.1, 5.2; DependÃªncias: 2, 3; DuraÃ§Ã£o: 15 min

- [~] 10. Criar SQL script para 16 IN: 4 polÃ­ticas Ã— 16 = 64 com parent validation subquery (SELECT, INSERT, UPDATE, DELETE) â€“ Requisitos: 3.3, 3.5, 6.1, 6.2, 6.3; DependÃªncias: 2, 3; DuraÃ§Ã£o: 20 min

- [-] 11. Criar SQL script para law_firm_audit_logs: 2 polÃ­ticas (SELECT, INSERT); REVOKE UPDATE, DELETE â€“ Requisitos: 7.2, 12.4; DependÃªncias: 2, 3; DuraÃ§Ã£o: 5 min

- [~] 12. Validar SQL scripts (syntax, table names, policy names) sem executar â€“ Requisitos: 13.1; DependÃªncias: 9-11; DuraÃ§Ã£o: 10 min

### FASE 4: AtivaÃ§Ã£o Controlada de RLS (Tabela-por-Tabela)

**Objetivo:** Ativar RLS progressivamente; testar cada tabela antes de prosseguir.

- [~] 13. ENABLE ROW LEVEL SECURITY + executar script RLS para 1Âª tabela TT; verificar contagem de policies = 4 â€“ Requisitos: 3.2, 3.3; DependÃªncias: 9, 12; DuraÃ§Ã£o: 5 min

- [~] 14. Teste funcional: SELECT/INSERT/UPDATE/DELETE com app_role no contexto correto do tenant (expect sucesso) â€“ Requisitos: 3.4, 14.1; DependÃªncias: 13; DuraÃ§Ã£o: 10 min

- [~] 15. Teste isolamento: SELECT/INSERT com app_role em contexto de outro tenant (expect 0 rows / erro) â€“ Requisitos: 3.4, 14.1; DependÃªncias: 13; DuraÃ§Ã£o: 10 min

- [~] 16. Executar script RLS para 19 TT restantes (batch); verificar contagem final = 80 â€“ Requisitos: 3.2, 3.3; DependÃªncias: 13-15; DuraÃ§Ã£o: 10 min

- [~] 17. Teste batch: Validar isolamento cruzado entre 20 TT; Firma A nÃ£o vÃª dados de Firma B â€“ Requisitos: 14.1-14.2; DependÃªncias: 16; DuraÃ§Ã£o: 20 min

- [~] 18. Executar script RLS para 16 IN; verificar contagem final = 80 + 64 = 144 â€“ Requisitos: 3.3, 3.5; DependÃªncias: 10, 12, 16; DuraÃ§Ã£o: 15 min

- [~] 19. Teste parent validation: INSERT child com parent de outra firma (expect erro via RLS subquery) â€“ Requisitos: 3.5, 6.1, 14.1; DependÃªncias: 18; DuraÃ§Ã£o: 15 min

- [~] 20. Executar script RLS para law_firm_audit_logs; verificar INSERT funciona, UPDATE/DELETE rejeitados â€“ Requisitos: 3.3, 7.2; DependÃªncias: 11, 12; DuraÃ§Ã£o: 5 min

### FASE 5: Testes Reais com app_role (NÃ£o-Superuser)

**Objetivo:** Validar isolamento com role restrito; nenhuma bypass.

- [~] 21. Teste: Cross-tenant SELECT isolamento (Firma A SELECT retorna apenas casos de A; Firma B nÃ£o vÃª casos de A) â€“ Requisitos: 3.4, 14.1, 14.3; DependÃªncias: 16-19; DuraÃ§Ã£o: 20 min

- [~] 22. Teste: Inherited parent validation (law_firm_case_members INSERT com parent de outra firma falha por RLS subquery) â€“ Requisitos: 3.5, 6.1, 14.1; DependÃªncias: 18-19; DuraÃ§Ã£o: 15 min

- [~] 23. Teste: Auditoria imutÃ¡vel (INSERT audit sucede; UPDATE rejeitado por REVOKE; DELETE rejeitado por REVOKE) â€“ Requisitos: 7.2, 12.1, 12.4; DependÃªncias: 20; DuraÃ§Ã£o: 10 min

- [~] 24. Teste: Pooling SET LOCAL transaction-scoped (Tx1 contexto A, Tx2 contexto B; nenhuma contaminaÃ§Ã£o; Tx3 sem SET LOCAL retorna 0 rows) â€“ Requisitos: 3.2, 3.4, 8.1; DependÃªncias: 16-20; DuraÃ§Ã£o: 15 min

- [~] 25. Teste: RegressÃ£o error handling (400 Bad Request: missing/invalid; 403 Forbidden: tenant not found/not member/inactive; auditado) â€“ Requisitos: 1.4, 3.4, 12.3, 14.2; DependÃªncias: 5-8; DuraÃ§Ã£o: 15 min

### FASE 6: VerificaÃ§Ã£o PÃ³s-Deploy

**Objetivo:** Confirmar isolamento completo, pooling safety, concorrÃªncia.

- [~] 26. VerificaÃ§Ã£o: Contar RLS policies em pg_policies; `SELECT COUNT(*) WHERE policyname LIKE 'tenant_isolation_%'` â†’ expect 144 â€“ Requisitos: 14.3; DependÃªncias: 16-20; DuraÃ§Ã£o: 2 min

- [~] 27. VerificaÃ§Ã£o: Teste com app_role (nÃ£o-superuser): SELECT sem SET LOCAL â†’ 0 linhas; SELECT com SET LOCAL â†’ isolado por tenant â€“ Requisitos: 3.1, 3.4, 14.3; DependÃªncias: 16-20; DuraÃ§Ã£o: 10 min

- [~] 28. VerificaÃ§Ã£o: Teste concorrÃªncia (5 transaÃ§Ãµes paralelas, cada uma com SET LOCAL diferente, cada uma insere 1 caso, cada uma vÃª apenas seus casos) â€“ Requisitos: 3.2, 5.6, 14.5; DependÃªncias: 16-20; DuraÃ§Ã£o: 15 min

- [~] 29. VerificaÃ§Ã£o: Teste regressÃ£o suite (todos os cenÃ¡rios de erro, isolamento, auditoria, pooling) â€“ Requisitos: 14.1-14.5; DependÃªncias: 21-25; DuraÃ§Ã£o: 20 min

- [~] 30. VerificaÃ§Ã£o: Revisar audit logs para anomalias; contar access_denied eventos; zero cross-tenant leakage â€“ Requisitos: 12.1-12.4; DependÃªncias: 26-29; DuraÃ§Ã£o: 10 min

---

## Ordem de DependÃªncias

**Fases Sequenciais ObrigatÃ³rias:**
1. Fase 1 (Tasks 1-4): PreparaÃ§Ã£o roles/privilÃ©gios/funÃ§Ãµes
2. Fase 2 (Tasks 5-8): Middleware; validaÃ§Ã£o membership (SEM RLS ativa)
3. Fase 3 (Tasks 9-12): PreparaÃ§Ã£o RLS DDL scripts
4. Fase 4 (Tasks 13-20): AtivaÃ§Ã£o RLS tabela-por-tabela + testes
5. Fase 5 (Tasks 21-25): Testes com app_role (isolamento completo)
6. Fase 6 (Tasks 26-30): VerificaÃ§Ã£o final; auditorias

**ParalelizaÃ§Ã£o:** Tasks dentro da mesma Fase podem correr em paralelo (ex: 1-4 independentes; 9-12 independentes; 21-25 independentes apÃ³s 16-20).

---

## Mapas de Requisitos

| Task | Requisitos | CÃ³digo HTTP Esperado |
|------|------------|---|
| 1-4 | 2.1, 2.3, 2.4, 3.1 | N/A (DDL) |
| 5 | 1.1-1.6, 3.1 | 400 (tenantId missing/invalid); 403 (tenant not found/not member/inactive) |
| 6 | 12.1-12.3 | N/A (audit logging) |
| 7 | 4.1-4.6, 5.1-5.6 | 200 (sucesso); 400 (input error); 403 (authorization denied); 404 (resource not found); 500 (internal error) |
| 8 | 1.3-1.5 | 400/403 (validation fails) |
| 9-12 | 3.2, 3.3, 3.5, 5.1, 5.2, 6.1, 6.3, 7.2 | N/A (DDL validation) |
| 13-20 | 3.2-3.5, 7.2, 13.1, 14.1 | N/A (DDL + tests) |
| 21-25 | 3.4-3.5, 6.1, 7.2, 12.1, 12.3, 14.1-14.2, 14.5 | 200 (sucesso); 403 (isolation enforced); varies (audit) |
| 26-30 | 12.1-12.4, 14.1-14.5 | N/A (verification queries) |

---

## CritÃ©rio de Sucesso

### Fase 1-2: Middleware Ready
- âœ… app_role criado sem BYPASSRLS
- âœ… withTenantContextSafe() valida membros; 400/403 corretos
- âœ… 3+ rotas integradas; testes locais passam

### Fase 3-4: RLS Ativado
- âœ… 144 polÃ­ticas criadas (80 TT + 64 IN)
- âœ… Isolamento entre tenants verificado (Tx A nÃ£o vÃª dados de Tx B)
- âœ… audit_logs INSERT-only; UPDATE/DELETE bloqueados

### Fase 5-6: ValidaÃ§Ã£o Completa
- âœ… app_role (nÃ£o-superuser) nÃ£o consegue fazer bypass
- âœ… Pooling SET LOCAL transaction-scoped; zero contaminaÃ§Ã£o
- âœ… ConcorrÃªncia: 5 transaÃ§Ãµes paralelas isoladas
- âœ… Auditoria: access_denied eventos registados
- âœ… Zero cross-tenant leakage em logs ou cache

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "2", "3", "4"] },
    { "id": 1, "tasks": ["5", "6"] },
    { "id": 2, "tasks": ["7", "8"] },
    { "id": 3, "tasks": ["9", "10", "11", "12"] },
    { "id": 4, "tasks": ["13"] },
    { "id": 5, "tasks": ["14", "15"] },
    { "id": 6, "tasks": ["16"] },
    { "id": 7, "tasks": ["17"] },
    { "id": 8, "tasks": ["18"] },
    { "id": 9, "tasks": ["19"] },
    { "id": 10, "tasks": ["20"] },
    { "id": 11, "tasks": ["21", "22", "23", "24", "25"] },
    { "id": 12, "tasks": ["26", "27", "28", "29", "30"] }
  ]
}
```

---

## Notes

**Ordem Segura:** Middleware primeiro (SEM RLS), depois RLS ativaÃ§Ã£o progressiva (tabela-por-tabela).

**ParalelizaÃ§Ã£o:** Tasks dentro da mesma wave podem correr em paralelo.

**DuraÃ§Ã£o Total:** ~6-7 horas (implementaÃ§Ã£o + testes completos).

**Risco:** Baixo (middleware-first preserva funcionamento; RLS progressivo permite rollback).





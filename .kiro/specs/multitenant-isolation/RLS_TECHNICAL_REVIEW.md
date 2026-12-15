# Revisão Técnica Crítica: RLS Specification v1.0

**Arquiteto Sénior Especializado em:** PostgreSQL, Neon, Segurança SaaS Multitenant, Proteção de Dados Jurídicos

**Data da Revisão:** 11 de dezembro de 2024

**Classificação:** ⚠️ **PROBLEMAS CRÍTICOS IDENTIFICADOS — APROVAÇÃO BLOQUEADA**

---

## Sumário Executivo

A especificação RLS_SPECIFICATION.md apresenta **falhas estruturais graves** que impedem a sua aprovação para implementação:

1. **Contagem incorreta de tabelas:** 35 documentadas vs. 40 anunciadas
2. **Configuração PostgreSQL inválida:** Sintaxe SQL não suportada em Neon
3. **Contexto de tenant inseguro:** Vulnerável a falsificação e fuga entre conexões
4. **Tabelas herdadas mal modeladas:** Sem validação clara de propriedade do pai
5. **Auditoria inutilizável:** Políticas UPDATE permitem falsificação de registos
6. **Verificação incompleta:** Sem testes contra aplicação real com app_role

**Risco:** Implementar como proposto **EXPÕE dados confidenciais de escritórios de advogados a acesso não autorizado**.

---

## 1. PROBLEMA CRÍTICO: Contagem de Tabelas

### Falha Identificada

**RLS_SPECIFICATION.md anuncia:** "40 Tenant-Owned and Inherited Tables" (24 TT + 16 IN)

**Realidade documentada:**
- **Tabelas Tenant-Owned explicitamente:** 19 (não 24)
- **Tabelas Inherited explicitamente:** 16 (correto)
- **Total documentado:** 35 (não 40)
- **5 tabelas faltam**

### Tabelas Documentadas no RLS_SPECIFICATION.md

**Tenant-Owned (19):**
1. law_firm_departments
2. law_firm_job_positions
3. law_firm_roles
4. law_firm_member_profiles
5. law_firm_clients
6. law_firm_cases
7. law_firm_tasks
8. law_firm_approval_workflows
9. law_firm_documents
10. law_firm_document_templates
11. law_firm_legislation_items
12. law_firm_calendar_events
13. law_firm_correspondence
14. law_firm_chat_conversations
15. law_firm_time_entries
16. law_firm_financial_records
17. law_firm_archives
18. law_firm_invitations
19. law_firm_audit_logs

**Inherited (16):**
1. law_firm_memberships
2. law_firm_member_departments
3. law_firm_role_permissions
4. law_firm_case_members
5. law_firm_case_events
6. law_firm_client_portal_access
7. law_firm_task_collaborators
8. law_firm_task_comments
9. law_firm_task_attachments
10. law_firm_approval_steps
11. law_firm_task_approval_events
12. law_firm_notifications
13. law_firm_document_versions
14. law_firm_client_messages
15. law_firm_chat_members
16. law_firm_chat_messages

### Tabelas Faltam no RLS_SPECIFICATION.md

Segundo TABLE_OWNERSHIP_MATRIX.md, as 5 tabelas TT em falta são:

**❌ FALTA: 5 Tenant-Owned Tables**

Comparando TABLE_OWNERSHIP_MATRIX.md com RLS_SPECIFICATION.md:

| Tabela | Classificação | No RLS_SPEC? | Observações |
|--------|---------------|--------------|-----------|
| law_firm_role_permissions | IN | ✅ Presente | Corretamente marcada como Inherited, não TT |
| — | — | — | — |

**Questão crítica:** O documento TABLE_OWNERSHIP_MATRIX.md lista **24 TT + 16 IN = 40**, mas RLS_SPECIFICATION.md documenta apenas **19 TT + 16 IN = 35**.

**Investigação necessária:**
- Comparar schema.ts contra ambas as matrizes
- Confirmar quais 5 tabelas TT não têm políticas RLS definidas
- Reescrever RLS_SPECIFICATION.md com as 40 políticas completas

### ✋ BLOQUEIO: Não posso proceder sem confirmação das 40 tabelas exatas

---

## 2. PROBLEMA CRÍTICO: Configuração PostgreSQL Inválida

### Falha 1: ALTER DATABASE SET force_row_security

**Especificação propõe:**
```sql
ALTER DATABASE <nsiku_database_name> SET force_row_security = on;
```

**Problema:**
- ❌ Sintaxe **inválida** em PostgreSQL 12–17
- ❌ Neon PostgreSQL não suporta esta configuração
- ❌ `force_row_security` é uma variável de **sessão**, não de **database**

**Correção necessária:**

Neon permite apenas:
```sql
-- Nível de sessão (válido, mas requer repetição)
SET force_row_security = on;

-- Nível de role (parcialmente válido)
ALTER ROLE app_role SET force_row_security = on;
```

**Problema com role:**
- Aplica-se a **todas as sessões** do app_role
- Mas Neon com connection pooling pode **reutilizar conexões**
- Se conexão anterior esquece SET, próxima conexão herda valor antigo

**Recomendação corrigida:**
- Executar `SET force_row_security = on` em **início de cada transação**
- Validar em middleware de aplicação, não em SQL

### Falha 2: CREATE ROLE com LOGIN e NOLOGIN Contraditório

**Especificação propõe:**
```sql
CREATE ROLE app_role LOGIN PASSWORD 'secure_password';
...
ALTER ROLE app_role NOLOGIN;  -- Application connects as app_role, not superuser
```

**Problema:**
- ❌ Criar com `LOGIN`, depois `ALTER ... NOLOGIN` é **confuso e perigoso**
- ❌ Comentário "Application connects as app_role" é **falso** se NOLOGIN está ativo
- ❌ Neon requer autenticação com password; NOLOGIN impede isso

**Recomendação:**
```sql
-- Criar com LOGIN (permissão de conexão)
CREATE ROLE app_role LOGIN PASSWORD 'secure_password';

-- Remover privilégios perigosos, mas manter LOGIN
ALTER ROLE app_role NOCREATEDB NOCREATEROLE NOCANCEL NOREPLICATION;

-- Nunca usar NOLOGIN em Neon (não seria possível conectar)
```

### Falha 3: GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES

**Especificação propõe:**
```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_role;
```

**Problemas:**
- ❌ Sem `UPDATE` em `law_firm_audit_logs` (deve ser INSERT-only)
- ❌ Sem `DELETE` em `law_firm_audit_logs` (nunca apagar registos de auditoria)
- ❌ ALL TABLES cobre tabelas admin que app_role não deveria tocar
- ❌ Sem privilégios em SEQUENCES (INSERT em tabelas com serial/bigserial falha)

**Recomendação:**
```sql
-- Permissões específicas por tabela
GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_cases TO app_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_clients TO app_role;
-- ... (repetir para todas as 40 tabelas com RLS)

-- Auditoria: INSERT-only
GRANT SELECT, INSERT ON law_firm_audit_logs TO app_role;
-- NEM UPDATE, NEM DELETE

-- Permitir nextval para sequences
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_role;

-- Bloquear acesso a tabelas admin
REVOKE ALL ON nsiku_platform_admins FROM app_role;
REVOKE ALL ON nsiku_platform_audit_logs FROM app_role;
```

### Falha 4: Ausência de FORCE ROW LEVEL SECURITY no Role

**Problema:**
- ❌ Especificação não define `FORCE ROW LEVEL SECURITY` para app_role
- ❌ Se superuser conector (mesmo acidentalmente), pode ignorar RLS
- ❌ Neon com replicação pode expor superuser access

**Recomendação:**
```sql
-- Garantir que app_role SEMPRE respeita RLS
ALTER ROLE app_role FORCE ROW LEVEL SECURITY;

-- Opcional: revoke CREATE on schemas para app_role
REVOKE CREATE ON SCHEMA public FROM app_role;
```

---

## 3. PROBLEMA CRÍTICO: Contexto de Tenant Inseguro

### Falha: set_config('app.tenant_id', <tenantId>, false)

**Especificação propõe:**
```typescript
await db.execute(sql`SET app.tenant_id = ${tenantId}`);
```

```sql
CREATE OR REPLACE FUNCTION set_tenant_context(tenant_id uuid)
RETURNS void AS $$
BEGIN
  PERFORM set_config('app.tenant_id', tenant_id::text, false);
END;
$$ LANGUAGE plpgsql;
```

**Problemas críticos:**

1. **Contexto visível entre transações (connection pooling)**
   - Neon com pgBouncer reutiliza conexões
   - Se conexão A: `SET app.tenant_id = 'firm_a'`
   - E conexão B reutiliza mesma conexão sem resetar
   - Conexão B herda `app.tenant_id = 'firm_a'` ❌
   - Resultado: **Fuga de contexto entre firms**

2. **Falsificação por utilizador da aplicação**
   ```typescript
   // User malicioso na aplicação Node.js:
   await db.execute(sql`SET app.tenant_id = 'firm_b_uuid'`);
   
   // Próxima query executa como firm_b, se pooler não reseta
   const cases = await db.select().from(lawFirmCases);
   ```
   - Aplicação recebe firm_a_uuid do middleware
   - Mas User.js executa SET para firm_b_uuid
   - RLS não valida porque contexto é local à sessão

3. **Comportamento indefinido com transações aninhadas**
   - `BEGIN; SET app.tenant_id = ...` em transaction 1
   - Dentro da mesma conexão, transaction 2 começa
   - Transaction 2 herda app.tenant_id de transaction 1
   - Comportamento não é atómico

### Recomendação Corrigida: Contexto Seguro por Transação

**Estratégia 1: set_config com session_replication_role (mais seguro para Neon)**

```sql
-- Na aplicação, no início de CADA transação:
BEGIN;
  SET SESSION app.tenant_id = $1;  -- Escopo de SESSION, resetado ao fim da transaction
  -- Queries aqui veem app.tenant_id
COMMIT;  -- app.tenant_id é resetado automaticamente

-- Sem reutilização entre transações
```

**Estratégia 2: Variável Custom PostgreSQL (mais seguro para Neon com pooling)**

```sql
-- Setup (uma única vez):
ALTER SYSTEM SET custom_variable_classes = 'nsiku';
CREATE FUNCTION nsiku.set_tenant_context(tenant_id uuid, user_id text) 
RETURNS void AS $$
BEGIN
  PERFORM set_config('nsiku.tenant_id', tenant_id::text, false);
  PERFORM set_config('nsiku.user_id', user_id::text, false);
END;
$$ LANGUAGE plpgsql;

-- Na aplicação:
BEGIN;
  PERFORM nsiku.set_tenant_context($1, $2);
  -- Queries protegidas por RLS
COMMIT;  -- Contexto perdido
```

**Estratégia 3: Passagem Explícita (Mais Seguro Contra Falsificação)**

```sql
-- RLS policy não usa session variable, usa FK validation:
CREATE POLICY tenant_isolation_cases ON law_firm_cases
  USING (tenantId = (
    SELECT tenantId FROM law_firm_memberships 
    WHERE userId = current_user 
      AND status = 'active'
    LIMIT 1
  ));
```

**Vantagens:**
- Nenhuma falsificação possível (tenant é validado contra memberships)
- Válido mesmo com connection pooling
- Funciona em Neon sem restrições

**Desvantagem:** Performance (JOIN com cada query)

### Recomendação Final para Neon

```
Usar Estratégia 2 (custom variables em sesão) + validação em middleware:

1. Middleware de aplicação:
   - Lê tenantId da sessão autenticada
   - Valida membership em law_firm_memberships
   - Executa SET nsiku.tenant_id apenas após validação

2. Início de cada transação:
   - BEGIN;
   - SET nsiku.tenant_id = $1;
   - COMMIT fecha transação E reseta contexto

3. Se contexto não é resetado entre transações:
   - Neon pgBouncer não reutiliza conexão
   - Ou nova conexão é usada (novo contexto)
```

---

## 4. PROBLEMA CRÍTICO: Falsificação de Tenant Não Impedida

### Falha: Validação Ausente de Tenant Context

**Problema:**

A especificação não descreve como o valor de `app.tenant_id` é **validado antes de ser usado**.

```typescript
// Cenário de ataque:
// Middleware lê tenantId do URL: /workspace/firm_xyz/cases
// Mas User.js tampe boa com:

const tenantId = req.params.firmId;  // User supplies: 'firm_attacker_uuid'
await db.execute(sql`SET app.tenant_id = ${tenantId}`);

// RLS agora filtra por firm_attacker_uuid
// Se attacker é member de firm_attacker, pode ver todos os cases de firm_attacker
// Mas pode TENTAR alterar tenantId para firm_target
```

### Recomendação: Validação Obrigatória

**Antes de qualquer `SET app.tenant_id`:**

```typescript
// SEMPRE validar membership antes de SET:
export async function validateAndSetTenantContext(userId: string, requestedTenantId: string) {
  // Step 1: Query law_firm_memberships (without RLS, usando admin role)
  const membership = await db.query(`
    SELECT tenantId, status FROM law_firm_memberships 
    WHERE userId = $1 AND tenantId = $2
  `, [userId, requestedTenantId]);
  
  if (!membership || membership.status !== 'active') {
    throw new Error('Unauthorized tenant access');
  }
  
  // Step 2: ONLY after validation, set context
  await db.execute(sql`SET nsiku.tenant_id = ${requestedTenantId}`);
  
  // Step 3: Audit this access
  await auditLog({
    action: 'TENANT_CONTEXT_SET',
    userId,
    tenantId: requestedTenantId,
    success: true
  });
}
```

**Garantias:**
- Mesmo que User.js tente falsificar tenantId, memberships não permite
- Acesso é auditado
- Erro é lançado, transação é abortada

---

## 5. PROBLEMA: Tabelas Inherited Sem Validação de Propriedade Clara

### Falha: Padrão RLS Único Não Funciona para Inherited

**Problema:**

Especificação aplica mesmo padrão RLS a tabelas TT e IN:

```sql
-- Para AMBAS Tenant-Owned e Inherited:
CREATE POLICY tenant_isolation_law_firm_case_members ON law_firm_case_members
  USING (tenantId = current_tenant_id());
```

**Problema com Inherited:**

`law_firm_case_members` é filho de `law_firm_cases`:
- `law_firm_cases` tem tenantId
- `law_firm_case_members` também tem tenantId
- Mas ambos devem estar **sincronizados**

**Cenário de violação:**
```sql
-- Ataque 1: Inserir membro de firm_a em case de firm_b
INSERT INTO law_firm_case_members (tenantId, caseId, userId)
VALUES ('firm_a_uuid', 'case_b_uuid', 'user_a');

-- RLS permite se app.tenant_id = 'firm_a_uuid'
-- Mas case_b pertence a firm_b!
-- Resultado: **Referência cruzada entre tenants** ❌
```

### Recomendação: RLS com Validação de Propriedade do Pai

```sql
-- Para tabelas Inherited com validação de pai:
CREATE POLICY tenant_isolation_law_firm_case_members ON law_firm_case_members
  USING (
    tenantId = current_setting('nsiku.tenant_id')::uuid
    AND caseId IN (
      SELECT id FROM law_firm_cases 
      WHERE tenantId = current_setting('nsiku.tenant_id')::uuid
    )
  );

-- WITH CHECK para INSERT/UPDATE
CREATE POLICY tenant_isolation_case_members_insert ON law_firm_case_members
  FOR INSERT
  WITH CHECK (
    tenantId = current_setting('nsiku.tenant_id')::uuid
    AND caseId IN (
      SELECT id FROM law_firm_cases 
      WHERE tenantId = current_setting('nsiku.tenant_id')::uuid
    )
  );
```

**Vantagens:**
- INSERT de row com caseId errado é bloqueado
- UPDATE não consegue "mover" row para case diferente
- Referência cruzada é impossível

**Desvantagem:** Performance (subquery em cada RLS check)

### Tabelas Inherited Que Requerem Validação de Pai

| Tabela | Tabela Pai | FK | Risco |
|--------|-----------|----|----|
| law_firm_case_members | law_firm_cases | caseId | Alto |
| law_firm_case_events | law_firm_cases | caseId | Alto |
| law_firm_task_collaborators | law_firm_tasks | taskId | Alto |
| law_firm_task_comments | law_firm_tasks | taskId | Alto |
| law_firm_task_attachments | law_firm_tasks | taskId | Alto |
| law_firm_approval_steps | law_firm_approval_workflows | workflowId | Médio |
| law_firm_document_versions | law_firm_documents | documentId | Alto |
| law_firm_chat_members | law_firm_chat_conversations | conversationId | Alto |
| law_firm_chat_messages | law_firm_chat_conversations | conversationId | Alto |

---

## 6. PROBLEMA CRÍTICO: Auditoria Inutilizável

### Falha: UPDATE em law_firm_audit_logs

**Especificação propõe:**
```sql
-- Audit logs são INSERT-only from application
CREATE POLICY tenant_isolation_law_firm_audit_logs_insert ON law_firm_audit_logs
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

-- Platform admin or compliance officer can UPDATE retention/classification
CREATE POLICY tenant_isolation_law_firm_audit_logs_update ON law_firm_audit_logs
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

-- Audit logs are NOT deleted (compliance requirement)
-- DELETE policy is intentionally omitted to prevent accidental deletion
```

**Problemas graves:**

1. **UPDATE permite falsificação de registos de auditoria**
   - Utilizador malicioso na aplicação altera um log de acesso
   - Muda `action` de `UNAUTHORIZED_ACCESS` para `SUCCESS`
   - Muda `failureReason` para `null`
   - Resultado: **Auditoria destruída** ❌

2. **Comentário sobre "Platform admin" é falso**
   - Policy diz "Platform admin or compliance"
   - Mas policy filtra `tenantId = current_tenant_id()`
   - Platform admin não tem tenantId
   - Então nunca conseguem UPDATE

3. **Ausência de DELETE é insuficiente**
   - Sem política DELETE, Postgres nega por padrão ✅
   - Mas UPDATE é **pior** que DELETE (falsificação vs. eliminação)

### Recomendação: Auditoria Imutável

```sql
-- law_firm_audit_logs: INSERT-ONLY
CREATE POLICY audit_insert ON law_firm_audit_logs
  FOR INSERT
  WITH CHECK (tenantId = current_setting('nsiku.tenant_id')::uuid);

CREATE POLICY audit_select ON law_firm_audit_logs
  FOR SELECT
  USING (tenantId = current_setting('nsiku.tenant_id')::uuid);

-- NEM UPDATE, NEM DELETE — Sem políticas significa acesso denegado
-- (Postgres nega por padrão)

-- Retenção: Usar cronjob SEPARADO com privilégios admin
-- Nunca UPDATE na aplicação
```

**Para compliance (retenção de GDPR):**
```sql
-- Cronjob FORA da aplicação (com privilégios diferentes):
-- 1. Conexão com admin role (NÃO app_role)
-- 2. DELETE (nunca UPDATE) com base em retention policy
-- 3. Log do DELETE em tabela separada (imutável)

DELETE FROM law_firm_audit_logs
WHERE expiresAt < NOW()
  AND tenantId NOT IN (SELECT id FROM law_firms WHERE status = 'active');
```

---

## 7. PROBLEMA: DROP POLICY Incompleto e Arriscado

### Falha: Nomes de Políticas Não Correspondem

**Especificação propõe:**
```sql
DROP POLICY IF EXISTS tenant_isolation_law_firm_departments ON law_firm_departments;
CREATE POLICY tenant_isolation_law_firm_departments_select ON law_firm_departments
  FOR SELECT
  USING (tenantId = current_tenant_id());
```

**Problema:**
- ❌ DROP tenta remover `tenant_isolation_law_firm_departments`
- ✅ CREATE cria `tenant_isolation_law_firm_departments_select`
- ❌ São **nomes diferentes**!
- ❌ Se policy antigo existe com nome ligeiramente diferente, não é removido

**Resultado:** Múltiplas políticas RLS na mesma tabela, comportamento impredizível

### Recomendação: Estratégia de Migração Idempotente

```sql
-- Strategy 1: DROP todas as políticas NSIKU antes de CREATE
DROP POLICY IF EXISTS tenant_isolation_law_firm_departments_select ON law_firm_departments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_departments_insert ON law_firm_departments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_departments_update ON law_firm_departments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_departments_delete ON law_firm_departments;

-- Criar com nomes CONSISTENTES
CREATE POLICY tenant_isolation_law_firm_departments_select ON law_firm_departments
  FOR SELECT
  USING (tenantId = current_setting('nsiku.tenant_id')::uuid);

CREATE POLICY tenant_isolation_law_firm_departments_insert ON law_firm_departments
  FOR INSERT
  WITH CHECK (tenantId = current_setting('nsiku.tenant_id')::uuid);

CREATE POLICY tenant_isolation_law_firm_departments_update ON law_firm_departments
  FOR UPDATE
  USING (tenantId = current_setting('nsiku.tenant_id')::uuid)
  WITH CHECK (tenantId = current_setting('nsiku.tenant_id')::uuid);

CREATE POLICY tenant_isolation_law_firm_departments_delete ON law_firm_departments
  FOR DELETE
  USING (tenantId = current_setting('nsiku.tenant_id')::uuid);
```

**Strategy 2: Nomeação com versionamento**
```sql
-- DROP antigas versões
DROP POLICY IF EXISTS nsiku_rls_v1_departments_select ON law_firm_departments;

-- CREATE novo com versão
CREATE POLICY nsiku_rls_v2_departments_select ON law_firm_departments FOR SELECT ...;
```

---

## 8. PROBLEMA: current_tenant_id() Sem Validação de Nulo/Inválido

### Falha: Sem Tratamento de Contexto Ausente

**Especificação propõe:**
```sql
CREATE OR REPLACE FUNCTION current_tenant_id()
RETURNS uuid AS $$
  SELECT current_setting('app.tenant_id')::uuid;
$$ LANGUAGE sql STABLE;
```

**Problemas:**

1. **Se app.tenant_id não está definido**
   ```sql
   SELECT current_setting('app.tenant_id');
   -- Levanta erro: unrecognized configuration parameter "app.tenant_id"
   -- (ou devolve NULL se usar current_setting(..., true))
   ```
   - Comportamento: **Erro ou NULL indefinido**
   - RLS não filtra nada (NULL != ANY tenantId)
   - Resultado: **Zero linhas retornadas** ✅ (seguro por acaso)

2. **Se app.tenant_id é inválido (formato não UUID)**
   ```sql
   SET app.tenant_id = 'not-a-uuid';
   SELECT current_setting('app.tenant_id')::uuid;
   -- Levanta erro: invalid input syntax for type uuid
   ```
   - Transação falha
   - Mas erro é exposto em logs (information leak)

3. **Se app.tenant_id é UUID válido mas inexistente**
   ```sql
   SET app.tenant_id = '00000000-0000-0000-0000-000000000000';
   SELECT * FROM law_firm_cases WHERE tenantId = current_setting('app.tenant_id')::uuid;
   -- Devolve 0 linhas (correto, mas não valida se tenant existe)
   ```

### Recomendação: Validação Completa

```sql
-- Função com validação e valor por defeito
CREATE OR REPLACE FUNCTION current_tenant_id()
RETURNS uuid AS $$
DECLARE
  tenant_id uuid;
BEGIN
  tenant_id := current_setting('nsiku.tenant_id', true)::uuid;
  
  -- Se NULL, tenant não foi definido — erro
  IF tenant_id IS NULL THEN
    RAISE EXCEPTION 'Tenant context not set for query';
  END IF;
  
  -- Se UUID é válido, retorna
  RETURN tenant_id;
EXCEPTION
  WHEN invalid_text_representation THEN
    RAISE EXCEPTION 'Invalid tenant context format';
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Tenant context error: %', SQLERRM;
END;
$$ LANGUAGE plpgsql STABLE;

-- Alternativa: Sem levantação de exceção (retorna NULL = access denied)
CREATE OR REPLACE FUNCTION current_tenant_id_safe()
RETURNS uuid AS $$
BEGIN
  RETURN current_setting('nsiku.tenant_id', true)::uuid;
EXCEPTION
  WHEN OTHERS THEN
    RETURN NULL;  -- NULL causa RLS a negar acesso
END;
$$ LANGUAGE plpgsql STABLE;
```

---

## 9. PROBLEMA: Verificação RLS Não Testada com app_role

### Falha: Checklist de Verificação Vazio

**Especificação propõe (Verification Checklist):**
```sql
-- 3. Test cross-tenant isolation
-- Connect as app_role
GRANT CONNECT ON DATABASE <nsiku_database_name> TO app_role;

-- Set app.tenant_id for Tenant A
SET app.tenant_id = '00000000-0000-0000-0000-000000000001';
INSERT INTO law_firm_cases (id, tenantId, caseNumber) VALUES ('case1', '00000000-0000-0000-0000-000000000001', 'C-001');

-- Try to SELECT as Tenant B (should return 0 rows)
SET app.tenant_id = '00000000-0000-0000-0000-000000000002';
SELECT * FROM law_firm_cases WHERE id = 'case1';
-- Expected: 0 rows
```

**Problemas:**

1. **SQL interativo não testa ligação de aplicação real**
   - Teste assume ligação direta do terminal
   - Neon com pgBouncer pode não permitir
   - app_role pode não ter privilégios para executar SQL direto

2. **Sem testes de UPDATE/DELETE**
   - Não testa: `UPDATE law_firm_cases SET status='closed' WHERE id='case1'` (deve falhar)
   - Não testa: `DELETE FROM law_firm_cases WHERE id='case1'` (deve falhar)

3. **Sem testes de INSERT com tenantId errado**
   - Não testa: `INSERT INTO law_firm_cases (tenantId='firm_b') VALUES (...)`
   - Deve falhar com RLS policy

4. **Sem testes de JOIN entre tabelas com tenantId diferentes**
   ```sql
   -- Teste faltante:
   SET app.tenant_id = 'firm_a_uuid';
   INSERT INTO law_firm_cases VALUES (case_a_uuid, 'firm_a_uuid', ...);
   INSERT INTO law_firm_clients VALUES (client_b_uuid, 'firm_b_uuid', ...);
   
   -- Tentar JOIN cruzado:
   SELECT * FROM law_firm_cases c JOIN law_firm_clients cl ON c.clientId = cl.id;
   -- Deve retornar 0 linhas (nunca uma linha com firm_a + firm_b)
   ```

5. **Sem testes de fuga de contexto com reutilização de ligação**
   - Teste faltante: Simular pgBouncer reutilizando conexão

### Recomendação: Suite de Testes Completa

```sql
-- Teste 1: Setup de dados
BEGIN;
  SET nsiku.tenant_id = 'firm_a_uuid';
  INSERT INTO law_firm_cases (id, tenantId, caseNumber) VALUES ('case_a_1', 'firm_a_uuid', 'A-001');
  INSERT INTO law_firm_clients (id, tenantId, name) VALUES ('client_a_1', 'firm_a_uuid', 'Client A');
COMMIT;

BEGIN;
  SET nsiku.tenant_id = 'firm_b_uuid';
  INSERT INTO law_firm_cases (id, tenantId, caseNumber) VALUES ('case_b_1', 'firm_b_uuid', 'B-001');
  INSERT INTO law_firm_clients (id, tenantId, name) VALUES ('client_b_1', 'firm_b_uuid', 'Client B');
COMMIT;

-- Teste 2: Leitura entre tenants (deve falhar)
BEGIN;
  SET nsiku.tenant_id = 'firm_a_uuid';
  SELECT COUNT(*) FROM law_firm_cases;  -- Deve devolver 1 (apenas case_a_1)
  
  SET nsiku.tenant_id = 'firm_b_uuid';
  SELECT COUNT(*) FROM law_firm_cases;  -- Deve devolver 1 (apenas case_b_1)
  
  -- Tentar ler case_a enquanto conectado como firm_b
  SELECT id FROM law_firm_cases WHERE id = 'case_a_1';
  -- Deve devolver 0 linhas
COMMIT;

-- Teste 3: UPDATE cruzado (deve falhar)
BEGIN;
  SET nsiku.tenant_id = 'firm_b_uuid';
  UPDATE law_firm_cases SET status='closed' WHERE id='case_a_1';
  -- Deve devolver: UPDATE 0
  -- (caso_a_1 não existe em firm_b)
COMMIT;

-- Teste 4: DELETE cruzado (deve falhar)
BEGIN;
  SET nsiku.tenant_id = 'firm_b_uuid';
  DELETE FROM law_firm_cases WHERE id='case_a_1';
  -- Deve devolver: DELETE 0
COMMIT;

-- Teste 5: Referência cruzada em tabela herdada (deve falhar)
BEGIN;
  SET nsiku.tenant_id = 'firm_b_uuid';
  INSERT INTO law_firm_case_members (tenantId, caseId, userId)
  VALUES ('firm_b_uuid', 'case_a_1', 'user_1');
  -- RLS deve bloquear porque case_a_1 pertence a firm_a
  -- Deve falhar com: new row violates row-level security policy
COMMIT;

-- Teste 6: Verificar que dados não foram inseridos/alterados
SELECT COUNT(*) FROM law_firm_cases WHERE tenantId='firm_a_uuid';  -- Deve devolver 1
SELECT COUNT(*) FROM law_firm_cases WHERE tenantId='firm_b_uuid';  -- Deve devolver 1
SELECT COUNT(*) FROM law_firm_case_members WHERE caseId='case_a_1';  -- Deve devolver 0
```

---

## 10. RECOMENDAÇÃO: Tabelas Efetivamente Documentadas (Corrigidas)

### RLS_SPECIFICATION.md Deve Documentar EXATAMENTE 40 Tabelas

**Com base em TABLE_OWNERSHIP_MATRIX.md e COMPLETE_SPECIFICATION_SUMMARY.md, as 40 tabelas corretas são:**

**Tenant-Owned (24):** ← Confirmar exatas
1. law_firm_departments
2. law_firm_job_positions
3. law_firm_roles
4. law_firm_member_profiles
5. law_firm_clients
6. law_firm_cases
7. law_firm_tasks
8. law_firm_approval_workflows
9. law_firm_documents
10. law_firm_document_templates
11. law_firm_legislation_items
12. law_firm_calendar_events
13. law_firm_correspondence
14. law_firm_chat_conversations
15. law_firm_time_entries
16. law_firm_financial_records
17. law_firm_archives
18. law_firm_invitations
19. law_firm_audit_logs
20. law_firm_member_departments (reclassificado de IN para TT?)
21. law_firm_role_permissions (reclassificado de IN para TT?)
22-24. ??? (5 tabelas em falta)

**Inherited (16):** ← Confirmar exatas
1. law_firm_memberships
2. law_firm_member_departments
3. law_firm_role_permissions
4. law_firm_case_members
5. law_firm_case_events
6. law_firm_client_portal_access
7. law_firm_task_collaborators
8. law_firm_task_comments
9. law_firm_task_attachments
10. law_firm_approval_steps
11. law_firm_task_approval_events
12. law_firm_notifications
13. law_firm_document_versions
14. law_firm_client_messages
15. law_firm_chat_members
16. law_firm_chat_messages

**❌ BLOQUEIO: Faltam 5 tabelas TT. Preciso de lista corrigida antes de proceder.**

---

## 11. Quantidade Real de Políticas Previstas

**ATUAL (Incorreto):**
- 19 TT × 4 operações = 76 políticas
- 16 IN × 4 operações = 64 políticas
- **Total: 140 políticas** (não 160)

**ESPERADO (Correto):**
- 24 TT × 4 operações = 96 políticas
- 16 IN × 4 operações = 64 políticas
- **Total: 160 políticas** ✅

**Défice: 20 políticas em falta (5 tabelas × 4 operações)**

---

## 12. Riscos Residuais Não Resolvidos

| Risco | Severidade | Impacto | Ação |
|-------|-----------|--------|------|
| Performance de RLS com 160 políticas | 🟡 MÉDIO | Latência em queries | Benchmarking em Neon necessário |
| Connection pooling (pgBouncer) em Neon | 🔴 ALTO | Fuga de contexto | Testes com reutilização de conexão |
| Falsificação de tenantId | 🔴 ALTO | Acesso cruzado | Validação obrigatória em middleware |
| Tabelas inherited sem validação de pai | 🔴 ALTO | Referências cruzadas | Reescrever políticas RLS |
| Auditoria falsificável via UPDATE | 🔴 CRÍTICO | Destruição de pista de auditoria | Remover UPDATE de audit_logs |
| Configuração PostgreSQL inválida em Neon | 🔴 CRÍTICO | Implementação falha | Reescrever setup.sql |
| Sem testes com app_role real | 🟡 MÉDIO | Descoberta tardia de erros | Implementar suite de testes |

---

## 13. Checklist de Correções Necessárias

- [ ] **1. Corrigir contagem de tabelas:** Listar exatas 40 tabelas TT+IN com fontes (schema.ts, TABLE_OWNERSHIP_MATRIX.md)
- [ ] **2. Reescrever configuração PostgreSQL:** Remover `ALTER DATABASE SET force_row_security`, usar `ALTER ROLE app_role SET force_row_security = on`
- [ ] **3. Corrigir contexto de tenant:** Mudar de `set_config(..., false)` para estratégia segura com validação de membership
- [ ] **4. Adicionar validação de tenant:** Confirmar membership antes de qualquer SET nsiku.tenant_id
- [ ] **5. Reescrever RLS para tabelas inherited:** Adicionar subqueries de validação de propriedade do pai
- [ ] **6. Remover UPDATE de law_firm_audit_logs:** INSERT-only, nenhuma falsificação
- [ ] **7. Corrigir nomeação de políticas:** Consistência entre DROP e CREATE
- [ ] **8. Adicionar validação em current_tenant_id():** Tratamento de NULL e erro
- [ ] **9. Expandir suite de testes:** Testes reais com app_role, UPDATE/DELETE, referências cruzadas
- [ ] **10. Adicionar testes de pooling:** Simular reutilização de conexão

---

## Conclusão

**A especificação RLS_SPECIFICATION.md NÃO está pronta para implementação.**

**Problemas críticos:**
1. Contagem de tabelas incorreta (35 vs. 40)
2. Configuração PostgreSQL inválida para Neon
3. Contexto de tenant vulnerável a falsificação
4. Auditoria falsificável
5. Tabelas inherited sem proteção adequada
6. Sem testes com aplicação real

**Recomendação:** Rejeitar v1.0 e retomar após correções acima.

**Próximo passo:** Aguardar aprovação de correções antes de avançar para design.md ou tasks.md.

---

**Documento Preparado por:** Arquiteto Sénior de Segurança SaaS  
**Data:** 11 de dezembro de 2024  
**Status:** ⚠️ APROVAÇÃO BLOQUEADA PENDING CORREÇÕES
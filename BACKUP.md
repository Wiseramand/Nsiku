# NSIKU — Backups e Restore (runbook + ensaio)

Estratégia de protecção dos dados e procedimento de recuperação. O ensaio real
de restore está registado no fim deste documento.

---

## 1. Estratégia

| Camada | Mecanismo | Quando usar |
|---|---|---|
| **PITR (primária)** | Neon Point-in-Time Restore — branches a partir de um timestamp/LSN | Recuperação de erros operacionais (dados apagados/alterados por engano), dentro da janela de retenção do plano Neon |
| **Exportação lógica (portável)** | `pg_dump` / `psql` (cliente PostgreSQL na máquina de operações) | Backup independente do fornecedor, arquivo frio, migração de fornecedor |
| **Retenção Neon** | Conforme o plano contratado (verificar no console: Project → Settings → PITR) | Define a janela máxima de recuperação |

Recomendações:
- Manter o branch de **produção sem data de expiração (TTL)** e, se o plano
  permitir, marcado como *protected* — branches com TTL **não podem ter branches
  filhos**, o que bloqueia o PITR a partir deles (ver §4, limitação descoberta no ensaio).
- Exportação lógica diária para armazenamento privado (ex.: Vercel Blob privado
  ou cofre offline), retida 30 dias.
- Ensaiar o restore trimestralmente (procedimento §3) e registar o resultado.

## 2. Backup lógico (exportação)

Requer cliente PostgreSQL instalado na máquina de operações (`pg_dump`/`psql`
≥ 16; **não instalado na máquina de desenvolvimento actual** — instalar antes do
primeiro backup lógico). Usar a connection string **direct** (sem `-pooler`) do
owner, guardada apenas no `.env.local` de operações:

```bash
# Exportar (formato custom, comprimido)
pg_dump "$MIGRATION_DATABASE_URL" -Fc -f nsiku-$(date +%Y%m%d).dump

# Inspecionar o conteúdo sem restaurar
pg_restore -l nsiku-20261215.dump | head -30
```

Notas:
- O dump inclui schema + dados + políticas RLS; **não inclui roles** (`app_role`).
  Ao restaurar num projecto novo, criar primeiro a role e os grants
  (`scripts/rls/rls-phase1-setup.mjs` + `rls-approle-runtime-apply.mjs`) ou
  restaurar apenas dados sobre um schema já migrado (`--data-only`).
- Guardar os dumps cifrados/privados; contêm dados pessoais e profissionais
  (Lei n.º 22/11).

## 3. Restore PITR (procedimento)

### Opção A — branch de verificação (recomendada; usada no ensaio)

Cria uma cópia isolada num ponto no tempo, sem tocar no branch original:

```bash
# 1. Criar branch filho a partir do timestamp desejado (UTC)
npx neonctl branches create --project-id <PROJECT_ID> \
  --name restore-$(date +%Y%m%d) --parent <BRANCH_ID> \
  --timestamp 2026-12-15T18:19:00Z

# 2. Obter a connection string do branch novo e verificar
npx neonctl connection-string <NOVO_BRANCH_ID> --project-id <PROJECT_ID> \
  --database-name neondb --role-name neondb_owner

# 3. Verificações mínimas (ver checklist abaixo)

# 4a. Recuperar dados pontuais: copiar as linhas necessárias do branch de
#     restore para o branch original (INSERT ... SELECT via aplicação/script), OU
# 4b. Recuperação total: apontar a aplicação para o branch de restore
#     (DATABASE_URL na Vercel) ou restaurar o branch original in-place:
npx neonctl branches restore <BRANCH_ORIGINAL_ID> ^self@2026-12-15T18:19:00Z

# 5. Eliminar o branch temporário quando terminar
npx neonctl branches delete <NOVO_BRANCH_ID> --project-id <PROJECT_ID>
```

**Atenção:** `branches restore ... ^self@timestamp` substitui o estado do branch
original — operação destrutiva para alterações posteriores ao timestamp.
Preferir sempre a Opção A primeiro; confirmar com o proprietário antes de 4b.

### Opção B — console Neon

Project → Branches → seleccionar branch → **Restore** → escolher timestamp/LSN.
Equivalente à Opção A/4b com interface gráfica.

### Checklist de verificação pós-restore

```sql
-- schema completo (esperado: 52 tabelas públicas)
SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';
-- políticas RLS presentes (esperado: ~144)
SELECT count(*) FROM pg_policies WHERE schemaname = 'public';
-- contagens de negócio comparadas com as de referência
SELECT count(*) FROM law_firms;
SELECT count(*) FROM "user";
SELECT count(*) FROM nsiku_firm_subscriptions;
-- escritórios esperados presentes
SELECT name, slug FROM law_firms ORDER BY name;
```

Depois: smoke test da aplicação contra o branch restaurado (login, abrir um
processo, facturação) antes de o promover a produção.

## 4. Limitações conhecidas (descobertas no ensaio de 2026-12-15)

- **Branches com TTL não aceitam filhos.** O branch `development` do projecto
  `Nsiku1` tem expiração em **2027-01-12** (definida aquando da criação); o Neon
  recusou `branches create --parent development` com
  `ERROR: Branches with an expiration date cannot have child branches`.
  Consequências: (a) o PITR a partir de `development` está bloqueado enquanto o
  TTL existir; (b) o branch `production` (sem TTL) funciona normalmente — foi
  ele a base do ensaio. Para dados de desenvolvimento, usar exportação lógica
  (§2) ou remover o TTL conscientemente.
- O plano Neon contratado define a janela de retenção PITR; timestamps fora da
  janela são recusados. Confirmar a janela antes de prometer RPO a clientes.
- `pg_dump`/`psql` não estão instalados na máquina de desenvolvimento actual;
  a camada lógica (§2) exige instalação prévia.

## 5. Registo do ensaio — 2026-12-15

| Passo | Resultado |
|---|---|
| Origem | branch `production` (`br-polished-credit-bdymlr8d`), projecto `Nsiku1` (`holy-sunset-57144044`) |
| Referência (18:49Z) | 52 tabelas; `law_firms`=2 (Angola Livre, FAMILIA KIALA); `"user"`=4; `nsiku_firm_subscriptions`=1; `law_firm_cases`=0; 144 políticas RLS |
| Timestamp do restore | `2026-12-15T18:19:00Z` (30 min antes) |
| Branch criado | `restore-drill-20261215` (`br-muddy-moon-bdt192nw`), estado `ready` em ~5 s |
| Verificação | 52 tabelas; contagens **idênticas** à referência; mesmos 2 escritórios; 144 políticas RLS |
| Tentativa PITR em `development` | Recusada (TTL) — documentado em §4 |
| Limpeza | branch de drill eliminado; restam apenas `development` e `production`; connection strings temporárias apagadas |

**Conclusão:** o mecanismo de restore PITR está validado de ponta a ponta no
branch sem TTL. Repetir o ensaio trimestralmente e após cada mudança de plano Neon.
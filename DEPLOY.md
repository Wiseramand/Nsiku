# NSIKU — Checklist de Deploy em Produção

Guia operacional para colocar a NSIKU em produção. Siga pela ordem. Os passos
marcados com **[UTILIZADOR]** dependem de contas, contratos ou chaves que só o
proprietário do serviço pode fornecer.

---

## 1. Pré-requisitos [UTILIZADOR]

| Item | Notas |
|---|---|
| Conta Vercel | **Pro recomendada** — o plano Hobby só permite 2 cron jobs, cada um 1×/dia (ver §7). |
| Projecto Neon de produção | Base de dados **nova e separada** da de desenvolvimento. Nunca reutilizar o branch de dev. |
| Domínio próprio | Ex.: `nsiku.co.ao` ou `app.nsiku.ao`. Apontar para a Vercel. |
| Resend + domínio verificado | Chave API e remetente (`EMAIL_FROM`) com SPF/DKIM verificados no domínio. Sem isto, verificação de e-mail e recuperação de palavra-passe não funcionam. |
| Contrato PayPay Angola | `PARTNER_ID`, `SALE_PRODUCT_CODE`, chave privada RSA e chave pública oficial do portal. Opcional no lançamento (pagamento manual por transferência já funciona). |
| Chave do gateway de IA | `AI_GATEWAY_API_KEY` para o NSIKU Intelligence. Opcional — sem chave, o módulo mostra erro controlado. |
| Sentry (opcional) | Monitorização de erros em produção. |
| Revisão dos textos legais | `app/termos/page.tsx` e `app/privacidade/page.tsx` usam o operador **"Code Design"** e o contacto **designcodem@gmail.com** — confirmar/ajustar antes de publicar. |

## 2. Base de dados de produção

1. Criar o projecto/branch Neon de produção. Anotar:
   - connection string **pooled** do owner (`neondb_owner`) → `MIGRATION_DATABASE_URL` (uso local, nunca na Vercel);
   - connection string **direct** → `DATABASE_URL_UNPOOLED` (uso local).
2. Num `.env.local` temporário a apontar para a BD de produção, aplicar as migrações:

   ```bash
   node scripts/apply-sql-migrations.mjs
   ```

   Aplica `0001`–`0022` por ordem e **salta automaticamente `0012_seed_development.sql`**
   (seed de desenvolvimento — dados fictícios que nunca devem ir para produção).
3. Criar a role de runtime e as políticas RLS:

   ```bash
   # Definir APP_ROLE_PASSWORD no .env.local (password forte, nova)
   node scripts/rls/rls-phase1-setup.mjs          # cria app_role (sem BYPASSRLS)
   node scripts/rls/rls-approle-runtime-apply.mjs # grants mínimos + políticas
   ```

4. Construir o `DATABASE_URL` de produção com `app_role` + endpoint **pooled**
   (`-pooler` no host). A aplicação recusa arrancar se `DATABASE_URL` apontar
   para uma role administrativa (guarda em `lib/db/index.ts`).
5. Validar o isolamento multitenant contra a BD de produção:

   ```bash
   pnpm vitest run __tests__/rls/isolation.test.ts
   ```

6. Semear apenas os planos comerciais (preços reais em Kz):

   ```bash
   node scripts/seed-plans.mjs
   ```

   **Não** correr `seed-dev.ts` nem inserir escritórios/utilizadores de teste.

## 3. Variáveis de ambiente na Vercel

| Variável | Valor | Obrigatória |
|---|---|---|
| `DATABASE_URL` | Neon pooled com **app_role** | Sim |
| `BETTER_AUTH_SECRET` | **Novo** segredo (`openssl rand -base64 32`) — nunca reutilizar o de dev | Sim |
| `BETTER_AUTH_URL` | `https://<o-seu-dominio>` | Sim |
| `CRON_SECRET` | **Novo** segredo (`openssl rand -base64 32`); a Vercel injeta o header Bearer nos crons | Sim |
| `BLOB_READ_WRITE_TOKEN` | Token do Blob store **privado** de produção (Vercel → Storage) | Sim |
| `RESEND_API_KEY` | Chave Resend de produção | Sim |
| `EMAIL_FROM` | Ex.: `NSIKU <noreply@o-seu-dominio>` (domínio verificado) | Sim |
| `AI_GATEWAY_API_KEY` / `AI_GATEWAY_BASE_URL` | Gateway de IA | Opcional |
| `PAYPAY_API_URL`, `PAYPAY_PARTNER_ID`, `PAYPAY_SALE_PRODUCT_CODE`, `PAYPAY_PRIVATE_KEY`, `PAYPAY_PUBLIC_KEY` | Portal PayPay | Opcional |

`MIGRATION_DATABASE_URL`, `DATABASE_URL_UNPOOLED` e `APP_ROLE_PASSWORD` ficam
**apenas no `.env.local` da máquina de operações** — nunca na Vercel.

## 4. Deploy

1. Ligar o repositório GitHub à Vercel (branch de produção, ex.: `main`).
2. Confirmar que o build passa (`pnpm build`) e que o domínio está associado.
3. No portal PayPay (API Setting), configurar a URL de notificação:
   `https://<o-seu-dominio>/api/payments/paypay/notify`
4. `@vercel/analytics` já está activo apenas em produção — nada a fazer.

## 5. Primeiro administrador da plataforma

1. Criar a conta normalmente em `https://<o-seu-dominio>/sign-up`.
2. Promover a administrador (na máquina de operações, com `.env.local` de produção):

   ```bash
   node scripts/promover-admin.mjs   # editar o e-mail no script antes de correr
   ```

   Em alternativa, inserir directamente em `nsiku_platform_admins`
   (`user_id`, `status='active'`, `granted_by`).
3. **Rodar todas as palavras-passe expostas durante o desenvolvimento**
   (incluindo a conta admin de teste) — foram partilhadas em sessões de trabalho.
4. Activar 2FA na conta de administrador: `/workspace/security` (TOTP + códigos
   de recuperação). Guardar os códigos de recuperação offline.
5. Entrar em `/sign-in-admin` e confirmar o acesso ao painel da plataforma.

## 6. E-mail transaccional

- Verificar o domínio no Resend (SPF + DKIM) antes do lançamento.
- Testar: registo de conta → e-mail de verificação; "esqueci a palavra-passe" → e-mail de recuperação.

## 7. Crons (vercel.json)

| Rota | Agendamento | Função |
|---|---|---|
| `/api/cron/subscriptions` | `0 5 * * *` (diário 05:00 UTC) | Expiração, tolerância de 7 dias e suspensão de subscrições |
| `/api/cron/internships` | `30 5 * * *` (diário 05:30 UTC) | Promoção/transição de estagiários |
| `/api/cron/reminders` | `0 6 * * *` (diário 06:00 UTC) | Lembretes de prazos e agenda |
| `/api/cron/client-reports` | `30 6 * * 1` (segunda 06:30 UTC) | Relatórios semanais ao cliente |

**Limitações do plano Hobby:** máximo 2 cron jobs, cada um apenas 1×/dia, e sem
agendamento semanal. Se ficar no Hobby:
- manter apenas `subscriptions` e `reminders` no `vercel.json`;
- **não** agendar `client-reports` diariamente — a rota não tem deduplicação e
  enviaria relatórios repetidos aos clientes;
- correr `internships` manualmente quando necessário.

Todas as rotas exigem `Authorization: Bearer <CRON_SECRET>` (401 sem o header).
Teste manual após o deploy:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<o-seu-dominio>/api/cron/subscriptions
# esperado: {"ok":true,...}
```

## 8. Smoke test pós-deploy (sequência)

1. Site institucional carrega com os planos e preços da BD; links Termos/Privacidade abrem.
2. `/contratar/essencial` → criar conta → escritório criado com trial de 14 dias.
3. Criar cliente + processo + documento; upload de anexo (quota do plano).
4. Convidar membro da equipa por link → aceitação → permissões correctas.
5. Fluxo de pagamento manual: gerar referência → submeter comprovativo →
   admin confirma em `/platform-admin` → subscrição activa.
6. Portal do cliente (plano Corporativo): login, documentos partilhados, mensagens.
7. 2FA: activar em `/workspace/security`, sair, entrar com TOTP e com código de recuperação.
8. Cron de subscrições responde `{"ok":true}` com Bearer e 401 sem.
9. Isolamento: uma conta de outro escritório não vê dados do primeiro (RLS).

## 9. Operação contínua

- **Backups:** seguir [BACKUP.md](BACKUP.md) — PITR Neon (validado por ensaio em
  2026-12-15) + exportação lógica; manter o branch de produção sem TTL.
- **Monitorização:** Sentry (opcional) + logs da Vercel; alertas de falha de cron.
- **Actualizações:** novas migrações via `scripts/apply-sql-migrations.mjs`
  (idempotente, salta as já aplicadas e o seed de dev).
- **Segurança:** rodar `BETTER_AUTH_SECRET`/`CRON_SECRET` se alguma vez expostos;
  manter dependências actualizadas (`pnpm audit`).
# Executar o NSIKU localmente

## O que existe no projecto

| Área | Rota |
|---|---|
| Site público | `/` |
| Autenticação | `/sign-in`, `/sign-up` |
| Convite de equipa | `/convite/[token]` |
| Materiais comerciais | `/materiais-comerciais` |
| Administração SaaS | `/platform-admin`, `/platform-admin/support` |
| Espaço de trabalho | `/workspace` e sub-rotas (20+) |
| Portal do cliente | `/portal` |

O acesso a `/platform-admin` exige uma entrada activa em `nsiku_platform_admins`. O acesso ao `/workspace` exige associação a um escritório; o acesso ao portal exige activação pelo escritório. A visibilidade na navegação não substitui as verificações de autorização no servidor.

## Requisitos

- Node.js 22 LTS ou superior (verificado com Node 24).
- Corepack e pnpm `12.3.4`.
- Uma base PostgreSQL de **desenvolvimento** isolada da produção — o projecto usa Neon/PostgreSQL. Use um branch Neon de desenvolvimento, nunca o branch de produção.

## Preparação

### 1. Dependências

```bash
corepack enable
corepack prepare pnpm@12.3.4 --activate
pnpm install --frozen-lockfile
```

### 2. Variáveis de ambiente

```bash
cp .env.example .env.local
```

Preencha `.env.local`:

| Variável | O que é |
|---|---|
| `DATABASE_URL` | URL com pooler do branch de desenvolvimento — **obrigatoriamente com a role restrita `app_role`** (sem `BYPASSRLS`); a aplicação recusa arrancar com roles administrativas |
| `DATABASE_URL_UNPOOLED` | URL directa (sem pooler, host sem `-pooler`) do mesmo branch, também com `app_role` |
| `MIGRATION_DATABASE_URL` | URL directa com role administrativa (`neondb_owner`) — usada **apenas** por drizzle-kit/migrações, nunca pelo runtime |
| `BETTER_AUTH_SECRET` | Segredo local: `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | `http://localhost:3000` |
| `BLOB_READ_WRITE_TOKEN` | Necessário para uploads de anexos (Vercel Blob) |
| `AI_GATEWAY_BASE_URL` | Necessário para NSIKU Intelligence (Neon AI Gateway) |
| `AI_GATEWAY_API_KEY` | Par da variável acima |
| `PAYPAY_API_URL` | Endereço da API PayPay AO (fornecido pela equipa comercial PayPay) |
| `PAYPAY_PARTNER_ID` | Partner ID da conta empresarial PayPay |
| `PAYPAY_SALE_PRODUCT_CODE` | Sale Product Code (fornecido após contrato) |
| `PAYPAY_PRIVATE_KEY` | Chave privada RSA 1024 bits (PKCS8) — a pública correspondente é enviada no portal PayPay |
| `PAYPAY_PUBLIC_KEY` | Chave pública oficial do PayPay — verifica as notificações de pagamento |

`BLOB_READ_WRITE_TOKEN` e as variáveis de AI Gateway são opcionais para testar as restantes áreas — sem elas, uploads e a funcionalidade de IA não funcionam, mas tudo o resto abre normalmente. Sem as variáveis `PAYPAY_*`, o checkout funciona apenas com transferência bancária manual.

### Pagamentos nacionais (PayPay AO)

O checkout (`/contratar/[planId]`) suporta Multicaixa Express e Referência Multicaixa via PayPay AO, além da transferência manual. Para activar:

1. Conta empresarial PayPay + contrato com a equipa comercial (fornece API URL, Partner ID e Sale Product Code). O canal **Multicaixa Express requer aprovação especial** da PayPay; a Referência exige montantes ≥ 1.000 Kz.
2. Gerar par RSA **1024 bits** (`openssl genrsa -out private.key 1024`), enviar a pública no portal (API Setting) e descarregar a pública oficial do PayPay.
3. Configurar no portal a URL de notificação assíncrona: `https://<dominio>/api/payments/paypay/notify` (em desenvolvimento local use um túnel, ex.: `ngrok http 3000`).
4. Preencher as variáveis `PAYPAY_*` em `.env.local`.

A confirmação é automática: a notificação assinada (ou a consulta `trade_query`) activa a subscrição sem intervenção manual.

> **Atenção:** o guard fail-closed em `lib/db/index.ts` termina o processo se `DATABASE_URL` usar uma role administrativa (`neondb_owner`, `postgres`, `cloud_admin`, `neon_superuser`) — essas roles têm `BYPASSRLS` e anulariam o isolamento multitenant. Se a password de `app_role` se perder, redefina-a ligando com `MIGRATION_DATABASE_URL`: `ALTER ROLE app_role WITH LOGIN PASSWORD '<nova>'`.

### CI (GitHub Actions)

O workflow `.github/workflows/ci.yml` corre typecheck + testes unitários em todos os pushes/PRs. O build de produção e a suite de isolamento RLS (`__tests__/rls/isolation.test.ts`, contra BD real) correm quando os secrets do repositório estiverem configurados:

| Secret | Valor |
|---|---|
| `NSIKU_DATABASE_URL` | Connection string `app_role` (pooler) de um branch de **desenvolvimento** |
| `NSIKU_BETTER_AUTH_SECRET` | Segredo válido para o build |

Testes locais: `pnpm test` (tudo, requer BD), `pnpm test:unit` (sem BD), `pnpm test:rls` (isolamento, requer BD).

### 3. Seed da base de dados

O projecto precisa de planos e de um contrato de serviço para o fluxo de criação de escritório funcionar. Execute o script de seed com o e-mail com que se vai registar:

```bash
pnpm seed dev@exemplo.ao
```

O que o seed faz:
- Insere os quatro planos NSIKU (Essencial, Profissional, Corporativo, Enterprise).
- Cria um contrato de serviço Profissional activo associado ao e-mail fornecido.
- Imprime as queries SQL para promover a conta a administrador da plataforma.

Se preferir SQL directo, aplique `lib/db/migrations/0012_seed_development.sql` na base de desenvolvimento — edite o e-mail antes de executar.

### 4. Iniciar a aplicação

```bash
pnpm dev
```

Abra `http://localhost:3000`.

### 5. Criar a conta e o escritório

1. Registe a conta em `/sign-up` com o **mesmo e-mail** que usou no seed.
2. Entre em `/workspace` — verá o formulário de criação do escritório.
3. Preencha o nome e o identificador e submeta.

Após criar o escritório, está automaticamente como administrador e pode convidar a equipa em `/workspace/members`.

### 6. Promover a conta a administrador da plataforma

Depois de registar a conta, execute estas queries na base de desenvolvimento (substitua `<user-id>`):

```sql
-- Obter o id:
SELECT id FROM public."user" WHERE lower(email) = 'dev@exemplo.ao';

-- Promover:
INSERT INTO public.nsiku_platform_admins (user_id, status, granted_by)
VALUES ('<user-id>', 'active', 'seed-script')
ON CONFLICT (user_id) DO UPDATE SET status = 'active';
```

Depois aceda a `/platform-admin`.

## Contas de teste adicionais

- Convide membros em `/workspace/members` e use contas distintas para testar cada papel (advogado, secretariado, administrativo, financeiro).
- Ative o portal do cliente em `/workspace/portal` e associe uma conta de teste verificada ao cliente correto.
- Não altere uma conta real para simular permissões.

## Limite actual das migrações

As migrações `0001`–`0011` cobrem o esquema completo do projecto. A migração `0012` contém apenas dados de seed para desenvolvimento. Se usar uma base vazia, aplique todas as migrações em sequência:

```bash
# Aplique cada ficheiro em lib/db/migrations/ por ordem, na sua ferramenta de SQL preferida.
# Depois execute o seed:
pnpm seed dev@exemplo.ao
```

Não copie dados de produção para desenvolvimento. Se precisar de dados existentes para testar, use um branch Neon criado a partir do branch de desenvolvimento com dados anonimizados.

## Verificação de tipos

Antes de partilhar alterações:

```bash
pnpm typecheck
```

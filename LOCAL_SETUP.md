# Executar o NSIKU localmente

## O que já existe no projeto

- **Site público:** `/`.
- **Autenticação:** `/sign-in` e `/sign-up`.
- **Administrador da plataforma SaaS:** `/platform-admin` e `/platform-admin/support`. O acesso depende de uma entrada ativa em `nsiku_platform_admins`; criar uma conta normal não concede esse privilégio.
- **Administrador e equipa do escritório:** `/workspace`, com permissões verificadas no servidor.
- **Papéis do escritório:** administrador, sócio-gerente, administrativo, secretariado, advogado associado, advogado estagiário e financeiro. As permissões vêm do RBAC do escritório.
- **Cliente:** `/portal`, após o escritório ativar o acesso para uma conta verificada; é diferente do painel interno `/workspace/portal`, usado para gerir acessos e partilhas.

As áreas existentes incluem tarefas/aprovações, clientes/processos, agenda, documentos/editor jurídico, financeiro, chat, suporte, faturação e onboarding. A visibilidade na navegação não substitui as verificações de autorização no servidor.

## Requisitos

- Node.js 22 LTS ou superior (o projeto foi verificado com Node 24).
- Corepack e pnpm `12.3.4` (versão indicada no `package.json`).
- Git.
- Uma base PostgreSQL de **desenvolvimento**, isolada da produção. O projeto usa Neon/PostgreSQL, Better Auth e Drizzle.

## Preparação

1. Obtenha o código do branch de trabalho `v0/fase-5-editor-juridico` pelo GitHub ou pelo fluxo Git da equipa.
2. Na pasta do projeto, ative Corepack e instale as dependências:

   ```bash
   corepack enable
   corepack prepare pnpm@12.3.4 --activate
   pnpm install --frozen-lockfile
   ```

3. Crie o arquivo local de ambiente:

   ```bash
   cp .env.example .env.local
   ```

   Se já usa a Vercel CLI ligada ao projeto, pode obter os valores do ambiente `development` com `vercel env pull .env.local --environment=development`. Faça isso apenas depois de confirmar que `DATABASE_URL` nesse ambiente aponta para uma base/branch de desenvolvimento, nunca para produção.

4. Preencha `DATABASE_URL` com a URL de uma base/branch de desenvolvimento. Não use a base de produção: o NSIKU grava registos durante onboarding, tarefas, documentos e outras operações. Antes de usar a role PostgreSQL da aplicação, confirme que ela não tem `BYPASSRLS`; a consulta de diagnóstico feita neste projeto retornou `neondb_owner` com esse privilégio, embora ainda não esteja confirmado que seja a role da aplicação. Não reutilize essa credencial como conexão de runtime até verificar isso. Gere um segredo local para `BETTER_AUTH_SECRET` e mantenha `BETTER_AUTH_URL=http://localhost:3000`:

   ```bash
   openssl rand -base64 32
   ```

   Cole o resultado apenas em `.env.local`. Esse arquivo está ignorado pelo Git. Nunca publique nem envie URLs de ligação, palavras-passe, chaves, cookies ou dumps com dados pessoais/jurídicos no chat.

5. Inicie a aplicação:

   ```bash
   pnpm dev
   ```

   Abra `http://localhost:3000`. O `DATABASE_URL` é lido pelo servidor Next.js; a aplicação e as ações de servidor correm localmente, enquanto o PostgreSQL pode ficar num branch Neon de desenvolvimento.

6. Para anexos, configure também `BLOB_READ_WRITE_TOKEN` com credenciais de desenvolvimento do Vercel Blob. Sem essa integração, as restantes áreas podem abrir, mas uploads e downloads de anexos não estarão operacionais. A análise jurídica usa Vercel AI Gateway; a chamada de IA depende da autenticação/configuração local desse serviço, mas não de uma chave de fornecedor colocada no código. O modo de pagamentos do painel SaaS está identificado na aplicação como desativado; não configure pagamentos reais para testes locais.

7. Antes de partilhar alterações, execute:

   ```bash
   pnpm typecheck
   ```

## Contas e perfis de teste

- Registe uma conta de desenvolvimento e conclua o onboarding do escritório.
- Crie/convide membros na gestão da equipa e atribua os papéis existentes. Use contas distintas para testar advogado, secretariado, administrativo e financeiro; não altere uma conta real para simular permissões.
- Ative o portal de cliente a partir da gestão de portal do escritório, associando uma conta de teste verificada ao cliente correto.
- O acesso de administrador SaaS deve ser concedido apenas por um administrador autorizado, em dados de desenvolvimento. Não existe acesso automático nem deve ser criado um bypass de autenticação para facilitar testes.

## Limite atual da base local

O branch Neon ligado foi inspecionado: contém 55 tabelas. O repositório contém as migrações SQL `0001` a `0006`, mas elas não cobrem todo o esquema atualmente usado (incluindo parte das tabelas SaaS e do portal). Por isso, **não inicialize uma base PostgreSQL vazia aplicando apenas esses seis arquivos**: isso não reproduz o projeto completo. O caminho seguro para começar é usar uma base/branch de desenvolvimento que já tenha o esquema correspondente, sem copiar dados de produção. A criação de um conjunto completo e versionado de migrações, com teste de aplicação e reversão, é uma etapa necessária antes de oferecer um modo totalmente offline/local com PostgreSQL vazio.

Se precisar de dados existentes para testar, use um branch de desenvolvimento isolado e dados anonimizados. Não envie um dump bruto com dados de clientes, processos, documentos, utilizadores, hashes de palavra-passe ou sessões.

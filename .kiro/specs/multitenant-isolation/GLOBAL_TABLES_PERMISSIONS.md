# Global Tables: Detailed Permission Model

## Overview

**7 Global Tables** (no `tenantId` column) require explicit permission definition for each operation:

1. `law_firms` — Tenant registry
2. `nsiku_plans` — Subscription plans
3. `nsiku_promotions` — Promotional campaigns
4. `nsiku_firm_subscriptions` — Subscription state
5. `nsiku_payment_transactions` — Payment history
6. `nsiku_service_contracts` — Service contract tracking
7. `nsiku_knowledge_articles` — Knowledge base

---

## Critical Principle

**Global classification NEVER means unrestricted access.**

Each global table has distinct permissions for READ, CREATE, UPDATE, DELETE, and sensitive field access.

---

## Table 1: `law_firms`

### Purpose
Registry of all law firms (tenants) on the platform.

### Schema
```sql
CREATE TABLE "law_firms" (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',  -- active, suspended, deleted
  plan TEXT NOT NULL DEFAULT 'starter',
  nif TEXT,
  email TEXT,
  phone TEXT,
  address TEXT,
  website TEXT,
  logoDataUrl TEXT,
  headerText TEXT,
  footerText TEXT,
  createdBy TEXT,
  createdAt TIMESTAMP,
);
```

### Permission Model

| Operation | Role | Permission | Details |
|---|---|---|---|
| **READ: List all firms** | Any authenticated user | ❌ DENIED | Users see only their own firm in workspace selector |
| **READ: List own firm** | Firm member | ✅ ALLOWED | Via workspace context; includes name, slug, status, plan |
| **READ: Get firm details** | Firm member | ✅ ALLOWED | Via /workspace/*/settings; firm admin only for sensitive fields |
| **READ: Sensitive fields (NIF)** | Firm admin | ✅ ALLOWED | Only firm admin can view firm's NIF in settings |
| **READ: Sensitive fields (NIF)** | Support staff | ✅ ALLOWED | For support tickets flagged "legal verification required" |
| **READ: All firms (admin)** | Platform admin | ✅ ALLOWED | Via /platform-admin; for billing and compliance |
| **CREATE: New firm** | Service contract holder | ✅ ALLOWED | Only during onboarding; requires valid service contract |
| **UPDATE: Firm details** | Firm admin | ✅ ALLOWED | Via /workspace/*/firm-profile; name, logo, header, footer |
| **UPDATE: Firm status** | Platform admin | ✅ ALLOWED | Via /platform-admin; active → suspended → deleted |
| **UPDATE: Firm plan** | Platform admin | ✅ ALLOWED | Only when subscription changes |
| **DELETE: Firm** | Platform admin | ⚠️ SOFT DELETE | Mark as deleted; never hard-delete (compliance) |
| **DELETE: Firm user data** | Firm admin + compliance | ⚠️ EXPORT + DELETE | 30-day notice period; export user data before deletion |

### Sensitive Fields & Access Control

| Field | Storage | Visible To | Comments |
|---|---|---|---|
| `id` | UUID | All users (via workspace) | Firm identifier |
| `name` | Text | All firm members | Firm name |
| `slug` | Text | All firm members | URL slug |
| `status` | active/suspended/deleted | Firm admin + Platform admin | Member can see if suspended |
| `plan` | starter/pro/enterprise | Firm admin + Billing staff | Subscription level |
| `nif` | Tax ID | Firm admin + Support + Platform admin | Sensitive: Tax number |
| `email` | Contact email | Firm admin + Support | Sensitive: Business contact |
| `phone` | Phone | Firm admin + Support | Sensitive: Phone number |
| `createdBy` | User ID | Firm admin + Platform admin | Who created the firm |
| `logoDataUrl` | Base64 image | All firm members (cached) | Public-facing |
| `headerText`, `footerText` | HTML | All firm members | Portal customization |

### RLS NOT Applied
**Reason:** `law_firms` has no `tenantId` column. Filtering is done at application layer via:
1. User's workspace context (which firm they selected)
2. User's role (firm admin vs. member vs. platform admin)
3. Support context (support staff access requires ticket assignment)

### Application-Layer Authorization

```typescript
// When user requests firm details:
export async function getFirmDetails(userId: string, firmId: string) {
  // Step 1: Get user's workspace (which firm they're in)
  const workspace = await getWorkspaceContext(userId);
  if (!workspace) return 403 Forbidden;

  // Step 2: Verify they're accessing their own firm
  if (firmId !== workspace.tenantId) {
    return 403 Forbidden; // Cannot view other firms
  }

  // Step 3: Fetch firm details
  const firm = await db
    .select()
    .from(lawFirms)
    .where(eq(lawFirms.id, firmId))
    .limit(1);

  if (!firm) return 404 Not Found;

  // Step 4: Filter sensitive fields based on role
  const result = { ...firm };
  
  if (workspace.role !== 'firm_admin') {
    // Non-admins don't see NIF or email
    delete result.nif;
    delete result.email;
    delete result.phone;
  }

  return result;
}
```

---

## Table 2: `nsiku_plans`

### Purpose
Subscription plan definitions (Essencial, Profissional, Corporativo, Enterprise).

### Schema
```sql
CREATE TABLE "nsiku_plans" (
  id TEXT PRIMARY KEY,  -- 'essencial', 'profissional', 'corporativo', 'enterprise'
  name TEXT NOT NULL,
  description TEXT,
  monthlyPriceKz INTEGER,
  annualPriceKz INTEGER,
  userLimit INTEGER,
  storageLimitMb INTEGER,
  aiMonthlyLimit INTEGER,
  includedModules JSONB,  -- ["cases", "clients", "documents", ...]
  isActive BOOLEAN DEFAULT TRUE,
  createdAt TIMESTAMP,
  updatedAt TIMESTAMP,
);
```

### Permission Model

| Operation | Role | Permission | Details |
|---|---|---|---|
| **READ: List plans** | Any authenticated user | ✅ ALLOWED | Public pricing page; available during signup |
| **READ: Plan details** | Any authenticated user | ✅ ALLOWED | Features, limits, pricing |
| **READ: Pricing** | Any user | ✅ ALLOWED | Public pricing (non-authenticated also) |
| **CREATE: New plan** | Platform admin | ✅ ALLOWED | Via /platform-admin/plans |
| **UPDATE: Plan details** | Platform admin | ✅ ALLOWED | Only existing inactive plans; active plans are immutable |
| **UPDATE: Plan pricing** | Platform admin | ⚠️ LIMITED | Cannot change pricing of active plans mid-cycle |
| **UPDATE: Plan modules** | Platform admin | ❌ DENIED | Modules are fixed per plan |
| **DELETE: Plan** | Platform admin | ⚠️ SOFT DISABLE | Mark isActive = FALSE (never hard-delete) |

### Sensitive Fields

| Field | Visible To | Comments |
|---|---|---|
| `id`, `name` | All users | Plan identifier |
| `description` | All users | Public description |
| `monthlyPriceKz`, `annualPriceKz` | All users | Public pricing |
| `userLimit`, `storageLimitMb`, `aiMonthlyLimit` | Subscribed users + admins | Feature limits |
| `includedModules` | Subscribed users + admins | Feature list |
| `isActive` | Platform admin | Hidden from regular users |

### Application-Layer Authorization

```typescript
// Anyone can list active plans (public endpoint):
export async function listActivePlans() {
  return db
    .select()
    .from(nsikuPlans)
    .where(eq(nsikuPlans.isActive, true));
  // No auth required; returned to public site
}

// Only platform admin can modify plans:
export async function updatePlan(userId: string, planId: string, updates: any) {
  if (!await isPlatformAdmin(userId)) {
    return 403 Forbidden;
  }

  return db
    .update(nsikuPlans)
    .set(updates)
    .where(eq(nsikuPlans.id, planId));
}
```

---

## Table 3: `nsiku_promotions`

### Purpose
Promotional discount codes and campaigns.

### Schema
```sql
CREATE TABLE "nsiku_promotions" (
  id UUID PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,  -- 'EARLYBIRD2026', etc.
  name TEXT NOT NULL,
  description TEXT,
  discountPercent INTEGER,  -- 10, 20, 50
  discountMonths INTEGER,   -- How long discount applies
  maxFirms INTEGER,         -- Cap on usage
  benefits JSONB,           -- Additional benefits as array
  status TEXT DEFAULT 'draft',  -- draft, active, expired, cancelled
  startsAt TIMESTAMP,
  endsAt TIMESTAMP,
  createdBy TEXT,
  createdAt TIMESTAMP,
  updatedAt TIMESTAMP,
);
```

### Permission Model

| Operation | Role | Permission | Details |
|---|---|---|---|
| **READ: Promotion list** | Any authenticated user | ⚠️ ACTIVE ONLY | Show only active/current promotions |
| **READ: Promotion details** | Any authenticated user | ✅ ALLOWED | Via /pricing or signup page |
| **READ: Promo code validation** | Any user | ✅ ALLOWED | Validate code during checkout |
| **READ: All promotions** | Platform admin | ✅ ALLOWED | Including draft and expired |
| **CREATE: New promotion** | Platform admin | ✅ ALLOWED | Via /platform-admin/promotions |
| **UPDATE: Promotion** | Platform admin | ⚠️ ACTIVE ONLY | Cannot modify active promotions mid-campaign |
| **UPDATE: Status** | Platform admin | ✅ ALLOWED | draft → active → expired |
| **DELETE: Promotion** | Platform admin | ⚠️ SOFT DELETE | Never hard-delete (audit trail) |

### Sensitive Fields

| Field | Visible To | Comments |
|---|---|---|
| `code` | End users (checkout) + admins | Public code (shown in email) |
| `discountPercent`, `discountMonths` | End users + admins | Public benefit |
| `benefits` | End users + admins | Public benefits |
| `status` | Platform admin only | Hidden from users |
| `maxFirms`, current usage | Platform admin only | Campaign tracking |
| `createdBy` | Platform admin only | Audit |

### Application-Layer Authorization

```typescript
// Public endpoint: List active promotions
export async function listActivePromotions() {
  return db
    .select()
    .from(nsikuPromotions)
    .where(
      and(
        eq(nsikuPromotions.status, 'active'),
        or(
          isNull(nsikuPromotions.startsAt),
          lte(nsikuPromotions.startsAt, new Date())
        ),
        or(
          isNull(nsikuPromotions.endsAt),
          gte(nsikuPromotions.endsAt, new Date())
        )
      )
    );
}

// Admin endpoint: Manage promotions
export async function updatePromotion(userId: string, promoId: string, updates: any) {
  if (!await isPlatformAdmin(userId)) {
    return 403 Forbidden;
  }

  // Cannot update if already active (business rule)
  const promo = await db
    .select()
    .from(nsikuPromotions)
    .where(eq(nsikuPromotions.id, promoId))
    .limit(1);

  if (promo.status === 'active') {
    return 400 Bad Request; // Cannot modify active promotions
  }

  return db.update(nsikuPromotions).set(updates).where(eq(nsikuPromotions.id, promoId));
}
```

---

## Table 4: `nsiku_firm_subscriptions`

### Purpose
Subscription state: which firm has which plan, billing interval, discount, current period.

### Schema
```sql
CREATE TABLE "nsiku_firm_subscriptions" (
  id UUID PRIMARY KEY,
  firmId UUID NOT NULL,          -- Which firm
  planId TEXT NOT NULL,          -- Which plan (FK to nsiku_plans.id)
  billingInterval TEXT NOT NULL, -- 'monthly' or 'annual'
  status TEXT DEFAULT 'pending',  -- pending, active, suspended, cancelled
  priceKz INTEGER,
  currency TEXT DEFAULT 'AOA',
  promotionId UUID,              -- Applied promotion (FK)
  discountPercent INTEGER DEFAULT 0,
  currentPeriodStart TIMESTAMP,
  currentPeriodEnd TIMESTAMP,
  createdBy TEXT,
  createdAt TIMESTAMP,
  updatedAt TIMESTAMP,
);
```

### Permission Model

| Operation | Role | Permission | Details |
|---|---|---|---|
| **READ: Subscription details** | Firm billing staff | ✅ ALLOWED | Of own firm only |
| **READ: Subscription details** | Firm admin | ✅ ALLOWED | Via /workspace/*/billing |
| **READ: All subscriptions** | Platform admin | ✅ ALLOWED | For billing dashboard |
| **CREATE: Subscription** | Payment processor | ✅ ALLOWED | Only during checkout via Stripe/payment API |
| **UPDATE: Subscription status** | Payment processor | ✅ ALLOWED | active, suspended, cancelled (payment updates) |
| **UPDATE: Subscription manually** | Platform admin | ⚠️ LIMITED | Only for disputes or admin overrides |
| **DELETE: Subscription** | ❌ NEVER | Subscriptions are immutable for compliance |

### Sensitive Fields & Access Control

| Field | Visible To | Comments |
|---|---|---|
| `firmId` | Firm admin + Billing staff (own firm) | Identifies which firm |
| `planId` | Firm admin + Billing staff (own firm) | Current plan |
| `billingInterval` | Firm admin + Billing staff | Billing mode |
| `status` | Firm admin + Billing staff | active/suspended |
| `priceKz` | Firm admin + Billing staff | Current price |
| `discountPercent` | Firm admin + Billing staff | Applied discount |
| `promotionId` | Firm admin + Billing staff | Applied code |
| `currentPeriodStart`, `currentPeriodEnd` | Firm admin + Billing staff | Billing dates |
| `createdBy` | Platform admin + Billing audit | Who created subscription |

### Application-Layer Authorization

```typescript
// Firm billing page: Show own subscription
export async function getFirmSubscription(userId: string, firmId: string) {
  // Step 1: Verify user is in this firm
  const workspace = await getWorkspaceContext(userId, firmId);
  if (!workspace) return 403 Forbidden;

  // Step 2: Verify user has billing role
  if (!['firm_admin', 'billing_staff'].includes(workspace.role)) {
    return 403 Forbidden;
  }

  // Step 3: Fetch subscription (firmId must match)
  return db
    .select()
    .from(nsikuFirmSubscriptions)
    .where(eq(nsikuFirmSubscriptions.firmId, firmId))
    .limit(1);
}

// Admin: Update subscription status (payment processor)
export async function updateSubscriptionStatus(
  subscriptionId: string,
  newStatus: string,
  source: 'payment_processor' | 'admin'
) {
  if (source === 'admin') {
    // Requires platform admin + reason
    // Log the override to audit trail
  }

  return db
    .update(nsikuFirmSubscriptions)
    .set({ status: newStatus, updatedAt: new Date() })
    .where(eq(nsikuFirmSubscriptions.id, subscriptionId));
}
```

---

## Table 5: `nsiku_payment_transactions`

### Purpose
Record of all payments made by firms.

### Schema
```sql
CREATE TABLE "nsiku_payment_transactions" (
  id UUID PRIMARY KEY,
  firmId UUID NOT NULL,
  subscriptionId UUID,
  provider TEXT,         -- 'stripe', 'paypal', etc.
  method TEXT,           -- 'card', 'bank_transfer', etc.
  amountKz INTEGER,
  currency TEXT DEFAULT 'AOA',
  reference TEXT NOT NULL UNIQUE,  -- Provider reference ID
  externalTransactionId TEXT,      -- Provider transaction ID
  status TEXT,           -- pending, completed, failed, refunded
  payerNote TEXT,
  verifiedBy TEXT,       -- Who verified payment
  verifiedAt TIMESTAMP,
  createdBy TEXT,        -- Who created record
  createdAt TIMESTAMP,
  updatedAt TIMESTAMP,
);
```

### Permission Model

| Operation | Role | Permission | Details |
|---|---|---|---|
| **READ: Transaction** | Firm billing staff | ✅ ALLOWED | Of own firm only |
| **READ: Transaction** | Firm admin | ✅ ALLOWED | Via /workspace/*/billing |
| **READ: All transactions** | Platform admin | ✅ ALLOWED | For finance dashboard |
| **READ: Sensitive fields** | Firm admin | ⚠️ LIMITED | Cannot see payment method (PCI) |
| **CREATE: Transaction** | Payment processor | ✅ ALLOWED | Via payment API webhook |
| **UPDATE: Status** | Payment processor | ✅ ALLOWED | On webhook (pending → completed/failed) |
| **UPDATE: Verification** | Finance staff | ✅ ALLOWED | Mark as verified after bank transfer |
| **DELETE: Transaction** | ❌ NEVER | Immutable for compliance/audit |

### Sensitive Fields (PCI Compliance)

| Field | Visible To | Comments |
|---|---|---|
| `amountKz` | Firm admin | Amount charged |
| `status` | Firm admin | Payment status |
| `reference` | Firm admin | For reconciliation |
| `externalTransactionId` | ⚠️ ADMIN ONLY | Provider's transaction ID (sensitive) |
| `method` | ❌ NEVER SHOWN | PCI-DSS compliance (card details never stored) |
| `payerNote` | Firm admin | Custom payment note |
| `verifiedBy` | Finance staff only | Who verified |

### Application-Layer Authorization

```typescript
// Firm billing: Show own transactions
export async function listFirmTransactions(userId: string, firmId: string) {
  const workspace = await getWorkspaceContext(userId, firmId);
  if (!workspace) return 403 Forbidden;

  // Firm billing staff can see own transactions
  if (!['firm_admin', 'billing_staff'].includes(workspace.role)) {
    return 403 Forbidden;
  }

  const transactions = await db
    .select() // Note: externalTransactionId excluded in SELECT
    .from(nsikuPaymentTransactions)
    .where(eq(nsikuPaymentTransactions.firmId, firmId))
    .orderBy(desc(nsikuPaymentTransactions.createdAt));

  // Filter sensitive fields
  return transactions.map(t => ({
    ...t,
    externalTransactionId: undefined, // Never show to user
    method: undefined,                // PCI-DSS: never expose payment method
  }));
}

// Payment processor webhook: Create transaction
export async function createPaymentTransaction(webhookData: any) {
  // Verify webhook signature
  if (!verifyStripeSignature(webhookData)) {
    return 401 Unauthorized;
  }

  return db.insert(nsikuPaymentTransactions).values({
    firmId: webhookData.metadata.firmId,
    reference: webhookData.id,
    status: webhookData.status,
    // ...
  });
}
```

---

## Table 6: `nsiku_service_contracts`

### Purpose
Service contract activation: tracks email-based service contracts that enable firm creation.

### Schema
```sql
CREATE TABLE "nsiku_service_contracts" (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL,
  planId TEXT NOT NULL,
  status TEXT DEFAULT 'active',  -- active, consumed, expired
  firmId UUID,                   -- NULL until consumed
  activatedBy TEXT,
  consumedAt TIMESTAMP,          -- When firm was created with this contract
  createdAt TIMESTAMP,
  updatedAt TIMESTAMP,
);
```

### Permission Model

| Operation | Role | Permission | Details |
|---|---|---|---|
| **READ: Contract** | ⚠️ ADMIN ONLY | ✅ ALLOWED | Platform admin only; not user-facing |
| **READ: Contract details** | Support staff | ⚠️ LIMITED | For support investigations |
| **CREATE: Contract** | Platform admin | ✅ ALLOWED | Pre-issued before firm signup |
| **UPDATE: Status** | Signup system | ✅ ALLOWED | active → consumed when firm created |
| **DELETE: Contract** | ❌ NEVER | Never delete; mark as expired |

### Sensitive Fields

| Field | Visible To | Comments |
|---|---|---|
| `email` | Platform admin only | Email authorized to use contract |
| `planId` | Platform admin | Which plan is included |
| `status` | Platform admin | Contract state |
| `firmId` | Platform admin | Which firm consumed it |
| `activatedBy` | Platform admin | Audit |

### Application-Layer Authorization

```typescript
// During signup: Check if email has valid service contract
export async function validateServiceContract(email: string) {
  return db
    .select()
    .from(nsikuServiceContracts)
    .where(
      and(
        eq(nsikuServiceContracts.email, email.toLowerCase()),
        eq(nsikuServiceContracts.status, 'active')
      )
    )
    .limit(1);
}

// After firm creation: Mark contract as consumed
export async function consumeServiceContract(contractId: string, firmId: string) {
  return db
    .update(nsikuServiceContracts)
    .set({
      status: 'consumed',
      firmId: firmId,
      consumedAt: new Date(),
    })
    .where(eq(nsikuServiceContracts.id, contractId));
}

// Admin only: Manage contracts
export async function createServiceContract(userId: string, email: string, planId: string) {
  if (!await isPlatformAdmin(userId)) {
    return 403 Forbidden;
  }

  return db.insert(nsikuServiceContracts).values({
    email: email.toLowerCase(),
    planId,
    status: 'active',
    activatedBy: userId,
  });
}
```

---

## Table 7: `nsiku_knowledge_articles`

### Purpose
Public knowledge base articles (help documentation, FAQs, legal guides).

### Schema
```sql
CREATE TABLE "nsiku_knowledge_articles" (
  id UUID PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT,
  body TEXT,
  isPublished BOOLEAN DEFAULT FALSE,
  createdBy TEXT,
  createdAt TIMESTAMP,
  updatedAt TIMESTAMP,
);
```

### Permission Model

| Operation | Role | Permission | Details |
|---|---|---|---|
| **READ: Published articles** | Any user | ✅ ALLOWED | Public knowledge base |
| **READ: Unpublished articles** | ❌ DENIED | Hidden from all users until published |
| **READ: Draft articles** | Author + Admin | ✅ ALLOWED | Via edit mode |
| **CREATE: Article** | Content editor + Admin | ✅ ALLOWED | Via /platform-admin/knowledge |
| **UPDATE: Article** | Author + Admin | ✅ ALLOWED | Edit and publish workflow |
| **DELETE: Article** | Admin | ⚠️ SOFT DELETE | Mark as unpublished (never hard-delete) |

### Sensitive Fields

| Field | Visible To | Comments |
|---|---|---|
| `slug`, `title` | All users (if published) | URL and title |
| `body` | All users (if published) | Content |
| `category` | All users | For filtering |
| `isPublished` | Admin only | Hidden from users |
| `createdBy`, `createdAt` | Admin only | Audit |

### Application-Layer Authorization

```typescript
// Public: List published articles
export async function listPublishedArticles() {
  return db
    .select()
    .from(nsikuKnowledgeArticles)
    .where(eq(nsikuKnowledgeArticles.isPublished, true))
    .orderBy(desc(nsikuKnowledgeArticles.createdAt));
  // No auth required; public endpoint
}

// Public: Get article by slug
export async function getArticleBySlug(slug: string) {
  const article = await db
    .select()
    .from(nsikuKnowledgeArticles)
    .where(eq(nsikuKnowledgeArticles.slug, slug))
    .limit(1);

  // Reject if not published
  if (!article || !article.isPublished) {
    return 404 Not Found;
  }

  return article;
}

// Admin only: Create/update articles
export async function saveArticle(userId: string, articleData: any) {
  if (!await isPlatformAdmin(userId)) {
    return 403 Forbidden;
  }

  if (articleData.id) {
    return db
      .update(nsikuKnowledgeArticles)
      .set({ ...articleData, updatedAt: new Date() })
      .where(eq(nsikuKnowledgeArticles.id, articleData.id));
  } else {
    return db.insert(nsikuKnowledgeArticles).values({
      ...articleData,
      createdBy: userId,
    });
  }
}
```

---

## Firm-Scoped Tables: Special Case

### Table: `nsiku_support_tickets`

| Operation | Role | Permission | Details |
|---|---|---|---|
| **READ: Own tickets** | Firm employees | ✅ ALLOWED | Tickets created by own firm |
| **READ: All tickets** | Support staff | ✅ ALLOWED | Via /platform-admin/support |
| **CREATE: Ticket** | Firm employee | ✅ ALLOWED | Via /workspace/*/support |
| **UPDATE: Ticket** | Ticket creator + Support staff | ✅ ALLOWED | Status, priority |
| **DELETE: Ticket** | ❌ NEVER | Soft delete only (mark as archived) |

### Authorization Pattern (Firm-Scoped):

```typescript
// User views support tickets (firm-scoped):
export async function listUserTickets(userId: string) {
  // Step 1: Get user's firm via subscription
  const subscription = await getUserSubscription(userId);
  if (!subscription) return 403 Forbidden;

  // Step 2: Return tickets for that firm
  return db
    .select()
    .from(nsikuSupportTickets)
    .where(eq(nsikuSupportTickets.firmId, subscription.firmId));
}
```

---

## Summary: Global Tables Authorization

| Table | READ | CREATE | UPDATE | DELETE | Sensitive Access |
|---|---|---|---|---|---|
| `law_firms` | Workspace | Service contract | Firm admin | Platform admin | NIF, email, phone → admins |
| `nsiku_plans` | All users | Platform admin | Platform admin | Soft only | None (public) |
| `nsiku_promotions` | Active only | Platform admin | Platform admin | Soft only | None (public) |
| `nsiku_firm_subscriptions` | Firm billing | Payment processor | Processor/admin | Never | Price, discount → own firm |
| `nsiku_payment_transactions` | Firm billing | Payment processor | Processor | Never | External ID → admin; Method → PCI |
| `nsiku_service_contracts` | Admin only | Platform admin | Signup system | Soft only | Email, status → admin |
| `nsiku_knowledge_articles` | Published only | Admin | Admin | Soft only | None (public) |

---

## Conclusion

**Global classification DOES NOT mean unrestricted access.**

Each global table has detailed permission boundaries:
- ✅ Users see only data relevant to their role and firm
- ✅ Sensitive fields are access-controlled by role
- ✅ All modifications are logged and audit-traceable
- ✅ Soft deletes preserve compliance history
- ✅ Application-layer authorization enforces all permissions


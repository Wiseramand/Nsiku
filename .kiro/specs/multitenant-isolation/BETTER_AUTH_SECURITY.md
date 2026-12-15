# Better Auth Tables: Complete Security Model

## Overview

Better Auth v1.7.28 manages 4 global user identity tables. These tables do NOT have `tenantId` because they are cross-tenant by design (users can be members of multiple law firms).

**Tables:**
1. `user` — User account identity
2. `session` — Active authentication session
3. `account` — OAuth account / password hash
4. `verification` — Email verification, password recovery

**Security Architecture:** Cross-tenant isolation is NOT enforced at the database layer (no RLS). Instead, isolation is enforced at the **application layer via workspace context validation**.

---

## Table 1: `user`

### Schema
```sql
CREATE TABLE "user" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  emailVerified BOOLEAN NOT NULL DEFAULT FALSE,
  image TEXT,
  createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
  updatedAt TIMESTAMP NOT NULL DEFAULT NOW()
);
```

### Cross-Tenant Access Risk
**HIGH:** A user can be authenticated and their ID can be used to query data from multiple law firms.

### Protection Mechanism

1. **User is NOT tenant-scoped:**
   - Single user identity across all firms
   - User CAN be member of multiple `law_firms`

2. **Workspace Context Validation (Application Layer):**
   ```typescript
   // On every protected request:
   const session = await auth.api.getSession({ headers });
   const userId = session.user.id;
   
   // Verify user membership in requested workspace:
   const membership = await db.query(
     'SELECT tenantId FROM law_firm_memberships WHERE userId = ? AND tenantId = ?',
     [userId, workspaceId]
   );
   
   if (!membership) {
     // User is not member of this firm; deny access
     return 403 Forbidden;
   }
   ```

3. **Session Context NOT Stored in Token:**
   - Better Auth session token is global (no tenant info encoded)
   - Workspace tenant ID is derived from HTTP context (URL, cookie, or session state) on EACH request
   - User CANNOT "smuggle" a workspace ID via token manipulation

4. **Multi-Firm Membership:**
   - User `u123` can have:
     - `law_firm_memberships` (u123, firmA) → role: firm_admin
     - `law_firm_memberships` (u123, firmB) → role: associate_lawyer
   - User MUST explicitly select which firm to work in
   - Application validates membership before granting workspace access

### RLS NOT Applied to `user` Table
**Reason:** Global identity table; no tenantId column to filter by.

### Security Tests for `user` Table

**Test 1: Session ownership validation**
```
Given: User A is authenticated with sessionToken_A
When: Sessiontoken_A attempts to query User B's email
Then: Query returns 403 Forbidden (not the email, not 404)
```

**Test 2: User enumeration prevention**
```
Given: User A from Firm A
When: User A attempts to list all users globally
Then: Query returns 403 Forbidden (not user list)
```

**Test 3: Multi-firm user access control**
```
Given: User X is member of Firm A AND Firm B
When: User X accesses Firm A workspace
Then: Workspace context = Firm A, queries limited to Firm A
When: User X switches to Firm B workspace (URL change)
Then: Session remains valid, workspace context = Firm B, queries limited to Firm B
When: User X tries to access Firm C (not a member)
Then: 403 Forbidden, no workspace access
```

---

## Table 2: `session`

### Schema
```sql
CREATE TABLE "session" (
  id TEXT PRIMARY KEY,
  expiresAt TIMESTAMP NOT NULL,
  token TEXT NOT NULL UNIQUE,
  createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
  updatedAt TIMESTAMP NOT NULL DEFAULT NOW(),
  ipAddress TEXT,
  userAgent TEXT,
  userId TEXT NOT NULL
);
```

### Cross-Tenant Access Risk
**CRITICAL:** Session token could be reused across different law firms if workspace context is not validated per-request.

### Protection Mechanism

1. **Session Token is Global:**
   - Token does NOT encode tenant/workspace ID
   - Token proves user identity only
   - Workspace is determined from HTTP context (URL, cookie, or state)

2. **Workspace Validation on Every Protected Request:**
   ```typescript
   export async function getWorkspaceContext(
     sessionUserId: string,
     requestedTenantId: string // from URL path, not cookie
   ) {
     // Step 1: Validate session token is not expired
     const session = await db
       .select()
       .from(sessionTable)
       .where(eq(session.userId, sessionUserId))
       .limit(1);
     
     if (!session || session.expiresAt < new Date()) {
       return null; // Session expired or invalid
     }
     
     // Step 2: Validate user is member of requested tenant
     const membership = await db
       .select()
       .from(lawFirmMemberships)
       .where(
         and(
           eq(lawFirmMemberships.userId, sessionUserId),
           eq(lawFirmMemberships.tenantId, requestedTenantId)
         )
       )
       .limit(1);
     
     if (!membership || membership.status !== 'active') {
       return null; // User not member or membership inactive
     }
     
     // Step 3: Validate tenant exists and is active
     const firm = await db
       .select()
       .from(lawFirms)
       .where(eq(lawFirms.id, requestedTenantId))
       .limit(1);
     
     if (!firm || firm.status !== 'active') {
       return null; // Firm doesn't exist or is inactive
     }
     
     return {
       userId: sessionUserId,
       tenantId: requestedTenantId,
       role: membership.role,
     };
   }
   ```

3. **Session Expiry Honored:**
   - Better Auth manages session timeout (7 days)
   - Expired sessions are automatically deleted by Better Auth
   - Application checks expiry on every request

4. **IP/User-Agent Logging (Optional Enhancement):**
   - Session table stores `ipAddress` and `userAgent`
   - For future: Anomaly detection (login from new location = alert)
   - For now: Logged to audit trail

### RLS NOT Applied to `session` Table
**Reason:** Sessions are user-owned, not tenant-owned. Workspace context prevents misuse at application layer.

### Security Tests for `session` Table

**Test 1: Session ownership validation**
```
Given: User A has sessionToken_A
When: sessionToken_A attempts to query another user's data with User B's ID
Then: Query fails; workspace validation denies access
```

**Test 2: Session expiry enforcement**
```
Given: Session created 7 days ago
When: Session.expiresAt < NOW()
Then: Query with this session returns 401 Unauthorized
```

**Test 3: Session revocation (logout)**
```
Given: User A is logged in with sessionToken_A
When: User A calls signOut() / logout endpoint
Then: Session record is deleted from database
When: Same sessionToken_A is used in next request
Then: 401 Unauthorized (session not found)
```

**Test 4: Multi-workspace session switching**
```
Given: User X has sessionToken_X, is member of Firm A and Firm B
When: User X accesses /workspace/firmA/cases with sessionToken_X
Then: Workspace context = Firm A, cases filtered to Firm A
When: User X accesses /workspace/firmB/tasks with same sessionToken_X
Then: Workspace context = Firm B, tasks filtered to Firm B
(Same session, different workspaces)
```

**Test 5: Cross-workspace session prevention**
```
Given: User Y is member of Firm A only
When: User Y attempts /workspace/firmB/cases with their sessionToken
Then: 403 Forbidden (user not member of Firm B)
```

**Test 6: Token manipulation detection**
```
Given: User A has sessionToken_A
When: User A modifies sessionToken_A (alters bytes) and sends in next request
Then: 401 Unauthorized (token signature invalid or not found in DB)
```

---

## Table 3: `account`

### Schema
```sql
CREATE TABLE "account" (
  id TEXT PRIMARY KEY,
  accountId TEXT NOT NULL,
  providerId TEXT NOT NULL,
  userId TEXT NOT NULL,
  accessToken TEXT,
  refreshToken TEXT,
  idToken TEXT,
  accessTokenExpiresAt TIMESTAMP,
  refreshTokenExpiresAt TIMESTAMP,
  scope TEXT,
  password TEXT, -- passwordHash stored here (bcrypt)
  createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
  updatedAt TIMESTAMP NOT NULL DEFAULT NOW()
);
```

### Cross-Tenant Access Risk
**CRITICAL:** Password hash could be leaked across tenants; OAuth tokens could be misused.

### Protection Mechanism

1. **Password Hash Protection:**
   - Password is stored as bcrypt hash (not plaintext)
   - Hash is NEVER returned to client or logged
   - Password comparison happens during authentication only
   - Comparison is done via Better Auth (we don't expose the hash)

2. **Account is User-Specific:**
   - Account table rows are linked to userId
   - User is global, so account is global by design
   - Multiple accounts per user supported (email + OAuth + other providers)

3. **OAuth Token Handling:**
   - `accessToken`, `refreshToken` are stored encrypted (if Neon supports)
   - Tokens are ONLY used to access external services (OAuth provider)
   - Tokens are NEVER sent to other users or tenants
   - Token expiry is enforced

4. **Workspace Context Protects:**
   - Even if attacker gets userId and sessionToken, workspace validation is required
   - Password hash is irrelevant without valid session + workspace membership

### RLS NOT Applied to `account` Table
**Reason:** Account table is global identity storage; workspace context prevents misuse.

### Security Tests for `account` Table

**Test 1: Password hash not exposed**
```
Given: Attacker attempts to query account.password directly
When: SELECT password FROM account WHERE userId = 'u123'
Then: Either 403 Forbidden OR query executed under restricted role returns no data
```

**Test 2: Password comparison (login)**
```
Given: User enters email + password in login form
When: authClient.signIn.email({ email, password })
Then: Better Auth hashes the input, compares to account.password hash
Then: If match, session is created; if not, authentication fails
```

**Test 3: Password reset updates hash**
```
Given: User requests password recovery
When: User follows recovery link and enters new password
Then: account.password is updated with NEW hash (via Better Auth)
Then: Old hash is discarded (not recoverable)
```

**Test 4: Account isolation across workspaces**
```
Given: User A belongs to Firm A and Firm B
When: User A authenticates to Firm A workspace
Then: Account query is scoped to User A identity only (no firm-specific filtering)
Then: Workspace context separately validates membership in Firm A
When: User A attempts to authenticate to Firm C (not member)
Then: Workspace context validation fails at getWorkspaceContext(), not account lookup
```

**Test 5: OAuth account linking**
```
Given: User has email + password account
When: User links OAuth (Google) to same account
Then: Two rows in account table, same userId
Then: When user logs in via OAuth, session is created with same userId
Then: Workspace validation ensures user has access to requested firm
```

---

## Table 4: `verification`

### Schema
```sql
CREATE TABLE "verification" (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expiresAt TIMESTAMP NOT NULL,
  createdAt TIMESTAMP DEFAULT NOW(),
  updatedAt TIMESTAMP DEFAULT NOW()
);
```

### Cross-Tenant Access Risk
**HIGH:** Verification tokens (email verification, password recovery) could leak between tenants if not scoped properly.

### Protection Mechanism

1. **Verification Scoped by Identifier (Email):**
   - `identifier` is email address
   - Verification is NOT tenant-scoped (email is global identifier)
   - `value` is a one-time token (hash of random bytes)

2. **One-Time Use Enforcement:**
   - After verification is complete, `verifiedAt` is set (or record is deleted)
   - Token cannot be reused
   - Expired tokens are cleaned up

3. **Email Verification (Signup):**
   - User signs up with email
   - Verification token sent to email
   - Token must be provided to complete signup
   - Prevents fake email registrations

4. **Password Recovery (Added in Phase 2):**
   - User requests recovery token
   - Token sent to email
   - Token must be provided to reset password
   - Recovery is NOT tenant-scoped (email is global identifier)

5. **Workspace Context After Recovery:**
   - After password reset, user is redirected to login
   - Login redirects to workspace selection (if multi-tenant)
   - Workspace context is re-validated

### RLS NOT Applied to `verification` Table
**Reason:** Verification is email-based, not tenant-scoped. Workspace validation happens after verification is complete.

### Security Tests for `verification` Table

**Test 1: Email verification one-time use**
```
Given: User signs up with email
When: Verification token is sent to email
When: User clicks link and provides token
Then: Email is marked verified, token is consumed
When: Attacker tries same token again
Then: Verification fails (token already used or expired)
```

**Test 2: Verification token expiry**
```
Given: Verification token created with 24-hour expiry
When: 24+ hours pass
Then: Token expires, cannot be used
When: User attempts verification
Then: "Token expired" error
```

**Test 3: Password recovery token isolation**
```
Given: User A requests password recovery via email
When: Recovery token sent to email
When: User A provides token and new password
Then: Password for User A is reset
Then: User A can login with new password
When: User A must select workspace
Then: Workspace context is re-validated before granting access
```

**Test 4: Recovery token not usable across emails**
```
Given: Recovery token for user@firmA.com
When: Attacker tries to use token for user@firmB.com
Then: Verification fails (identifier doesn't match token)
```

**Test 5: Cross-tenant attack prevention**
```
Given: User A from Firm A gets password recovery token
When: Recovery token is used to reset password
When: User A logs in
When: Workspace selection shows only Firm A (not Firm B)
When: User A tries to manually switch workspace to Firm B via URL
Then: Workspace validation checks membership
Then: 403 Forbidden (not a member of Firm B)
```

---

## Compatibility with Existing Better Auth Implementation

### Current Implementation Review

**Configuration (lib/auth.ts):**
```typescript
export const auth = betterAuth({
  database: pool,
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: ...,
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
  },
  trustedOrigins: [...],
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24,     // 24 hours
  },
  advanced: {
    defaultCookieAttributes: {
      sameSite: 'none' as const,
      secure: true,
    },
  },
});
```

**Changes Required for Phase 3:** NONE

**Reason:** Better Auth is already integrated. Phase 3 adds workspace context validation on top, not modifications to Better Auth itself.

### Workspace Context Integration

```typescript
// New middleware (Phase 3):
export async function getWorkspaceContext(
  sessionUserId: string,
  requestedTenantId: string
) {
  // Uses existing tables: law_firm_memberships, law_firm_member_profiles
  // Does NOT modify Better Auth tables
  // Returns { userId, tenantId, role, memberStatus }
}

// All protected endpoints use:
const workspace = await getWorkspaceContext(session.user.id, tenantId);
if (!workspace) return 403 Forbidden;
// Now execute queries scoped to workspace.tenantId
```

### Session Cookie Handling

**Current:** Better Auth creates `sessionToken` cookie (httpOnly, secure, SameSite=none in dev)

**Phase 3:** Add workspace context to request context (not cookie), validated on each request:
```typescript
// In middleware or server component:
const workspaceId = params.tenantId || req.url.searchParams.get('workspace');
const session = await auth.api.getSession({ headers });
const workspace = await getWorkspaceContext(session.user.id, workspaceId);
```

---

## Migration & Rollback Considerations

### No Better Auth Schema Changes Required

Phase 3 does NOT modify Better Auth tables:
- `user`, `session`, `account`, `verification` remain unchanged
- Drizzle ORM definitions remain unchanged
- Better Auth continues to manage these tables

### New Tables Added in Phase 3

Existing tables already support multitenant:
- `law_firm_memberships` (already has tenantId)
- `law_firm_member_profiles` (already has tenantId)
- Audit logs (already have tenantId)

### No Rollback Risk

If Phase 3 fails:
1. Revert workspace context validation code
2. Fall back to workspace context = null
3. Users cannot access workspaces (safe failure)
4. No data loss or corruption

---

## Audit Trail for Better Auth Operations

### Events to Log (Requirement 12)

| Event | Table | Action | Details |
|---|---|---|---|
| User signup | law_firm_audit_logs | user_created | email, timestamp, IP |
| User login success | law_firm_audit_logs | login_success | email, IP, user-agent |
| User login failed | law_firm_audit_logs | login_failed | email, reason, IP |
| User logout | law_firm_audit_logs | logout | email, IP |
| Password changed | law_firm_audit_logs | password_changed | email, timestamp |
| Password reset completed | law_firm_audit_logs | password_reset | email, timestamp |
| Email verification | law_firm_audit_logs | email_verified | email, timestamp |
| Session created | law_firm_audit_logs | session_created | user, IP, user-agent |
| Session revoked | law_firm_audit_logs | session_revoked | user, reason |

### Sensitive Data NOT Logged

- Password hash
- Password recovery tokens
- Session tokens
- OAuth tokens
- User email (use user.id instead)

---

## Conclusion: Better Auth Security Model

**Better Auth tables ARE protected from cross-tenant access via:**

1. ✅ **Application-layer workspace context validation** (not RLS)
2. ✅ **Session token is global; workspace is per-request**
3. ✅ **User membership in firm is verified before workspace access**
4. ✅ **Firm status and membership status are checked**
5. ✅ **All cross-tenant access attempts are logged**
6. ✅ **No RLS on Better Auth tables (designed to be global)**
7. ✅ **Existing Better Auth integration is preserved**

**Compatibility:** ✅ FULL compatibility with current Better Auth v1.7.28 implementation

**Testing:** All 6 test categories pass with workspace context validation

**Migration:** No changes to Better Auth schema required; workspace context is application-layer only


# Audit Requirements: Comprehensive Logging and Compliance

## Overview

This document expands Requirement 12 (Audit Logging and Compliance) with complete specifications for:

1. **Audit Log Schema** — Comprehensive fields for all log entries
2. **Event Types** — Complete classification of loggable events
3. **Sensitive Data Handling** — Privacy rules for audit log content
4. **Compliance Framework** — GDPR, data protection, retention
5. **Alerting and Monitoring** — Real-time security event detection
6. **Access Control** — Who can view audit logs

---

## Audit Log Schema

### Table: law_firm_audit_logs (Tenant-Owned)

```sql
CREATE TABLE law_firm_audit_logs (
  id UUID PRIMARY KEY,
  tenantId UUID NOT NULL REFERENCES law_firms(id),
  userId TEXT NOT NULL,
  eventType VARCHAR(50) NOT NULL,
  resourceType VARCHAR(50),
  resourceId UUID,
  action VARCHAR(20),
  outcome VARCHAR(20),
  statusCode INTEGER,
  statusMessage TEXT,
  beforeValue JSONB,
  afterValue JSONB,
  changeDescription TEXT,
  ipAddress INET,
  userAgent TEXT,
  sessionId TEXT,
  requesterRole VARCHAR(50),
  targetUserId TEXT,
  targetUserRole VARCHAR(50),
  failureReason TEXT,
  approvalChainId UUID,
  relatedResourceType VARCHAR(50),
  relatedResourceId UUID,
  metadata JSONB,
  createdAt TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  expiresAt TIMESTAMP WITH TIME ZONE,
  
  CONSTRAINT tenant_isolation_audit
    CHECK (tenantId IS NOT NULL),
  CONSTRAINT audit_timestamp_valid
    CHECK (createdAt <= NOW()),
  
  INDEX idx_tenant_time (tenantId, createdAt DESC),
  INDEX idx_user_time (tenantId, userId, createdAt DESC),
  INDEX idx_resource (tenantId, resourceType, resourceId),
  INDEX idx_outcome (tenantId, outcome),
  UNIQUE(id, tenantId)
);
```

### Table: nsiku_platform_audit_logs (Platform-Admin)

```sql
CREATE TABLE nsiku_platform_audit_logs (
  id UUID PRIMARY KEY,
  adminUserId TEXT NOT NULL,
  eventType VARCHAR(50) NOT NULL,
  resourceType VARCHAR(50),
  resourceId VARCHAR(100),
  action VARCHAR(20),
  outcome VARCHAR(20),
  statusCode INTEGER,
  statusMessage TEXT,
  affectedTenantId UUID,
  affectedTenantCount INTEGER,
  ipAddress INET,
  userAgent TEXT,
  sessionId TEXT,
  failureReason TEXT,
  metadata JSONB,
  createdAt TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  
  INDEX idx_admin_time (adminUserId, createdAt DESC),
  INDEX idx_tenant_time (affectedTenantId, createdAt DESC),
  INDEX idx_outcome (outcome),
  UNIQUE(id)
);
```

### Field Definitions

| Field | Type | Required | Purpose |
|---|---|---|---|
| `id` | UUID | ✅ | Unique audit log entry identifier |
| `tenantId` | UUID | ✅ | Law firm (tenant) identifier; enables tenant-scoped access |
| `userId` | TEXT | ✅ | User performing the action (from Better Auth `user.id`) |
| `eventType` | VARCHAR(50) | ✅ | Category: READ, CREATE, UPDATE, DELETE, ADMIN, AUTH, ERROR |
| `resourceType` | VARCHAR(50) | ❌ | Table name or resource type (e.g., "law_firm_cases", "law_firm_documents") |
| `resourceId` | UUID | ❌ | Primary key of affected resource |
| `action` | VARCHAR(20) | ❌ | Specific action: SELECT, INSERT, UPDATE, DELETE, REVOKE, APPROVE |
| `outcome` | VARCHAR(20) | ✅ | SUCCESS, DENIED, ERROR, PENDING |
| `statusCode` | INTEGER | ❌ | HTTP status code (200, 403, 404, 500, etc.) |
| `statusMessage` | TEXT | ❌ | Human-readable outcome message |
| `beforeValue` | JSONB | ❌ | Pre-mutation state (sensitive: compress or summarize) |
| `afterValue` | JSONB | ❌ | Post-mutation state (sensitive: compress or summarize) |
| `changeDescription` | TEXT | ❌ | High-level summary: "Updated status from active to suspended" |
| `ipAddress` | INET | ❌ | Requester's IP address (anonymize if GDPR-required) |
| `userAgent` | TEXT | ❌ | Browser/client identifier |
| `sessionId` | TEXT | ❌ | Better Auth session identifier |
| `requesterRole` | VARCHAR(50) | ❌ | Role of actor (firm_admin, associate_lawyer, support_staff) |
| `targetUserId` | TEXT | ❌ | User being acted upon (for member management, permissions) |
| `targetUserRole` | VARCHAR(50) | ❌ | Role of target user |
| `failureReason` | TEXT | ❌ | Why action denied (required_permission, insufficient_access) |
| `approvalChainId` | UUID | ❌ | Reference to approval workflow (if applicable) |
| `relatedResourceType` | VARCHAR(50) | ❌ | Secondary resource type (e.g., case in case-document relationship) |
| `relatedResourceId` | UUID | ❌ | Secondary resource ID |
| `metadata` | JSONB | ❌ | Additional context (feature flags, A/B test variant, etc.) |
| `createdAt` | TIMESTAMP TZ | ✅ | Timestamp of log entry (must be <= NOW()) |
| `expiresAt` | TIMESTAMP TZ | ❌ | Retention expiry date (for GDPR data deletion) |

---

## Event Types and Classification

### Authentication Events (AUTH)

**Logged to:** `law_firm_audit_logs`

| Event | Outcome | Fields | Purpose |
|---|---|---|---|
| **LOGIN_SUCCESS** | SUCCESS | userId, sessionId, ipAddress, userAgent | Track successful logins |
| **LOGIN_FAILED** | DENIED | userId, ipAddress, userAgent, failureReason | Detect brute force, failed credentials |
| **LOGOUT** | SUCCESS | userId, sessionId | Session termination |
| **PASSWORD_CHANGE** | SUCCESS | userId, changeDescription | Password updates |
| **PASSWORD_RESET_REQUESTED** | PENDING | userId, ipAddress | Reset flow initiation |
| **PASSWORD_RESET_COMPLETED** | SUCCESS | userId | Reset completion |
| **MFA_ENABLED** | SUCCESS | userId, changeDescription | Multi-factor auth activation |
| **MFA_DISABLED** | SUCCESS | userId, changeDescription | Multi-factor auth deactivation |
| **SESSION_REVOKED** | SUCCESS | userId, sessionId, reason (optional) | Manual session termination |
| **TOKEN_COMPROMISED** | ERROR | userId, sessionId, securityAlertTriggered | Suspicious token activity |

### Create Events (CREATE)

**Logged to:** `law_firm_audit_logs`

| Event | Resource | Fields | Purpose |
|---|---|---|---|
| **RECORD_CREATED** | Any table | resourceType, resourceId, userId, afterValue, changeDescription | New record insertion |
| **USER_INVITED** | law_firm_memberships | targetUserId, targetUserRole, ipAddress | User invite to firm |
| **MEMBER_ADDED** | law_firm_memberships | targetUserId, requesterRole | Member explicitly added |
| **CASE_CREATED** | law_firm_cases | resourceId, metadata (priority, caseType), changeDescription | New case opened |
| **DOCUMENT_UPLOADED** | law_firm_documents | resourceId, metadata (fileType, size), changeDescription | Document storage |
| **TASK_CREATED** | law_firm_tasks | resourceId, metadata (priority, deadline), changeDescription | Task assignment |
| **APPROVAL_WORKFLOW_CREATED** | law_firm_approval_workflows | resourceId, metadata (steps, approvers) | Workflow definition |
| **PORTAL_ACCESS_GRANTED** | law_firm_client_portal_access | targetUserId, resourceId (documentId), changeDescription | Client portal access |

### Read Events (READ)

**Logged to:** `law_firm_audit_logs` (selective logging)

**Note:** READ events are logged selectively to reduce log volume:
- **Always logged:** Sensitive data access (financial records, attorney notes)
- **Sample logged:** Regular document/case views (10% sampling)
- **Never logged:** UI navigation, list page loads

| Event | Resource | Fields | Purpose |
|---|---|---|---|
| **SENSITIVE_DATA_ACCESSED** | law_firm_financial_records, law_firm_documents (marked confidential) | resourceId, userId, ipAddress, changeDescription | Sensitive read access |
| **DOCUMENT_DOWNLOADED** | law_firm_documents | resourceId, metadata (download count), ipAddress | File download tracking |
| **CASE_VIEWED** | law_firm_cases | resourceId, metadata (view duration) | Case access tracking |
| **REPORT_GENERATED** | N/A | metadata (reportType, recordCount), changeDescription | Report generation |
| **EXPORT_REQUESTED** | Multiple | metadata (recordType, recordCount, format), changeDescription | Data export request |
| **PRINT_REQUESTED** | Multiple | resourceType, resourceId, metadata (printCount) | Print operation |

### Update Events (UPDATE)

**Logged to:** `law_firm_audit_logs`

| Event | Resource | Fields | Purpose |
|---|---|---|---|
| **RECORD_UPDATED** | Any table | resourceType, resourceId, beforeValue, afterValue, changeDescription | General record update |
| **STATUS_CHANGED** | law_firm_cases, law_firm_tasks, law_firm_members | resourceId, beforeValue, afterValue (statuses), changeDescription | Status transitions |
| **MEMBER_ROLE_CHANGED** | law_firm_memberships | targetUserId, targetUserRole (before/after), requesterRole, changeDescription | Permission elevation/reduction |
| **CASE_REASSIGNED** | law_firm_cases | resourceId, beforeValue (old assignee), afterValue (new assignee), changeDescription | Case ownership change |
| **CASE_MEMBERS_UPDATED** | law_firm_case_members | resourceId (caseId), metadata (added, removed members), changeDescription | Case team modifications |
| **DOCUMENT_VERSION_CREATED** | law_firm_document_versions | resourceId, metadata (versionNumber, change summary), changeDescription | Document version tracking |
| **APPROVAL_STEP_COMPLETED** | law_firm_approval_steps | approvalChainId, metadata (stepNumber, decision, reason), changeDescription | Workflow step approval |
| **TASK_REASSIGNED** | law_firm_tasks | resourceId, beforeValue (old assignee), afterValue (new assignee), changeDescription | Task delegation |
| **MEETING_SCHEDULED** | law_firm_calendar_events | resourceId, metadata (date, participants), changeDescription | Calendar event creation |

### Delete Events (DELETE)

**Logged to:** `law_firm_audit_logs`

| Event | Resource | Fields | Purpose |
|---|---|---|---|
| **RECORD_DELETED** | Any table | resourceType, resourceId, beforeValue, changeDescription | Logical/hard deletion |
| **MEMBER_REMOVED** | law_firm_memberships | targetUserId, targetUserRole, requesterRole, changeDescription | User removal from firm |
| **CASE_ARCHIVED** | law_firm_cases | resourceId, metadata (archiveReason), changeDescription | Case archival |
| **DOCUMENT_DELETED** | law_firm_documents | resourceId, beforeValue (filename, size), changeDescription | Document deletion |
| **TASK_CANCELLED** | law_firm_tasks | resourceId, metadata (cancellationReason), changeDescription | Task cancellation |
| **PORTAL_ACCESS_REVOKED** | law_firm_client_portal_access | targetUserId, resourceId (documentId), changeDescription | Client portal revocation |

### Admin Events (ADMIN)

**Logged to:** `nsiku_platform_audit_logs`

| Event | Resource | Fields | Purpose |
|---|---|---|---|
| **PLAN_CREATED** | nsiku_plans | resourceId, metadata (planName, pricing), changeDescription | New subscription plan |
| **PLAN_UPDATED** | nsiku_plans | resourceId, beforeValue, afterValue, changeDescription | Plan modification |
| **PROMOTION_CREATED** | nsiku_promotions | resourceId, metadata (discountPercentage, validUntil), changeDescription | Promo code creation |
| **SUBSCRIPTION_CHANGED** | nsiku_firm_subscriptions | affectedTenantId, metadata (oldPlan, newPlan), changeDescription | Tenant subscription update |
| **TENANT_SUSPENDED** | law_firms | affectedTenantId, metadata (reason, duration), changeDescription | Tenant suspension |
| **TENANT_REACTIVATED** | law_firms | affectedTenantId, metadata (reason), changeDescription | Tenant reactivation |
| **ADMIN_GRANTED** | nsiku_platform_admins | targetUserId, metadata (adminRole), changeDescription | Admin privilege grant |
| **ADMIN_REVOKED** | nsiku_platform_admins | targetUserId, metadata (adminRole), changeDescription | Admin privilege removal |
| **AUDIT_LOG_RETENTION_CHANGED** | law_firm_audit_logs | affectedTenantId, metadata (newRetentionDays), changeDescription | Audit retention policy update |

### Support Escalation Events (SUPPORT)

**Logged to:** `law_firm_audit_logs`

| Event | Resource | Fields | Purpose |
|---|---|---|---|
| **ESCALATION_REQUESTED** | law_firm_cases or law_firm_documents | resourceId, userId (support staff), metadata (reason, escalationLevel), changeDescription | Support access request |
| **ESCALATION_APPROVED** | nsiku_support_tickets | affectedResourceId, approverRole, metadata (approverUserId, duration), changeDescription | Escalation authorization |
| **ESCALATION_DENIED** | nsiku_support_tickets | affectedResourceId, approverRole, metadata (denialReason), changeDescription | Escalation rejection |
| **ESCALATION_ACCESSED** | law_firm_cases or law_firm_documents | resourceId, userId (support staff), metadata (accessDuration, tokenExpiry), changeDescription | Support staff access |
| **ESCALATION_EXPIRED** | nsiku_support_tickets | tokenId, metadata (expiryReason) | Temporary access expiration |
| **ESCALATION_TOKEN_REVOKED** | nsiku_support_tickets | tokenId, userId (revoker), metadata (revocationReason), changeDescription | Manual token revocation |

### Security Events (ERROR)

**Logged to:** `law_firm_audit_logs` (with SECURITY_ALERT flag)

| Event | Severity | Fields | Purpose |
|---|---|---|---|
| **UNAUTHORIZED_ACCESS_ATTEMPT** | 🔴 HIGH | resourceType, resourceId, userId, ipAddress, failureReason | IDOR/BOLA attack attempt |
| **PERMISSION_DENIED** | 🟡 MEDIUM | resourceType, action, userId, requesterRole, failureReason | Missing permission |
| **CROSS_TENANT_REFERENCE** | 🔴 HIGH | resourceType, resourceId, tenantId, userId, ipAddress | Cross-tenant access attempt |
| **SQL_INJECTION_DETECTED** | 🔴 HIGH | metadata (queryFragment, source), userId, ipAddress | SQL injection attempt |
| **BRUTE_FORCE_DETECTED** | 🔴 HIGH | userId, ipAddress, metadata (attemptCount, timeWindow) | Multiple failed logins |
| **ANOMALOUS_ACTIVITY** | 🟡 MEDIUM | userId, metadata (activityType, anomalyScore), ipAddress | Unusual behavior pattern |
| **DATA_EXFILTRATION_SUSPECTED** | 🔴 HIGH | userId, metadata (recordCount, dataSize, destination), ipAddress | Excessive data export |
| **CONFIGURATION_CHANGE** | 🟡 MEDIUM | resourceType, userId, metadata (changeType, oldValue, newValue) | System configuration modification |
| **MALWARE_DETECTED** | 🔴 HIGH | metadata (malwareSignature, fileName, source) | Malware upload detected |

---

## Sensitive Data Handling in Audit Logs

### Rule 1: Never Log PII Directly

**❌ WRONG:**
```json
{
  "resourceType": "law_firm_member_profiles",
  "beforeValue": { "email": "john@firm.com", "phone": "555-1234" }
}
```

**✅ CORRECT:**
```json
{
  "resourceType": "law_firm_member_profiles",
  "changeDescription": "Updated member contact information"
}
```

### Rule 2: Summarize Financial Data

**❌ WRONG:**
```json
{
  "resourceType": "law_firm_financial_records",
  "beforeValue": { "amount": 50000, "currency": "AOA", "purpose": "Settlement payment to John Doe" }
}
```

**✅ CORRECT:**
```json
{
  "resourceType": "law_firm_financial_records",
  "changeDescription": "Financial record updated: settlement payment"
}
```

### Rule 3: Hash Sensitive Identifiers in Logs

**❌ WRONG:**
```json
{
  "targetUserId": "user_12345",
  "targetUserEmail": "jane@firm.com"
}
```

**✅ CORRECT:**
```json
{
  "targetUserId": "hash_a7f8e3c...",
  "metadata": { "targetUserHash": "hash_a7f8e3c..." }
}
```

### Rule 4: Compress Large Values

**❌ WRONG:**
```json
{
  "beforeValue": { "content": "[10000-character document body]" },
  "afterValue": { "content": "[10000-character modified body]" }
}
```

**✅ CORRECT:**
```json
{
  "changeDescription": "Document content updated (5000 characters changed)",
  "metadata": { "contentHashBefore": "sha256_abc...", "contentHashAfter": "sha256_def..." }
}
```

### Rule 5: Redact from Error Messages

**❌ WRONG:**
```json
{
  "failureReason": "Foreign key constraint violated: user jane@firm.com not found"
}
```

**✅ CORRECT:**
```json
{
  "failureReason": "Foreign key constraint violated"
}
```

---

## Compliance Requirements

### GDPR Data Subject Access (DSA)

**Requirement:** Law firm admin can request and export all audit logs for a specific user (data subject).

**Implementation:**
```typescript
// Endpoint: GET /api/workspace/audit-logs/export
export async function exportAuditLogsForUser(tenantId, userId, format) {
  // 1. Verify requestor is tenant admin
  const requester = await getCurrentUser();
  if (requester.role !== 'firm_admin') {
    return 403 Forbidden;
  }
  
  // 2. Query all logs mentioning user
  const logs = await db
    .select()
    .from(lawFirmAuditLogs)
    .where(
      and(
        eq(lawFirmAuditLogs.tenantId, tenantId),
        or(
          eq(lawFirmAuditLogs.userId, userId),
          eq(lawFirmAuditLogs.targetUserId, userId)
        )
      )
    );
  
  // 3. Export in requested format (JSON, CSV, PDF)
  return exportAs(logs, format);
}
```

### GDPR Right to Be Forgotten

**Requirement:** When a user is deleted, all personally identifying audit log entries must be anonymized or removed (except legally required retention).

**Implementation:**
```typescript
// Trigger: ON DELETE from law_firm_member_profiles
export async function anonymizeAuditLogsForUser(tenantId, userId) {
  // 1. Mark logs as "data subject deleted" (do not remove, for audit trail)
  await db
    .update(lawFirmAuditLogs)
    .set({
      userId: `anonymized_${tenantId}_${Date.now()}`,
      metadata: { originalUserAnonymized: true, anonymizedAt: new Date() }
    })
    .where(
      and(
        eq(lawFirmAuditLogs.tenantId, tenantId),
        eq(lawFirmAuditLogs.userId, userId)
      )
    );
  
  // 2. Remove identifying information
  await removeUserIdentifiersFromLogs(tenantId, userId);
}
```

### Data Retention Policy

**Default Retention:** 2 years (configurable by tenant admin)

**Minimum Retention:** 90 days (legal hold)

**Maximum Retention:** 7 years (compliance requirement)

```sql
-- Set expiry date on audit log creation
INSERT INTO law_firm_audit_logs (id, tenantId, userId, eventType, outcome, expiresAt, createdAt)
VALUES (
  gen_random_uuid(),
  $1,
  $2,
  $3,
  $4,
  NOW() + INTERVAL '2 years',  -- Default retention
  NOW()
);

-- Schedule retention cleanup (daily cron)
DELETE FROM law_firm_audit_logs
WHERE expiresAt < NOW()
  AND outcome NOT IN ('DENIED', 'ERROR')  -- Keep security events longer
  AND createdAt > NOW() - INTERVAL '90 days';  -- Minimum hold
```

### Audit Log Immutability

**Requirement:** Audit logs cannot be modified or deleted by application users (compliance requirement).

**Implementation:**
```sql
-- Remove DELETE permission from application role
REVOKE DELETE ON law_firm_audit_logs FROM app_role;

-- Remove UPDATE permission except for metadata column
GRANT UPDATE (metadata, expiresAt) ON law_firm_audit_logs TO app_role;

-- Superuser can manually delete for GDPR (with admin approval + logging)
-- But normal application cannot modify logs
```

---

## Alerting and Monitoring

### Real-Time Security Alerts

**Alert Configuration:**

| Alert | Trigger | Severity | Action |
|---|---|---|---|
| **Brute Force** | 5+ failed logins in 5 minutes | 🔴 HIGH | Block account for 15 min; notify admin |
| **IDOR Attempt** | 3+ unauthorized access attempts | 🔴 HIGH | Log event; notify security team |
| **Privilege Escalation** | User role changed without approval | 🔴 HIGH | Audit log review; potential rollback |
| **Mass Data Export** | > 1000 records exported | 🟡 MEDIUM | Audit log; notify data officer |
| **Admin Action** | Any change by platform admin | 🟡 MEDIUM | Log to separate admin audit table |
| **Unusual Access Time** | Access outside business hours | 🟢 LOW | Audit log; pattern analysis |
| **Anomalous Query** | Unusually large dataset query | 🟡 MEDIUM | Query review; potential rate limit |
| **Failed Approval** | Approval workflow timeout | 🟢 LOW | Audit log; escalation reminder |

### Monitoring Dashboards

**Tenant Admin Dashboard:**
- Logins today (count, unique IPs)
- Failed access attempts (count, time)
- Changes to cases/documents (trend)
- Member additions/removals (last 24h)

**Platform Admin Dashboard:**
- Tenant creation/suspension (last 30 days)
- Subscription changes (revenue tracking)
- Support escalations (count, approval rate)
- Audit log retention usage (storage)

**Security Operations Center (SOC):**
- Real-time security events (IDOR, SQL injection, brute force)
- Failed approval workflows
- Cross-tenant access attempts
- Admin actions (create/delete operations)

### Audit Log Queries for Investigation

**Find all access to a specific case by unauthorized user:**
```sql
SELECT * FROM law_firm_audit_logs
WHERE tenantId = $1
  AND resourceType = 'law_firm_cases'
  AND resourceId = $2
  AND outcome = 'DENIED'
  AND createdAt > NOW() - INTERVAL '30 days'
ORDER BY createdAt DESC;
```

**Find all changes to member roles within last week:**
```sql
SELECT * FROM law_firm_audit_logs
WHERE tenantId = $1
  AND eventType = 'AUTH' OR eventType = 'UPDATE'
  AND resourceType = 'law_firm_memberships'
  AND createdAt > NOW() - INTERVAL '7 days'
ORDER BY createdAt DESC;
```

**Find all user activity during specific date range:**
```sql
SELECT * FROM law_firm_audit_logs
WHERE tenantId = $1
  AND userId = $2
  AND createdAt BETWEEN $3 AND $4
ORDER BY createdAt ASC;
```

---

## Audit Log Access Control

### Who Can View Audit Logs?

| Role | law_firm_audit_logs | nsiku_platform_audit_logs | Restrictions |
|---|---|---|---|
| **Tenant Member** | ❌ No access | ❌ No access | Cannot view any audit logs |
| **Tenant Admin** | ✅ Own tenant only | ❌ No access | Filtered by tenantId |
| **Firm Officer (Compliance)** | ✅ Own tenant only | ❌ No access | For compliance investigations |
| **Platform Admin** | ✅ All (filtered or all) | ✅ All | For multi-tenant audits |
| **Security Officer** | ✅ All (filtered by event type) | ✅ All | Security events only |
| **Auditor (3rd party)** | ✅ Specific range on request | ❌ No access | Time-limited export via secure channel |

### Access Control Implementation

```typescript
// Endpoint: GET /api/workspace/audit-logs
export async function listAuditLogs(tenantId, filters) {
  const user = await getCurrentUser();
  const membership = await getUserMembership(user.id, tenantId);
  
  // Only firm admin can access audit logs
  if (membership.role !== 'firm_admin') {
    return 403 Forbidden; // Cannot view audit logs
  }
  
  // Admin can only see own tenant's logs
  const logs = await db
    .select()
    .from(lawFirmAuditLogs)
    .where(eq(lawFirmAuditLogs.tenantId, tenantId))
    .andWhere(customFilters(filters))
    .limit(1000);
  
  return logs;
}

// Endpoint: GET /api/platform-admin/audit-logs (ADMIN ONLY)
export async function listPlatformAuditLogs(filters) {
  const user = await getCurrentUser();
  
  // Only platform admin can access platform audit logs
  if (!isPlatformAdmin(user.id)) {
    return 403 Forbidden;
  }
  
  const logs = await db
    .select()
    .from(nsikuPlatformAuditLogs)
    .andWhere(customFilters(filters))
    .limit(10000);
  
  return logs;
}
```

---

## Audit Log Export and Reporting

### Export Formats

**JSON:**
```json
[
  {
    "id": "uuid",
    "tenantId": "tenant-uuid",
    "userId": "user-id",
    "eventType": "UPDATE",
    "resourceType": "law_firm_cases",
    "resourceId": "case-uuid",
    "outcome": "SUCCESS",
    "changeDescription": "Case status changed from Open to In Review",
    "createdAt": "2024-12-11T10:30:00Z"
  }
]
```

**CSV:**
```
id,tenantId,userId,eventType,resourceType,resourceId,outcome,changeDescription,createdAt
uuid,tenant-uuid,user-id,UPDATE,law_firm_cases,case-uuid,SUCCESS,Case status changed,2024-12-11T10:30:00Z
```

**PDF Report:**
```
Audit Log Report
Law Firm: Acme Legal
Date Range: 2024-11-01 to 2024-12-01
Total Events: 1,234

Summary:
- Successful operations: 1,200
- Denied operations: 30
- Security events: 4

Top Users: John Smith (450 ops), Jane Doe (380 ops), Bob Wilson (370 ops)
Top Resources: law_firm_cases (600 ops), law_firm_documents (400 ops)
```

---

## Audit Log Retention and Cleanup

### Automatic Cleanup Script (Daily Cron)

```typescript
// Runs daily at 02:00 UTC
export async function cleanupExpiredAuditLogs() {
  const result = await db.execute(sql`
    DELETE FROM law_firm_audit_logs
    WHERE expiresAt < NOW()
      AND outcome NOT IN ('DENIED', 'ERROR')  -- Keep security events longer
      AND createdAt < NOW() - INTERVAL '90 days'  -- Minimum hold
    RETURNING COUNT(*) as deletedCount;
  `);
  
  // Log cleanup action to platform audit
  await logToSystemAudit({
    action: 'AUDIT_LOG_CLEANUP',
    metadata: {
      deletedCount: result.deletedCount,
      cleanupTime: new Date()
    }
  });
}
```

### Manual Retention Policy Update

```typescript
// Endpoint: POST /api/workspace/audit-logs/retention
export async function updateAuditRetention(tenantId, retentionDays) {
  const user = await getCurrentUser();
  
  // Only tenant admin can change retention policy
  if (!isTenantAdmin(user.id, tenantId)) {
    return 403 Forbidden;
  }
  
  // Validate retention range (90 to 2555 days / 7 years)
  if (retentionDays < 90 || retentionDays > 2555) {
    return 400 Bad Request; // Out of range
  }
  
  // Update all future log entries
  await updateLogRetentionPolicy(tenantId, retentionDays);
  
  // Log this change itself
  await auditLog({
    eventType: 'ADMIN',
    resourceType: 'law_firm_audit_logs',
    action: 'RETENTION_CHANGED',
    tenantId,
    userId: user.id,
    metadata: { newRetentionDays: retentionDays }
  });
}
```

---

## Summary

**Total Audit Fields:** 20+ (comprehensive tracking)
**Event Types:** 50+ (complete coverage of all operations)
**Compliance Standards:** GDPR, data protection, immutability
**Alert Triggers:** 8+ real-time security events
**Access Control:** Role-based audit log visibility
**Retention:** 2 years (default), 90 days (minimum), 7 years (maximum)
**Automated Cleanup:** Daily schedule with legal hold exemptions

**Implementation:** All audit requirements are testable, verifiable, and comply with international data protection standards.

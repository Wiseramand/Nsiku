# Firm-Scoped Security: Support System Isolation

## Overview

**2 Firm-Scoped Tables** (linked to `firmId`, not `tenantId`):
1. `nsiku_support_tickets`
2. `nsiku_support_messages`

**Key Difference from Tenant-Owned:**
- Support is at **firm subscription level**, not **workspace level**
- Multiple workspaces may exist in one firm (future)
- Support staff is **global**, not firm-specific

---

## Critical Security Principle

**Support staff MUST NOT gain automatic access to legal cases, confidential documents, or financial records.**

Support access is **explicit, limited, justified, and audited**.

---

## Table 1: `nsiku_support_tickets`

### Relationships

```
Ticket (firmId) → Law Firm (subscription level)
                    ↓
              Multiple Workspaces
                    ↓
           Case/Document/Financial data
```

**Access Boundary:** Support staff can access tickets (firmId scope) but NOT case/document/financial tables (tenantId scope).

### Schema
```sql
CREATE TABLE "nsiku_support_tickets" (
  id UUID PRIMARY KEY,
  firmId UUID NOT NULL,
  createdBy TEXT NOT NULL,        -- User ID who created ticket
  subject TEXT NOT NULL,
  priority TEXT DEFAULT 'normal',  -- low, normal, high, urgent
  status TEXT DEFAULT 'open',      -- open, in_progress, resolved, closed
  assignedTo TEXT,                 -- Support staff user ID
  createdAt TIMESTAMP,
  updatedAt TIMESTAMP,
  resolvedAt TIMESTAMP,            -- When ticket was resolved
);
```

### Permission Model: Access Control

| User Type | Can Create? | Can View Tickets? | Can Reply? | Can Close? | Can Access Firm Data? |
|---|---|---|---|---|---|
| **Firm Employee** | ✅ Create own | ✅ Own firm only | ✅ Own firm | ❌ | ❌ NONE |
| **Firm Admin** | ✅ | ✅ All firm tickets | ✅ | ✅ Firm admin can close | ❌ NONE |
| **Support Staff** | ✅ (from admin panel) | ✅ All tickets assigned | ✅ | ✅ | ❌ NONE (by design) |
| **Support Manager** | ✅ | ✅ All tickets | ✅ | ✅ | ⚠️ Limited (special approval) |
| **Platform Admin** | ✅ | ✅ All tickets (audit only) | ✅ | ✅ | ✅ (platform level only) |

### Support Staff Access Limitations

**What support staff CAN access:**
- ✅ Support ticket metadata (subject, status, priority)
- ✅ Support messages in the ticket thread
- ✅ Customer contact information (from ticket)
- ✅ Ticket history and timestamps

**What support staff CANNOT access (even if same firm):**
- ❌ Law firm cases
- ❌ Legal documents (editable, templates, versions)
- ❌ Client confidential information (NIF, bar card, internship eval)
- ❌ Financial records (invoices, time entries, payments)
- ❌ Correspondence or internal communications
- ❌ User passwords, session tokens, account details

**Access Pattern:**
```typescript
// Support staff queries
export async function getSupportTickets(userId: string) {
  // Step 1: Verify user is support staff
  if (!await isSupportStaff(userId)) {
    return 403 Forbidden;
  }

  // Step 2: Return tickets assigned to this support person
  return db
    .select()
    .from(nsikuSupportTickets)
    .where(eq(nsikuSupportTickets.assignedTo, userId));
  
  // Note: Query is ONLY on support_tickets table
  // Cannot JOIN to law_firm_cases, law_firm_documents, etc.
}

// Support staff CANNOT query:
// ❌ SELECT * FROM law_firm_cases WHERE firmId = ticket.firmId
// ❌ SELECT * FROM law_firm_documents WHERE tenantId IN (...)
// ❌ SELECT * FROM law_firm_financial_records WHERE ...
```

### Justified Access: Escalation Protocol

**When support staff needs access to firm data:**

1. **Escalation Request:**
   - Support staff creates escalation record
   - Specifies reason: "legal verification", "technical debug", "compliance check"
   - Request is logged to audit trail

2. **Approval Required:**
   - Firm admin OR platform admin must approve
   - Approval creates temporary access grant (1 hour default)
   - Approval is logged with approver ID

3. **Limited-Time Access:**
   - Access token granted for 1 hour
   - Support staff can query specific resource
   - All queries logged to `law_firm_audit_logs`
   - After 1 hour, access expires automatically

4. **Audit Trail:**
   ```sql
   INSERT INTO law_firm_audit_logs VALUES {
     action: 'support_escalation_approved',
     entityType: 'support_ticket',
     entityId: ticket_id,
     details: {
       supportStaffId: 'support_123',
       approvedBy: 'admin_456',
       reason: 'legal_verification',
       resourceType: 'case',
       resourceId: 'case_789',
       expiresAt: now() + 1 hour,
     }
   }
   ```

---

## Table 2: `nsiku_support_messages`

### Schema
```sql
CREATE TABLE "nsiku_support_messages" (
  id UUID PRIMARY KEY,
  ticketId UUID NOT NULL,
  firmId UUID NOT NULL,
  senderId TEXT NOT NULL,           -- User ID
  body TEXT NOT NULL,
  isInternal BOOLEAN DEFAULT FALSE, -- Internal notes (not shown to customer)
  createdAt TIMESTAMP,
);
```

### Message Types

| Message Type | Visible To | Purpose |
|---|---|---|
| **Customer-Facing** | Firm employees + Support staff | Public communication |
| **Internal Notes** | Support staff + Platform admin | Private notes (not sent to customer) |
| **Escalation** | Support manager + Admin | Flagged for urgent attention |

### Permission Model

| User Type | Can Send? | Can See Customer? | Can See Internal? | Can Mark Escalation? |
|---|---|---|---|---|
| **Firm Employee** | ✅ | ✅ Own messages | ❌ | ❌ |
| **Support Staff** | ✅ | ✅ All messages | ✅ Internal only | ⚠️ Limited |
| **Support Manager** | ✅ | ✅ | ✅ | ✅ |
| **Firm Admin** | ✅ | ✅ | ✅ | ✅ |
| **Platform Admin** | ✅ | ✅ | ✅ | ✅ |

### Message Authorization

```typescript
// When support staff views ticket messages:
export async function getTicketMessages(userId: string, ticketId: string) {
  // Step 1: Get ticket
  const ticket = await db
    .select()
    .from(nsikuSupportTickets)
    .where(eq(nsikuSupportTickets.id, ticketId))
    .limit(1);

  if (!ticket) return 404 Not Found;

  // Step 2: Check access
  const isStaff = await isSupportStaff(userId);
  const isAssigned = ticket.assignedTo === userId;
  const isFirmAdmin = await isFirmAdminOfTicket(userId, ticket.firmId);
  
  if (!isStaff && !isFirmAdmin && !isAssigned) {
    return 403 Forbidden;
  }

  // Step 3: Return messages (filter based on role)
  let messages = await db
    .select()
    .from(nsikuSupportMessages)
    .where(eq(nsikuSupportMessages.ticketId, ticketId));

  // If firm employee (not admin/staff), hide internal messages
  if (!isStaff && !isFirmAdmin) {
    messages = messages.filter(m => !m.isInternal);
  }

  return messages;
}
```

---

## Critical Boundaries: What Support Staff Cannot Do

### 1. ❌ Support staff CANNOT access firm data WITHOUT escalation

```typescript
// DENIED: Direct access to cases
❌ SELECT * FROM law_firm_cases WHERE tenantId = ticket.firmId;

// DENIED: Queries across tables
❌ SELECT c.* FROM law_firm_cases c
   JOIN law_firm_clients cl ON c.clientId = cl.id
   WHERE c.tenantId = (SELECT tenantId FROM ...);

// ALLOWED: Access to ticket + messages
✅ SELECT * FROM nsiku_support_tickets WHERE firmId = firmId;
✅ SELECT * FROM nsiku_support_messages WHERE ticketId = ticketId;
```

### 2. ❌ Support staff CANNOT modify firm configuration

```typescript
// DENIED: Update firm settings
❌ UPDATE law_firms SET status = 'suspended' WHERE id = firmId;

// DENIED: Access roles/permissions
❌ SELECT * FROM law_firm_roles WHERE tenantId = firmId;

// DENIED: Modify subscriptions
❌ UPDATE nsiku_firm_subscriptions SET status = 'cancelled' ...;
```

### 3. ❌ Support staff CANNOT export firm data

```typescript
// DENIED: Bulk export
❌ SELECT * FROM law_firm_documents WHERE tenantId = firmId;

// DENIED: Access archived data
❌ SELECT * FROM law_firm_archives WHERE tenantId = firmId;
```

### 4. ✅ ONLY platform admin can bypass support boundaries

```typescript
// ALLOWED: Platform admin can query across all boundaries
✅ ADMIN: SELECT * FROM law_firm_cases WHERE tenantId = ANY(...);

// LOGGED: All admin queries are audited
✅ audit_log: { action: 'admin_case_query', admin: 'admin_123', firmId, createdAt }
```

---

## Escalation Workflow: Step-by-Step

### Step 1: Support Staff Requests Access

**Scenario:** Support agent needs to verify a case detail to resolve a ticket.

```typescript
export async function requestEscalation(
  supportUserId: string,
  ticketId: string,
  reason: string,
  resourceType: string,  // 'case', 'document', 'financial_record'
  resourceId: string
) {
  if (!await isSupportStaff(supportUserId)) {
    return 403 Forbidden;
  }

  // Create escalation request (not auto-approved)
  return db.insert(escalationRequests).values({
    supportUserId,
    ticketId,
    reason,
    resourceType,
    resourceId,
    status: 'pending',  // Awaiting approval
    createdAt: new Date(),
  });
}
```

### Step 2: Firm Admin Approves (or Denies)

```typescript
export async function approveEscalation(
  firmAdminId: string,
  escalationId: string
) {
  // Verify firm admin
  const firmId = await getFirmIdForUser(firmAdminId);
  
  // Verify escalation belongs to this firm
  const escalation = await db
    .select()
    .from(escalationRequests)
    .where(eq(escalationRequests.id, escalationId));

  if (!escalation || escalation.firmId !== firmId) {
    return 403 Forbidden;
  }

  // Approve + grant temporary access
  await db.update(escalationRequests).set({
    status: 'approved',
    approvedBy: firmAdminId,
    approvedAt: new Date(),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
    accessToken: generateAccessToken(), // Temporary token
  });

  // Log approval
  await logAudit({
    action: 'escalation_approved',
    entityType: 'case', // or 'document', etc.
    entityId: escalation.resourceId,
    details: {
      supportStaffId: escalation.supportUserId,
      approvedBy: firmAdminId,
      reason: escalation.reason,
    }
  });
}
```

### Step 3: Support Staff Uses Temporary Access

```typescript
export async function getCaseDetails(
  supportUserId: string,
  caseId: string,
  accessToken: string
) {
  // Verify temporary access token is valid + not expired
  const grant = await db
    .select()
    .from(accessGrants)
    .where(eq(accessGrants.accessToken, accessToken));

  if (!grant || grant.expiresAt < new Date()) {
    return 403 Forbidden; // Access expired
  }

  // Log access
  await logAudit({
    action: 'case_accessed_via_escalation',
    entityId: caseId,
    details: { supportStaffId, grantId: grant.id }
  });

  // Return case (only requested resource)
  return db
    .select()
    .from(lawFirmCases)
    .where(eq(lawFirmCases.id, caseId))
    .limit(1);
}
```

### Step 4: Access Expires Automatically

```typescript
// Scheduled cleanup job (runs every 10 minutes)
export async function cleanupExpiredAccessGrants() {
  await db.delete(accessGrants).where(
    lt(accessGrants.expiresAt, new Date())
  );

  // Log expiration
  await logAudit({
    action: 'escalation_access_expired',
    details: { count: deletedCount }
  });
}
```

---

## Audit Trail for Support Access

### Events Logged

| Event | Table | Details Logged |
|---|---|---|
| Ticket created | law_firm_audit_logs | ticketId, createdBy, subject |
| Ticket assigned | law_firm_audit_logs | ticketId, assignedTo, assignedBy |
| Ticket resolved | law_firm_audit_logs | ticketId, resolvedBy, resolutionTime |
| Message sent | law_firm_audit_logs | ticketId, senderId, messageId |
| Escalation requested | law_firm_audit_logs | ticketId, supportStaffId, reason |
| Escalation approved | law_firm_audit_logs | ticketId, approvedBy, resourceAccessed |
| Case accessed via escalation | law_firm_audit_logs | caseId, supportStaffId, accessGrantId |
| Escalation access expired | law_firm_audit_logs | grantId, expiryTime |

### Audit Log Query (Firm Admin)

```typescript
export async function getTicketAuditTrail(firmId: string, ticketId: string) {
  return db
    .select()
    .from(lawFirmAuditLogs)
    .where(
      and(
        eq(lawFirmAuditLogs.tenantId, firmId),
        or(
          eq(lawFirmAuditLogs.entityId, ticketId),
          like(lawFirmAuditLogs.details, `%"ticketId":"${ticketId}"%`)
        )
      )
    )
    .orderBy(desc(lawFirmAuditLogs.createdAt));
}
```

---

## Security Tests for Firm-Scoped Tables

### Test 1: Support staff cannot access firm cases
```
Given: Support staff is assigned a ticket from Firm A
When: Support staff queries law_firm_cases table with firmId = Firm A
Then: Query returns 403 Forbidden (table access denied)
```

### Test 2: Support staff cannot cross-reference tenants
```
Given: Support ticket is from firmId = Firm A
When: Support staff tries SELECT * FROM law_firm_members WHERE tenantId = Firm A
Then: Query blocked (tenantId-scoped table access denied)
```

### Test 3: Escalation approval required
```
Given: Support staff creates escalation request for case access
When: Support staff tries to access case WITHOUT approval
Then: 403 Forbidden (access not granted)
When: Firm admin approves escalation
Then: Support staff can access case for 1 hour only
When: 1 hour passes
Then: Access expires automatically
```

### Test 4: All escalations logged
```
Given: Support staff accesses case via escalation
When: Access is used
Then: Audit log entry created with:
  - actor: support_staff_id
  - resource: case_id
  - reason: original escalation reason
  - timestamp: exact time of access
```

### Test 5: Support manager can override denial
```
Given: Firm admin denies escalation request
When: Support manager reviews escalation
Then: Support manager can APPROVE with override reason
Then: Approval is logged (override reason stored)
```

---

## Conclusion: Firm-Scoped Security

**Support system is completely isolated from firm data:**

✅ Support staff have access ONLY to support tickets/messages  
✅ All firm data (cases, documents, financials) protected  
✅ Escalated access is explicit, temporary, and audited  
✅ Access expires automatically  
✅ All access attempts logged  
✅ Firm admins have full visibility into support access  
✅ Platform admins can audit all escalations  


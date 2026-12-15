import { bigint, boolean, date, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('emailVerified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expiresAt').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
  ipAddress: text('ipAddress'),
  userAgent: text('userAgent'),
  userId: text('userId').notNull(),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('accountId').notNull(),
  providerId: text('providerId').notNull(),
  userId: text('userId').notNull(),
  accessToken: text('accessToken'),
  refreshToken: text('refreshToken'),
  idToken: text('idToken'),
  accessTokenExpiresAt: timestamp('accessTokenExpiresAt'),
  refreshTokenExpiresAt: timestamp('refreshTokenExpiresAt'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expiresAt').notNull(),
  createdAt: timestamp('createdAt').defaultNow(),
  updatedAt: timestamp('updatedAt').defaultNow(),
})

export const lawFirms = pgTable('law_firms', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  status: text('status').notNull().default('active'),
  plan: text('plan').notNull().default('starter'),
  nif: text('nif'),
  email: text('email'),
  phone: text('phone'),
  address: text('address'),
  website: text('website'),
  logoDataUrl: text('logo_data_url'),
  headerText: text('header_text').notNull().default(''),
  footerText: text('footer_text').notNull().default(''),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmMemberships = pgTable(
  'law_firm_memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').notNull(),
    userId: text('user_id').notNull(),
    role: text('role').notNull().default('firm_admin'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique().on(table.tenantId, table.userId)],
)

export const lawFirmDepartments = pgTable('law_firm_departments', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  name: text('name').notNull(),
  code: text('code').notNull(),
  description: text('description').notNull().default(''),
  parentId: uuid('parent_id'),
  status: text('status').notNull().default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmJobPositions = pgTable('law_firm_job_positions', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  title: text('title').notNull(),
  code: text('code').notNull(),
  description: text('description').notNull().default(''),
  departmentId: uuid('department_id'),
  status: text('status').notNull().default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmRoles = pgTable('law_firm_roles', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  isSystem: boolean('is_system').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmRolePermissions = pgTable('law_firm_role_permissions', {
  tenantId: uuid('tenant_id').notNull(),
  roleId: uuid('role_id').notNull(),
  permissionKey: text('permission_key').notNull(),
  granted: boolean('granted').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmMemberProfiles = pgTable('law_firm_member_profiles', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  userId: text('user_id').notNull(),
  positionId: uuid('position_id'),
  supervisorUserId: text('supervisor_user_id'),
  patronoUserId: text('patrono_user_id'),
  barCardNumber: text('bar_card_number'),
  barCardIssuedAt: date('bar_card_issued_at', { mode: 'string' }),
  internshipStartedAt: date('internship_started_at', { mode: 'string' }),
  internshipDurationMonths: integer('internship_duration_months').notNull().default(24),
  internshipEvaluationStatus: text('internship_evaluation_status').notNull().default('in_progress'),
  internshipEvaluationNotes: text('internship_evaluation_notes').notNull().default(''),
  internshipEvaluatedAt: timestamp('internship_evaluated_at', { withTimezone: true }),
  status: text('status').notNull().default('active'),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmMemberDepartments = pgTable('law_firm_member_departments', {
  tenantId: uuid('tenant_id').notNull(),
  userId: text('user_id').notNull(),
  departmentId: uuid('department_id').notNull(),
  isPrimary: boolean('is_primary').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmAuditLogs = pgTable('law_firm_audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  actorUserId: text('actor_user_id').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id'),
  details: jsonb('details').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmTasks = pgTable('law_firm_tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  createdBy: text('created_by').notNull(),
  assigneeUserId: text('assignee_user_id'),
  assigneeDepartmentId: uuid('assignee_department_id'),
  supervisorUserId: text('supervisor_user_id'),
  relatedCaseReference: text('related_case_reference'),
  priority: text('priority').notNull().default('normal'),
  status: text('status').notNull().default('pending'),
  approvalWorkflowId: uuid('approval_workflow_id'),
  approvalAttempt: integer('approval_attempt').notNull().default(0),
  dueAt: timestamp('due_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmTaskCollaborators = pgTable('law_firm_task_collaborators', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  taskId: uuid('task_id').notNull(),
  userId: text('user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmTaskComments = pgTable('law_firm_task_comments', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  taskId: uuid('task_id').notNull(),
  userId: text('user_id').notNull(),
  body: text('body').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmTaskAttachments = pgTable('law_firm_task_attachments', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  taskId: uuid('task_id').notNull(),
  uploadedBy: text('uploaded_by').notNull(),
  fileName: text('file_name').notNull(),
  blobPath: text('blob_path').notNull(),
  contentType: text('content_type').notNull(),
  sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmApprovalWorkflows = pgTable('law_firm_approval_workflows', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  createdBy: text('created_by').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmApprovalSteps = pgTable('law_firm_approval_steps', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  workflowId: uuid('workflow_id').notNull(),
  stepNumber: integer('step_number').notNull(),
  approverUserId: text('approver_user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmTaskApprovalEvents = pgTable('law_firm_task_approval_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  taskId: uuid('task_id').notNull(),
  attempt: integer('attempt').notNull(),
  stepNumber: integer('step_number').notNull(),
  approverUserId: text('approver_user_id').notNull(),
  decision: text('decision').notNull(),
  comment: text('comment').notNull().default(''),
  actedAt: timestamp('acted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmNotifications = pgTable('law_firm_notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  userId: text('user_id').notNull(),
  taskId: uuid('task_id'),
  notificationType: text('notification_type').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull().default(''),
  readAt: timestamp('read_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmClients = pgTable('law_firm_clients', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  clientType: text('client_type').notNull().default('individual'),
  fullName: text('full_name').notNull(),
  nif: text('nif'),
  email: text('email'),
  phone: text('phone'),
  address: text('address'),
  status: text('status').notNull().default('active'),
  notes: text('notes').notNull().default(''),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmCases = pgTable('law_firm_cases', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  caseReference: text('case_reference').notNull(),
  title: text('title').notNull(),
  clientId: uuid('client_id').notNull(),
  courtCaseNumber: text('court_case_number'),
  opposingParty: text('opposing_party'),
  courtName: text('court_name'),
  jurisdiction: text('jurisdiction').notNull().default('Angola'),
  areaOfLaw: text('area_of_law').notNull(),
  caseType: text('case_type').notNull().default('other'),
  assignedLawyerId: text('assigned_lawyer_id'),
  status: text('status').notNull().default('open'),
  description: text('description').notNull().default(''),
  openedAt: date('opened_at', { mode: 'string' }).notNull(),
  closedAt: date('closed_at', { mode: 'string' }),
  nextHearingAt: timestamp('next_hearing_at', { withTimezone: true }),
  nextDeadlineAt: timestamp('next_deadline_at', { withTimezone: true }),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmCaseMembers = pgTable('law_firm_case_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  caseId: uuid('case_id').notNull(),
  userId: text('user_id').notNull(),
  memberRole: text('member_role').notNull().default('collaborator'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmCaseEvents = pgTable('law_firm_case_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  caseId: uuid('case_id').notNull(),
  eventType: text('event_type').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  eventAt: timestamp('event_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmCalendarEvents = pgTable('law_firm_calendar_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  eventType: text('event_type').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  allDay: boolean('all_day').notNull().default(false),
  caseId: uuid('case_id'),
  clientId: uuid('client_id'),
  assignedUserId: text('assigned_user_id'),
  location: text('location'),
  status: text('status').notNull().default('scheduled'),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export type LegalDocumentContent = {
  type: 'doc'
  content?: Array<Record<string, unknown>>
  [key: string]: unknown
}

export const lawFirmDocuments = pgTable('law_firm_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  officeReference: text('office_reference'),
  title: text('title').notNull(),
  content: jsonb('content').$type<LegalDocumentContent>().notNull(),
  ownerUserId: text('owner_user_id').notNull(),
  clientId: uuid('client_id'),
  caseId: uuid('case_id'),
  folderName: text('folder_name').notNull().default('Geral'),
  isPrivate: boolean('is_private').notNull().default(false),
  portalShared: boolean('portal_shared').notNull().default(false),
  status: text('status').notNull().default('draft'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
})

export const lawFirmDocumentTemplates = pgTable('law_firm_document_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  title: text('title').notNull(),
  category: text('category').notNull().default('Geral'),
  description: text('description').notNull().default(''),
  content: jsonb('content').$type<LegalDocumentContent>().notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmLegislationItems = pgTable('law_firm_legislation_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  diplomaCode: text('diploma_code').notNull(),
  title: text('title').notNull(),
  areaOfLaw: text('area_of_law').notNull().default('Geral'),
  summary: text('summary').notNull().default(''),
  articlesText: text('articles_text').notNull().default(''),
  sourceUrl: text('source_url'),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmTimeEntries = pgTable('law_firm_time_entries', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  userId: text('user_id').notNull(),
  clientId: uuid('client_id'),
  caseId: uuid('case_id'),
  description: text('description').notNull(),
  workDate: date('work_date', { mode: 'string' }).notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  hourlyRate: numeric('hourly_rate', { precision: 18, scale: 2, mode: 'number' }).notNull().default(0),
  billable: boolean('billable').notNull().default(true),
  status: text('status').notNull().default('unbilled'),
  invoiceId: uuid('invoice_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmCorrespondence = pgTable('law_firm_correspondence', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  protocolNumber: text('protocol_number').notNull(),
  direction: text('direction').notNull().default('outgoing'),
  subject: text('subject').notNull(),
  counterparty: text('counterparty').notNull(),
  channel: text('channel').notNull().default('hand_delivered'),
  externalReference: text('external_reference'),
  clientId: uuid('client_id'),
  caseId: uuid('case_id'),
  recordedDate: date('recorded_date', { mode: 'string' }).notNull(),
  status: text('status').notNull().default('registered'),
  notes: text('notes').notNull().default(''),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmArchives = pgTable('law_firm_archives', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  clientId: uuid('client_id'),
  caseId: uuid('case_id'),
  title: text('title').notNull(),
  category: text('category').notNull().default('Geral'),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  fileSize: integer('file_size').notNull(),
  storageUrl: text('storage_url'),
  fileDataBase64: text('file_data_base64'),
  notes: text('notes').notNull().default(''),
  uploadedBy: text('uploaded_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmFinancialRecords = pgTable('law_firm_financial_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  recordType: text('record_type').notNull(),
  reference: text('reference').notNull(),
  description: text('description').notNull(),
  category: text('category').notNull().default('general'),
  amount: numeric('amount', { precision: 18, scale: 2, mode: 'number' }).notNull(),
  currency: text('currency').notNull().default('AOA'),
  status: text('status').notNull().default('issued'),
  clientId: uuid('client_id'),
  caseId: uuid('case_id'),
  relatedInvoiceId: uuid('related_invoice_id'),
  dueDate: date('due_date', { mode: 'string' }),
  issuedAt: date('issued_at', { mode: 'string' }).notNull().defaultNow(),
  paidAt: date('paid_at', { mode: 'string' }),
  paymentMethod: text('payment_method'),
  counterparty: text('counterparty'),
  notes: text('notes').notNull().default(''),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmClientPortalAccess = pgTable('law_firm_client_portal_access', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  clientId: uuid('client_id').notNull(),
  userId: text('user_id').notNull(),
  status: text('status').notNull().default('active'),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [unique().on(table.tenantId, table.clientId, table.userId)])

export const lawFirmClientPortalInvites = pgTable('law_firm_client_portal_invites', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  clientId: uuid('client_id').notNull(),
  token: text('token').notNull().unique(),
  status: text('status').notNull().default('pending'),
  createdBy: text('created_by').notNull(),
  acceptedBy: text('accepted_by'),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmClientMessages = pgTable('law_firm_client_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  clientId: uuid('client_id').notNull(),
  senderUserId: text('sender_user_id').notNull(),
  senderType: text('sender_type').notNull(),
  body: text('body').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  readAt: timestamp('read_at', { withTimezone: true }),
})

export const lawFirmDocumentVersions = pgTable('law_firm_document_versions', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  documentId: uuid('document_id').notNull(),
  versionNumber: integer('version_number').notNull(),
  content: jsonb('content').$type<LegalDocumentContent>().notNull(),
  title: text('title').notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [unique().on(table.tenantId, table.documentId, table.versionNumber)])

export const nsikuPlatformAdmins = pgTable('nsiku_platform_admins', {
  userId: text('user_id').primaryKey(),
  status: text('status').notNull().default('active'),
  grantedBy: text('granted_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const nsikuPlatformAuditLogs = pgTable('nsiku_platform_audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  adminId: text('admin_id').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const nsikuPlans = pgTable('nsiku_plans', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  monthlyPriceKz: integer('monthly_price_kz'),
  annualPriceKz: integer('annual_price_kz'),
  userLimit: integer('user_limit'),
  storageLimitMb: integer('storage_limit_mb'),
  aiMonthlyLimit: integer('ai_monthly_limit'),
  includedModules: jsonb('included_modules').$type<string[]>().notNull().default([]),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const nsikuPromotions = pgTable('nsiku_promotions', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  discountPercent: integer('discount_percent').notNull(),
  discountMonths: integer('discount_months').notNull(),
  maxFirms: integer('max_firms'),
  benefits: jsonb('benefits').$type<string[]>().notNull().default([]),
  status: text('status').notNull().default('draft'),
  startsAt: timestamp('starts_at', { withTimezone: true }),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const nsikuFirmSubscriptions = pgTable('nsiku_firm_subscriptions', {
  id: uuid('id').primaryKey().defaultRandom(),
  firmId: uuid('firm_id').notNull(),
  planId: text('plan_id').notNull(),
  billingInterval: text('billing_interval').notNull(),
  status: text('status').notNull().default('pending'),
  priceKz: integer('price_kz').notNull(),
  currency: text('currency').notNull().default('AOA'),
  promotionId: uuid('promotion_id'),
  discountPercent: integer('discount_percent').notNull().default(0),
  currentPeriodStart: timestamp('current_period_start', { withTimezone: true }),
  currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const nsikuAiUsage = pgTable('nsiku_ai_usage', {
  firmId: uuid('firm_id').notNull().references(() => lawFirms.id, { onDelete: 'cascade' }),
  month: text('month').notNull(),
  calls: integer('calls').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.firmId, table.month] })])

export const nsikuPaymentTransactions = pgTable('nsiku_payment_transactions', {
  id: uuid('id').primaryKey().defaultRandom(),
  firmId: uuid('firm_id').notNull(),
  subscriptionId: uuid('subscription_id'),
  provider: text('provider').notNull(),
  method: text('method').notNull(),
  amountKz: integer('amount_kz').notNull(),
  currency: text('currency').notNull().default('AOA'),
  reference: text('reference').notNull().unique(),
  externalTransactionId: text('external_transaction_id'),
  providerOrderNo: text('provider_order_no'),
  paymentDetails: jsonb('payment_details').$type<Record<string, unknown>>().notNull().default({}),
  status: text('status').notNull().default('pending'),
  payerNote: text('payer_note').notNull().default(''),
  verifiedBy: text('verified_by'),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const nsikuFirmProfiles = pgTable('nsiku_firm_profiles', {
  firmId: uuid('firm_id').primaryKey(),
  legalName: text('legal_name').notNull().default(''),
  nif: text('nif').notNull().default(''),
  phone: text('phone').notNull().default(''),
  contactEmail: text('contact_email').notNull().default(''),
  province: text('province').notNull().default(''),
  address: text('address').notNull().default(''),
  website: text('website').notNull().default(''),
  completedSteps: jsonb('completed_steps').$type<string[]>().notNull().default([]),
  onboardingCompletedAt: timestamp('onboarding_completed_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const nsikuKnowledgeArticles = pgTable('nsiku_knowledge_articles', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  category: text('category').notNull().default('Geral'),
  body: text('body').notNull().default(''),
  isPublished: boolean('is_published').notNull().default(false),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const nsikuSupportTickets = pgTable('nsiku_support_tickets', {
  id: uuid('id').primaryKey().defaultRandom(),
  firmId: uuid('firm_id').notNull(),
  createdBy: text('created_by').notNull(),
  subject: text('subject').notNull(),
  priority: text('priority').notNull().default('normal'),
  status: text('status').notNull().default('open'),
  assignedTo: text('assigned_to'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
})

export const nsikuSupportMessages = pgTable('nsiku_support_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  ticketId: uuid('ticket_id').notNull(),
  firmId: uuid('firm_id').notNull(),
  senderId: text('sender_id').notNull(),
  body: text('body').notNull(),
  isInternal: boolean('is_internal').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmChatConversations = pgTable('law_firm_chat_conversations', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  name: text('name').notNull(),
  kind: text('kind').notNull().default('group'),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmChatMembers = pgTable('law_firm_chat_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  conversationId: uuid('conversation_id').notNull(),
  userId: text('user_id').notNull(),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [unique().on(table.tenantId, table.conversationId, table.userId)])

export const lawFirmChatMessages = pgTable('law_firm_chat_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  conversationId: uuid('conversation_id').notNull(),
  senderId: text('sender_id').notNull(),
  body: text('body').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const lawFirmInvitations = pgTable('law_firm_invitations', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  email: text('email').notNull(),
  role: text('role').notNull().default('associate_lawyer'),
  token: text('token').notNull().unique(),
  status: text('status').notNull().default('pending'),
  invitedBy: text('invited_by').notNull(),
  acceptedBy: text('accepted_by'),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  internshipStartedAt: date('internship_started_at', { mode: 'string' }),
  barCardNumber: text('bar_card_number'),
  patronoUserId: text('patrono_user_id'),
  internshipDurationMonths: integer('internship_duration_months'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const nsikuServiceContracts = pgTable('nsiku_service_contracts', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull(),
  planId: text('plan_id').notNull(),
  status: text('status').notNull().default('active'),
  firmId: uuid('firm_id'),
  activatedBy: text('activated_by').notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

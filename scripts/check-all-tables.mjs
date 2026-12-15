import { neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });
const sql = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED);

const existing = await sql`
  SELECT table_name FROM information_schema.tables
  WHERE table_schema = 'public' ORDER BY table_name
`;
const existingSet = new Set(existing.map(r => r.table_name));

// Tabelas esperadas do schema
const expected = [
  'user','session','account','verification',
  'law_firms','law_firm_memberships','law_firm_departments','law_firm_job_positions',
  'law_firm_roles','law_firm_role_permissions','law_firm_member_profiles',
  'law_firm_member_departments','law_firm_audit_logs','law_firm_tasks',
  'law_firm_task_collaborators','law_firm_task_comments','law_firm_task_attachments',
  'law_firm_approval_workflows','law_firm_approval_steps','law_firm_task_approval_events',
  'law_firm_notifications','law_firm_clients','law_firm_cases','law_firm_case_members',
  'law_firm_case_events','law_firm_calendar_events','law_firm_documents',
  'law_firm_document_templates','law_firm_legislation_items','law_firm_time_entries',
  'law_firm_correspondence','law_firm_archives','law_firm_financial_records',
  'law_firm_client_portal_access','law_firm_client_messages','law_firm_document_versions',
  'law_firm_invitations','law_firm_chat_conversations','law_firm_chat_members',
  'law_firm_chat_messages',
  'nsiku_platform_admins','nsiku_platform_audit_logs','nsiku_plans','nsiku_promotions',
  'nsiku_firm_subscriptions','nsiku_payment_transactions','nsiku_firm_profiles',
  'nsiku_knowledge_articles','nsiku_support_tickets','nsiku_support_messages',
  'nsiku_service_contracts',
];

const missing = expected.filter(t => !existingSet.has(t));
const extra = [...existingSet].filter(t => !expected.includes(t));

console.log(`\nâœ“ Existentes: ${existingSet.size}`);
if (missing.length) {
  console.log(`\nâŒ Em falta (${missing.length}):`);
  missing.forEach(t => console.log(`  - ${t}`));
} else {
  console.log('\nâœ… Todas as tabelas esperadas existem.');
}
if (extra.length) {
  console.log(`\nâ„¹ï¸  Extra (${extra.length}):`);
  extra.forEach(t => console.log(`  - ${t}`));
}

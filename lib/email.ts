import 'server-only'
import { Resend } from 'resend'

/**
 * Envio de e-mails transacionais via Resend.
 *
 * Sem RESEND_API_KEY o módulo fica em modo "no-op": devolve `false` sem lançar,
 * para que o desenvolvimento local continue a funcionar sem chave/domínio.
 * A verificação de e-mail só é exigida quando a chave está presente (lib/auth.ts).
 */

const apiKey = process.env.RESEND_API_KEY
const resend = apiKey ? new Resend(apiKey) : null

export function isEmailEnabled(): boolean {
  return Boolean(apiKey)
}

function fromAddress(): string {
  return process.env.EMAIL_FROM ?? 'NSIKU <onboarding@resend.dev>'
}

type SendArgs = { to: string; subject: string; html: string; text: string }

export async function sendEmail({ to, subject, html, text }: SendArgs): Promise<boolean> {
  if (!resend) {
    console.info(`[email] RESEND_API_KEY ausente — e-mail não enviado (${subject} → ${to}).`)
    return false
  }
  try {
    const { error } = await resend.emails.send({ from: fromAddress(), to, subject, html, text })
    if (error) {
      console.error('[email] Resend recusou o envio:', error)
      return false
    }
    return true
  } catch (err) {
    console.error('[email] Falha ao enviar via Resend:', err)
    return false
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

type LayoutArgs = {
  heading: string
  greetingName?: string
  paragraphs: string[]
  ctaLabel: string
  ctaUrl: string
  footnote: string
}

function renderLayout({ heading, greetingName, paragraphs, ctaLabel, ctaUrl, footnote }: LayoutArgs): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">${p}</p>`).join('')
  const greeting = greetingName ? `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">Olá ${escapeHtml(greetingName)},</p>` : ''
  return `<!doctype html>
<html lang="pt">
  <body style="margin:0;padding:0;background:#f1f5f9;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr><td style="background:#0f172a;padding:24px 32px;">
            <span style="font-size:20px;font-weight:700;letter-spacing:2px;color:#ffffff;">NSIKU</span>
            <span style="display:block;font-size:11px;letter-spacing:1px;color:#94a3b8;margin-top:4px;">PLATAFORMA JURÍDICA SEGURA</span>
          </td></tr>
          <tr><td style="padding:32px;">
            <h1 style="margin:0 0 20px;font-size:20px;line-height:1.3;color:#0f172a;">${escapeHtml(heading)}</h1>
            ${greeting}
            ${body}
            <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0;"><tr><td>
              <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 28px;border-radius:10px;">${escapeHtml(ctaLabel)}</a>
            </td></tr></table>
            <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#64748b;">Se o botão não funcionar, copie e cole este endereço no navegador:</p>
            <p style="margin:0;font-size:12px;line-height:1.5;color:#1d4ed8;word-break:break-all;">${escapeHtml(ctaUrl)}</p>
          </td></tr>
          <tr><td style="padding:20px 32px;background:#f8fafc;border-top:1px solid #e2e8f0;">
            <p style="margin:0;font-size:12px;line-height:1.6;color:#94a3b8;">${escapeHtml(footnote)}</p>
            <p style="margin:8px 0 0;font-size:12px;color:#cbd5e1;">© 2026 NSIKU · Angola</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`
}

export async function sendVerificationEmail(user: { name?: string | null; email: string }, url: string): Promise<boolean> {
  const html = renderLayout({
    heading: 'Confirme o seu e-mail',
    greetingName: user.name ?? undefined,
    paragraphs: [
      'Recebemos um pedido para criar uma conta NSIKU com este endereço de e-mail.',
      'Para activar a conta e garantir que só você tem acesso, confirme o e-mail clicando no botão abaixo. O link é válido por 1 hora.',
    ],
    ctaLabel: 'Confirmar e-mail',
    ctaUrl: url,
    footnote: 'Se não criou esta conta, ignore este e-mail — nenhuma conta será activada sem a confirmação.',
  })
  return sendEmail({
    to: user.email,
    subject: 'Confirme o seu e-mail — NSIKU',
    html,
    text: `Confirme o seu e-mail NSIKU abrindo este link (válido por 1 hora): ${url}\n\nSe não criou esta conta, ignore este e-mail.`,
  })
}

export async function sendClientReportEmail(report: {
  to: string
  clientName: string
  firmName: string
  portalUrl: string
  cases: { reference: string; title: string; status: string; nextHearingAt: Date | null; nextDeadlineAt: Date | null }[]
  documents: { title: string; updatedAt: Date }[]
}): Promise<boolean> {
  const dateLabel = (d: Date | null) => d ? new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium' }).format(d) : 'a definir'
  const statusLabel = (s: string) => s === 'open' ? 'Em curso' : s === 'on_hold' ? 'Suspenso' : 'Concluído'
  const caseLines = report.cases.length
    ? report.cases.map((c) => `<strong>${escapeHtml(c.reference)}</strong> — ${escapeHtml(c.title)} (${statusLabel(c.status)}).<br/>Próxima audiência: ${dateLabel(c.nextHearingAt)} · Prazo seguinte: ${dateLabel(c.nextDeadlineAt)}`).join('<br/><br/>')
    : 'Não há processos associados ao seu acesso neste momento.'
  const docLines = report.documents.length
    ? report.documents.map((d) => `${escapeHtml(d.title)} (atualizado em ${dateLabel(d.updatedAt)})`).join('<br/>')
    : 'O escritório ainda não partilhou documentos novos.'
  const html = renderLayout({
    heading: `O seu acompanhamento jurídico — ${report.firmName}`,
    greetingName: report.clientName,
    paragraphs: [
      'Este é o resumo periódico da sua área reservada. Pode consultar tudo em detalhe no portal do cliente.',
      `<strong>Processos</strong><br/>${caseLines}`,
      `<strong>Documentos partilhados</strong><br/>${docLines}`,
    ],
    ctaLabel: 'Abrir o portal do cliente',
    ctaUrl: report.portalUrl,
    footnote: 'Recebe este resumo porque tem acesso ao portal do cliente. A informação é confidencial e destinada apenas a si.',
  })
  const text = `Resumo periódico — ${report.firmName}\n\nProcessos:\n${report.cases.map((c) => `${c.reference} — ${c.title} (${statusLabel(c.status)}); audiência ${dateLabel(c.nextHearingAt)}; prazo ${dateLabel(c.nextDeadlineAt)}`).join('\n') || '— nenhum —'}\n\nDocumentos:\n${report.documents.map((d) => `${d.title} (${dateLabel(d.updatedAt)})`).join('\n') || '— nenhum —'}\n\nPortal: ${report.portalUrl}`
  return sendEmail({ to: report.to, subject: `O seu acompanhamento jurídico — ${report.firmName}`, html, text })
}

export async function sendResetPasswordEmail(user: { name?: string | null; email: string }, url: string): Promise<boolean> {
  const html = renderLayout({
    heading: 'Redefinir a palavra-passe',
    greetingName: user.name ?? undefined,
    paragraphs: [
      'Recebemos um pedido para redefinir a palavra-passe da sua conta NSIKU.',
      'Clique no botão abaixo para escolher uma nova palavra-passe. Por segurança, o link é válido por 1 hora e só pode ser usado uma vez.',
    ],
    ctaLabel: 'Redefinir palavra-passe',
    ctaUrl: url,
    footnote: 'Se não pediu esta alteração, ignore este e-mail — a sua palavra-passe actual continua válida.',
  })
  return sendEmail({
    to: user.email,
    subject: 'Redefinir a palavra-passe — NSIKU',
    html,
    text: `Redefina a sua palavra-passe NSIKU abrindo este link (válido por 1 hora): ${url}\n\nSe não pediu esta alteração, ignore este e-mail.`,
  })
}
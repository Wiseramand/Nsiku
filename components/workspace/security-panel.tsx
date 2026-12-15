'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { QRCodeSVG } from 'qrcode.react'
import { Check, Copy, Download, KeyRound, ShieldCheck, ShieldOff } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

type Step = 'idle' | 'password-enable' | 'setup' | 'password-disable' | 'password-codes'

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_PASSWORD: 'Palavra-passe incorrecta.',
  INVALID_CODE: 'Código incorrecto. Confirme o código na aplicação e tente novamente.',
  INVALID_TWO_FACTOR_COOKIE: 'A sessão de verificação expirou. Inicie sessão novamente.',
  TOTP_ALREADY_ENABLED: 'A verificação de dois factores já está activa nesta conta.',
  TWO_FACTOR_NOT_ENABLED: 'A verificação de dois factores não está activa nesta conta.',
  ACCOUNT_TEMPORARILY_LOCKED: 'Demasiadas tentativas falhadas. Tente novamente dentro de 15 minutos.',
}

function errorText(error: { code?: string | null; message?: string } | null | undefined) {
  if (!error) return ''
  return ERROR_MESSAGES[error.code ?? ''] ?? 'Não foi possível concluir a operação. Tente novamente.'
}

export function SecurityPanel({ enabled, email }: { enabled: boolean; email: string }) {
  const router = useRouter()
  const [step, setStep] = useState<Step>('idle')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [totpURI, setTotpURI] = useState('')
  const [backupCodes, setBackupCodes] = useState<string[]>([])
  const [message, setMessage] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [isEnabled, setIsEnabled] = useState(enabled)

  function reset() {
    setStep('idle')
    setPassword('')
    setCode('')
    setMessage('')
  }

  async function startEnable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    const result = await authClient.twoFactor.enable({ password })
    setBusy(false)
    if (result.error) { setMessage(errorText(result.error)); return }
    if (result.data && 'totpURI' in result.data) {
      setTotpURI(result.data.totpURI)
      setBackupCodes(result.data.backupCodes)
      setStep('setup')
    }
  }

  async function confirmEnable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    const result = await authClient.twoFactor.verifyTotp({ code: code.trim() })
    setBusy(false)
    if (result.error) { setMessage(errorText(result.error)); return }
    setIsEnabled(true)
    reset()
    setNotice('Verificação de dois factores activada. Guarde os códigos de recuperação num local seguro.')
    router.refresh()
  }

  async function confirmDisable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    const result = await authClient.twoFactor.disable({ password })
    setBusy(false)
    if (result.error) { setMessage(errorText(result.error)); return }
    setIsEnabled(false)
    reset()
    setNotice('Verificação de dois factores desactivada.')
    router.refresh()
  }

  async function regenerateCodes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    const result = await authClient.twoFactor.generateBackupCodes({ password })
    setBusy(false)
    if (result.error) { setMessage(errorText(result.error)); return }
    if (result.data) {
      setBackupCodes(result.data.backupCodes)
      setStep('setup')
      setTotpURI('')
      setNotice('Novos códigos de recuperação gerados. Os anteriores deixaram de funcionar.')
    }
  }

  async function copyCodes() {
    try {
      await navigator.clipboard.writeText(backupCodes.join('\n'))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setMessage('Não foi possível copiar automaticamente — seleccione e copie os códigos manualmente.')
    }
  }

  function downloadCodes() {
    const blob = new Blob([`NSIKU — códigos de recuperação\nConta: ${email}\n\n${backupCodes.join('\n')}\n\nCada código só pode ser usado uma vez. Guarde este ficheiro num local seguro.\n`], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'nsiku-codigos-recuperacao.txt'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="security-layout">
      <section className="security-card">
        <div className="security-card-heading">
          <div>
            <span className="eyebrow">VERIFICAÇÃO DE DOIS FACTORES</span>
            <h2>{isEnabled ? '2FA activa' : '2FA inactiva'}</h2>
          </div>
          {isEnabled ? <ShieldCheck size={22} aria-hidden="true" /> : <ShieldOff size={22} aria-hidden="true" />}
        </div>
        <p className="security-description">
          Com a verificação de dois factores, entrar na NSIKU exige a sua palavra-passe <strong>e</strong> um código
          temporário da sua aplicação de autenticação (Google Authenticator, Authy, 1Password…). Mesmo que alguém
          descubra a sua palavra-passe, não consegue entrar na sua conta.
        </p>
        {notice && <p className="security-notice" role="status">{notice}</p>}

        {step === 'idle' && !isEnabled && (
          <button className="button-primary" type="button" onClick={() => { setStep('password-enable'); setMessage(''); setNotice('') }}>
            <ShieldCheck size={16} aria-hidden="true" /> Activar verificação de dois factores
          </button>
        )}
        {step === 'idle' && isEnabled && (
          <div className="security-actions">
            <button className="button-secondary" type="button" onClick={() => { setStep('password-codes'); setMessage(''); setNotice('') }}>
              <KeyRound size={16} aria-hidden="true" /> Gerar novos códigos de recuperação
            </button>
            <button className="button-secondary security-danger" type="button" onClick={() => { setStep('password-disable'); setMessage(''); setNotice('') }}>
              <ShieldOff size={16} aria-hidden="true" /> Desactivar 2FA
            </button>
          </div>
        )}

        {step === 'password-enable' && (
          <form className="security-form" onSubmit={startEnable}>
            <label className="field-label">Confirme a sua palavra-passe
              <span className="input-wrap"><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} maxLength={128} /></span>
            </label>
            {message && <p className="form-message" role="alert">{message}</p>}
            <div className="security-actions">
              <button className="button-primary" type="submit" disabled={busy}>{busy ? 'A preparar…' : 'Continuar'}</button>
              <button className="button-secondary" type="button" onClick={reset}>Cancelar</button>
            </div>
          </form>
        )}

        {step === 'password-disable' && (
          <form className="security-form" onSubmit={confirmDisable}>
            <p className="security-warning">Desactivar a 2FA torna a sua conta mais vulnerável. Confirme a sua palavra-passe para continuar.</p>
            <label className="field-label">Palavra-passe
              <span className="input-wrap"><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} maxLength={128} /></span>
            </label>
            {message && <p className="form-message" role="alert">{message}</p>}
            <div className="security-actions">
              <button className="button-secondary security-danger" type="submit" disabled={busy}>{busy ? 'A desactivar…' : 'Desactivar 2FA'}</button>
              <button className="button-secondary" type="button" onClick={reset}>Cancelar</button>
            </div>
          </form>
        )}

        {step === 'password-codes' && (
          <form className="security-form" onSubmit={regenerateCodes}>
            <p className="security-warning">Gerar novos códigos invalida todos os códigos de recuperação anteriores.</p>
            <label className="field-label">Palavra-passe
              <span className="input-wrap"><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} maxLength={128} /></span>
            </label>
            {message && <p className="form-message" role="alert">{message}</p>}
            <div className="security-actions">
              <button className="button-primary" type="submit" disabled={busy}>{busy ? 'A gerar…' : 'Gerar novos códigos'}</button>
              <button className="button-secondary" type="button" onClick={reset}>Cancelar</button>
            </div>
          </form>
        )}

        {step === 'setup' && (
          <div className="security-setup">
            {totpURI && (
              <>
                <h3>1. Configure a sua aplicação</h3>
                <p>Leia o QR code com a sua aplicação de autenticação. Se preferir, introduza manualmente a chave apresentada abaixo do código.</p>
                <div className="security-qr"><QRCodeSVG value={totpURI} size={180} marginSize={2} /></div>
                <details className="form-advanced">
                  <summary>Não consegue ler o QR code?</summary>
                  <p className="security-secret">{totpURI}</p>
                </details>
              </>
            )}
            <h3>{totpURI ? '2. Guarde os códigos de recuperação' : 'Códigos de recuperação'}</h3>
            <p>Se perder o acesso à aplicação, cada um destes códigos permite entrar uma única vez. Guarde-os num local seguro — não os partilhe com ninguém.</p>
            <ul className="security-codes">
              {backupCodes.map((backupCode) => <li key={backupCode}><code>{backupCode}</code></li>)}
            </ul>
            <div className="security-actions">
              <button className="button-secondary" type="button" onClick={copyCodes}>{copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} {copied ? 'Copiados' : 'Copiar códigos'}</button>
              <button className="button-secondary" type="button" onClick={downloadCodes}><Download size={15} aria-hidden="true" /> Descarregar .txt</button>
            </div>
            {totpURI && (
              <form className="security-form" onSubmit={confirmEnable}>
                <h3>3. Confirme a activação</h3>
                <label className="field-label">Código de 6 dígitos da aplicação
                  <span className="input-wrap"><input type="text" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" value={code} onChange={(e) => setCode(e.target.value)} required maxLength={6} /></span>
                </label>
                {message && <p className="form-message" role="alert">{message}</p>}
                <div className="security-actions">
                  <button className="button-primary" type="submit" disabled={busy}>{busy ? 'A confirmar…' : 'Activar 2FA'}</button>
                  <button className="button-secondary" type="button" onClick={reset}>Cancelar</button>
                </div>
              </form>
            )}
            {!totpURI && (
              <div className="security-actions">
                <button className="button-secondary" type="button" onClick={reset}>Concluído</button>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="security-card security-card--info">
        <div className="security-card-heading"><div><span className="eyebrow">BOAS PRÁTICAS</span><h2>Recomendações</h2></div></div>
        <ul className="security-tips">
          <li>Use uma palavra-passe única e longa, diferente das que usa noutros serviços.</li>
          <li>Administradores do escritório devem manter a 2FA activa — protegem dados de clientes e da equipa.</li>
          <li>Guarde os códigos de recuperação fora do telemóvel onde tem a aplicação de autenticação.</li>
          <li>Se suspeitar que a sua palavra-passe foi exposta, altere-a e contacte o suporte.</li>
        </ul>
      </section>
    </div>
  )
}
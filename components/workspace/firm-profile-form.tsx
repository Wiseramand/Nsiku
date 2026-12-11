'use client'

import { useState } from 'react'
import { Building2, Image as ImageIcon, Save } from 'lucide-react'
import { updateFirmProfile } from '@/app/workspace/firm-profile/actions'

export type FirmBranding = {
  id: string
  name: string
  slug: string
  nif: string | null
  email: string | null
  phone: string | null
  address: string | null
  website: string | null
  logoDataUrl: string | null
  headerText: string
  footerText: string
}

export function FirmProfileForm({
  firm,
  canEdit,
  result,
}: {
  firm: FirmBranding
  canEdit: boolean
  result?: string
}) {
  const [name, setName] = useState(firm.name)
  const [headerText, setHeaderText] = useState(firm.headerText)
  const [footerText, setFooterText] = useState(firm.footerText)
  const [nif, setNif] = useState(firm.nif ?? '')
  const [phone, setPhone] = useState(firm.phone ?? '')
  const [email, setEmail] = useState(firm.email ?? '')
  const [address, setAddress] = useState(firm.address ?? '')
  const [previewLogo, setPreviewLogo] = useState<string | null>(firm.logoDataUrl)

  return (
    <div className="legal-page">
      <section className="documents-intro">
        <div>
          <span className="management-card-kicker">PERFIL DA EMPRESA &amp; IDENTIDADE VISUAL</span>
          <h1>Logotipo, cabeçalho e rodapé oficial.</h1>
          <p>Personalize a identidade do seu escritório. O logotipo, cabeçalho e rodapé configurados aqui aparecem automaticamente nos documentos impressos ou baixados.</p>
        </div>
        <div className="documents-intro-mark" aria-hidden="true"><Building2 /></div>
      </section>

      {result === 'saved' && <p className="management-result" role="status">Perfil da empresa e papel timbrado guardados com sucesso.</p>}
      {result === 'invalid-logo' && <p className="management-result management-result--error" role="status">Logotipo inválido. Use PNG, JPG, WEBP ou SVG até 1,5 MB.</p>}
      {(result === 'invalid' || result === 'error') && <p className="management-result management-result--error" role="status">Verifique os dados do escritório e tente novamente.</p>}

      <div className="management-grid management-grid--two legal-grid">
        <section className="management-card" aria-labelledby="firm-profile-heading">
          <div className="management-card-heading">
            <div>
              <span className="management-card-kicker">DADOS INSTITUCIONAIS</span>
              <h2 id="firm-profile-heading">Editar perfil do escritório</h2>
            </div>
            <span className="legal-heading-icon"><ImageIcon aria-hidden="true" /></span>
          </div>

          <form action={updateFirmProfile} className="management-form">
            <label className="management-label">
              Nome do escritório / empresa
              <input className="management-input" name="name" required minLength={2} maxLength={160} value={name} onChange={(e) => setName(e.target.value)} readOnly={!canEdit} />
            </label>
            <div className="legal-form-grid">
              <label className="management-label">
                NIF
                <input className="management-input" name="nif" maxLength={50} value={nif} onChange={(e) => setNif(e.target.value)} readOnly={!canEdit} placeholder="Ex.: 5000123456" />
              </label>
              <label className="management-label">
                Telefone
                <input className="management-input" name="phone" maxLength={60} value={phone} onChange={(e) => setPhone(e.target.value)} readOnly={!canEdit} placeholder="+244 923 000 000" />
              </label>
            </div>
            <div className="legal-form-grid">
              <label className="management-label">
                E-mail institucional
                <input className="management-input" type="email" name="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} readOnly={!canEdit} placeholder="geral@escritorio.ao" />
              </label>
              <label className="management-label">
                Website <span className="optional-label">OPCIONAL</span>
                <input className="management-input" name="website" maxLength={200} defaultValue={firm.website ?? ''} readOnly={!canEdit} placeholder="https://www.escritorio.ao" />
              </label>
            </div>
            <label className="management-label">
              Morada / Endereço
              <input className="management-input" name="address" maxLength={300} value={address} onChange={(e) => setAddress(e.target.value)} readOnly={!canEdit} placeholder="Rua, Edifício, Município, Luanda" />
            </label>

            {canEdit && (
              <div className="legal-form-grid" style={{ alignItems: 'center' }}>
                <label className="management-label">
                  Logotipo da empresa (PNG, JPG, SVG, WEBP)
                  <input
                    className="management-input"
                    type="file"
                    name="logoFile"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      const reader = new FileReader()
                      reader.onload = () => setPreviewLogo(typeof reader.result === 'string' ? reader.result : null)
                      reader.readAsDataURL(file)
                    }}
                  />
                </label>
                {previewLogo && (
                  <label className="legal-checkbox" style={{ marginTop: '1rem' }}>
                    <input type="checkbox" name="removeLogo" /> Remover logotipo atual
                  </label>
                )}
              </div>
            )}

            <label className="management-label">
              Texto do Cabeçalho (impresso no topo dos documentos)
              <textarea className="management-input management-textarea" name="headerText" rows={2} maxLength={500} value={headerText} onChange={(e) => setHeaderText(e.target.value)} readOnly={!canEdit} placeholder="Ex.: Sociedade de Advogados · Cédula Coletiva OAA n.º 000/2026" />
            </label>

            <label className="management-label">
              Texto do Rodapé (impresso no fundo dos documentos)
              <textarea className="management-input management-textarea" name="footerText" rows={2} maxLength={600} value={footerText} onChange={(e) => setFooterText(e.target.value)} readOnly={!canEdit} placeholder="Ex.: Luanda, Angola · Documento confidencial sujeito a sigilo profissional." />
            </label>

            {canEdit && (
              <button type="submit" className="button-primary management-submit">
                <Save size={15} aria-hidden="true" /> Guardar perfil da empresa
              </button>
            )}
          </form>
        </section>

        <section className="management-card" aria-labelledby="letterhead-preview-heading">
          <div className="management-card-heading">
            <div>
              <span className="management-card-kicker">PRÉ-VISUALIZAÇÃO</span>
              <h2 id="letterhead-preview-heading">Papel timbrado nos documentos</h2>
            </div>
          </div>
          <p className="management-intro">Assim aparecerá o cabeçalho e o rodapé quando um documento for impresso ou baixado:</p>

          <div style={{ border: '1px solid var(--border-subtle, #cbd5e1)', borderRadius: '0.6rem', padding: '1.25rem', background: '#ffffff', color: '#0f172a', minHeight: '320px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <header style={{ borderBottom: '2px solid #0f172a', paddingBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                {previewLogo && (
                  <img src={previewLogo} alt="Logotipo da empresa" style={{ maxHeight: '48px', maxWidth: '120px', objectFit: 'contain' }} />
                )}
                <div>
                  <strong style={{ fontSize: '1rem', textTransform: 'uppercase', display: 'block' }}>{name || 'Nome do Escritório'}</strong>
                  <small style={{ color: '#475569', fontSize: '0.75rem' }}>{headerText || 'Advocacia e Consultoria Jurídica'}</small>
                </div>
              </div>
              <div style={{ textAlign: 'right', fontSize: '0.74rem', color: '#334155' }}>
                <div><strong>Ref.:</strong> DOC-2026-0001</div>
              </div>
            </header>

            <div style={{ padding: '1.5rem 0', fontSize: '0.85rem', color: '#64748b', fontStyle: 'italic' }}>
              [Corpo do documento jurídico — petição, contrato, parecer ou procuração]
            </div>

            <footer style={{ borderTop: '1px solid #cbd5e1', paddingTop: '0.6rem', fontSize: '0.72rem', color: '#475569', textAlign: 'center' }}>
              <div>{footerText || 'Documento oficial emitido pelo escritório.'}</div>
              <div style={{ marginTop: '0.2rem' }}>
                {[address, phone ? `Tel: ${phone}` : null, email, nif ? `NIF: ${nif}` : null].filter(Boolean).join(' · ')}
              </div>
            </footer>
          </div>
        </section>
      </div>
    </div>
  )
}

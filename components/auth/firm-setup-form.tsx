'use client'

import { useActionState } from 'react'
import { ArrowRight, Building2 } from 'lucide-react'
import { createLawFirm, type FirmSetupState } from '@/app/workspace/actions'

const initialState: FirmSetupState = { message: '' }

export function FirmSetupForm() {
  const [state, formAction, isPending] = useActionState(createLawFirm, initialState)

  return (
    <form className="firm-setup-form" action={formAction}>
      <label className="field-label" htmlFor="firm-name">Nome do escritório
        <span className="input-wrap"><Building2 size={17} aria-hidden="true" /><input id="firm-name" name="name" placeholder="Ex.: Muxima & Associados" required minLength={2} maxLength={120} /></span>
      </label>
      <label className="field-label" htmlFor="firm-slug">Identificador do espaço
        <span className="input-wrap slug-wrap"><span className="slug-prefix">nsiku.ao/</span><input id="firm-slug" name="slug" placeholder="muxima-associados" required minLength={3} maxLength={48} pattern="[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])" title="Use letras minúsculas, números e hífen; entre 3 e 48 caracteres." /></span>
      </label>
      {state.message && <p className="form-message" role="alert">{state.message}</p>}
      <button className="button-primary auth-submit" type="submit" disabled={isPending}>{isPending ? 'A criar espaço…' : 'Criar espaço seguro'}{!isPending && <ArrowRight size={17} aria-hidden="true" />}</button>
    </form>
  )
}

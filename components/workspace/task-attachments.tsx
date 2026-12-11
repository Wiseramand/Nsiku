'use client'

import { type FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Paperclip, Upload } from 'lucide-react'

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024

export function TaskAttachmentUploader({ taskId }: { taskId: string }) {
  const router = useRouter()
  const [isUploading, setIsUploading] = useState(false)
  const [message, setMessage] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const input = form.elements.namedItem('file')
    const file = input instanceof HTMLInputElement ? input.files?.[0] : undefined
    if (!file) {
      setMessage('Escolha um documento antes de carregar.')
      return
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setMessage('O ficheiro excede o limite de 15 MB.')
      return
    }

    setIsUploading(true)
    setMessage('')
    try {
      const response = await fetch(`/api/workspace/tasks/${taskId}/attachments`, {
        method: 'POST',
        body: new FormData(form),
      })
      const result = await response.json()
      if (!response.ok) {
        setMessage(result.error ?? 'Não foi possível carregar o documento.')
        return
      }
      form.reset()
      setMessage('Documento carregado com acesso privado.')
      router.refresh()
    } catch {
      setMessage('Falha de ligação. Tente novamente.')
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <form className="task-upload-form" onSubmit={handleSubmit}>
      <label className="task-field-label" htmlFor={`attachment-${taskId}`}><span><Paperclip aria-hidden="true" /> Anexar documento <small>PDF, DOCX, XLSX, PPTX, TXT ou imagem · máx. 15 MB</small></span>
        <input id={`attachment-${taskId}`} name="file" type="file" accept=".pdf,.docx,.xlsx,.pptx,.txt,.png,.jpg,.jpeg,.webp" />
      </label>
      <button className="button-secondary" type="submit" disabled={isUploading}><Upload aria-hidden="true" />{isUploading ? 'A carregar…' : 'Carregar'}</button>
      {message && <p className="task-upload-message" role="status">{message}</p>}
    </form>
  )
}

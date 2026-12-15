export function WhatsAppInviteLink({ url, firmName }: { url: string; firmName: string }) {
  const text = `Olá! O escritório ${firmName} convidou-o para a equipa no NSIKU. Abra este link para aceitar (válido durante 7 dias): ${url}`
  return (
    <a
      className="button-secondary invite-copy-button invite-whatsapp-button"
      href={`https://wa.me/?text=${encodeURIComponent(text)}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      Enviar por WhatsApp
    </a>
  )
}
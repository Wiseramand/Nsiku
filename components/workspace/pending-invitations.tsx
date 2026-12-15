import { revokeInvitation } from '@/app/workspace/actions'
import { CopyInviteLink } from '@/components/workspace/copy-invite-link'

export function PendingInvitations({
  invitations,
}: {
  invitations: { id: string; email: string; roleName: string; expiresAt: string; url: string }[]
}) {
  return (
    <div className="pending-invites">
      <span className="management-card-kicker">PENDENTES</span>
      {invitations.length === 0 ? (
        <p className="members-invite-note">Não há convites pendentes.</p>
      ) : (
        <ul>
          {invitations.map((invitation) => (
            <li key={invitation.id}>
              <div>
                <strong>{invitation.email}</strong>
                <span>{invitation.roleName} · expira {invitation.expiresAt}</span>
              </div>
              <div className="pending-invite-actions">
                <CopyInviteLink value={invitation.url} />
                <form action={revokeInvitation}>
                  <input type="hidden" name="invitationId" value={invitation.id} />
                  <button className="button-secondary invite-copy-button" type="submit">Revogar</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

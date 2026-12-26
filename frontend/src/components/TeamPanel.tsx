import { type FormEvent, useState } from 'react';
import { formatDate } from '../lib/time';
import type {
  IssuedInvitation,
  MembersResponse,
  Role,
  TenantMember,
} from '../lib/types';
import { pathId, validUuid } from '../lib/validators';
import { validIssuedInvitation, validTenantMember } from '../lib/workspaceValidators';
import type { ConsoleController } from '../state/useConsoleState';

const ROLES: ReadonlyArray<Role> = ['viewer', 'member', 'admin', 'owner'];

export function TeamPanel({ ctrl }: { ctrl: ConsoleController }) {
  const disabled = ctrl.busy || !ctrl.trustedOrigin;
  const [loaded, setLoaded] = useState(false);
  const [members, setMembers] = useState<TenantMember[]>([]);
  const [issued, setIssued] = useState<IssuedInvitation[]>([]);
  const [pendingRoles, setPendingRoles] = useState<Record<string, Role>>({});

  const loadMembers = async () => {
    const res = await ctrl.api<MembersResponse>(
      'tenant/members',
      undefined,
      false,
      (data) =>
        Boolean(data) &&
        typeof data === 'object' &&
        Array.isArray((data as MembersResponse).members) &&
        (data as MembersResponse).members.every(validTenantMember),
    );
    setMembers(res.members);
    setPendingRoles({});
    setLoaded(true);
    return 'Team members refreshed.';
  };

  const issueInvitation = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const externalSubject = String(form.get('external_subject') ?? '').trim();
    const role = String(form.get('role') ?? 'member') as Role;
    if (!externalSubject || externalSubject.length > 128) {
      ctrl.notice('Enter an external subject identifier (1–128 characters).', true);
      return;
    }
    void ctrl.action(async () => {
      const inv = await ctrl.api<IssuedInvitation>(
        'tenant/invitations',
        { external_subject: externalSubject, role },
        false,
        validIssuedInvitation,
        201,
      );
      setIssued((prev) => [inv, ...prev]);
      formEl.reset();
      return 'Invitation issued.';
    });
  };

  const cancelInvitation = (invitationId: string) => {
    if (!validUuid(invitationId)) {
      ctrl.notice('Enter a valid invitation UUID.', true);
      return;
    }
    ctrl.confirmChange(
      'Cancel invitation?',
      `Invalidate invitation ${invitationId} immediately.`,
      'Cancel invitation',
      async () => {
        await ctrl.api(
          'tenant/invitations/' + pathId(invitationId),
          undefined,
          false,
          undefined,
          200,
          { method: 'DELETE' },
        );
        setIssued((prev) => prev.filter((item) => item.invitation_id !== invitationId));
        ctrl.refs.decisionDialogRef.current?.close();
        return 'Invitation cancelled.';
      },
    );
  };

  const cancelById = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    cancelInvitation(String(form.get('invitation_id') ?? '').trim());
  };

  const updateRole = (member: TenantMember) => {
    const nextRole = pendingRoles[member.subject_id] ?? member.role;
    if (nextRole === member.role) return;
    ctrl.confirmChange(
      'Update member role?',
      `Change ${member.external_subject} from ${member.role} to ${nextRole}.`,
      'Update role',
      async () => {
        await ctrl.api(
          'tenant/members/' + pathId(member.subject_id),
          { role: nextRole },
          false,
          undefined,
          200,
          { method: 'PATCH' },
        );
        ctrl.refs.decisionDialogRef.current?.close();
        await loadMembers();
        return 'Member role updated.';
      },
    );
  };

  const revokeMember = (member: TenantMember) => {
    ctrl.confirmChange(
      'Revoke membership?',
      `Immediately revoke access for ${member.external_subject} (${member.role}).`,
      'Revoke',
      async () => {
        await ctrl.api(
          'tenant/members/' + pathId(member.subject_id) + '?confirm=true',
          undefined,
          false,
          undefined,
          200,
          { method: 'DELETE' },
        );
        ctrl.refs.decisionDialogRef.current?.close();
        await loadMembers();
        return 'Membership revoked.';
      },
    );
  };

  return (
    <section className="panel" aria-labelledby="team-heading">
      <div className="between">
        <div>
          <h2 id="team-heading">Team &amp; invitations</h2>
          <p>Administer workspace members, roles, and one-time invitations.</p>
        </div>
        <button type="button" disabled={disabled} onClick={() => void ctrl.action(loadMembers)}>
          {loaded ? 'Refresh members' : 'Load members'}
        </button>
      </div>
      <div className="panel-grid">
        <div className="panel-stack">
          <form className="subcard" onSubmit={issueInvitation}>
            <h3>Issue invitation</h3>
            <label htmlFor="invite-subject">External subject ID</label>
            <input
              id="invite-subject"
              name="external_subject"
              maxLength={128}
              required
              disabled={disabled}
            />
            <label htmlFor="invite-role">Role</label>
            <select id="invite-role" name="role" defaultValue="member" disabled={disabled}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <div className="row">
              <button type="submit" className="primary" disabled={disabled}>
                Issue invitation
              </button>
            </div>
          </form>
          {issued.length > 0 && (
            <ul className="data-list" aria-label="Issued invitations">
              {issued.map((inv) => (
                <li key={inv.invitation_id} className="data-item">
                  <div className="between">
                    <strong>{inv.invitation_id}</strong>
                    <span className="badge">{inv.role}</span>
                  </div>
                  <small>Expires {formatDate(inv.expires_at)}</small>
                  <div className="row">
                    <button
                      type="button"
                      className="plain danger"
                      disabled={disabled}
                      onClick={() => cancelInvitation(inv.invitation_id)}
                    >
                      Cancel invitation
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <form className="subcard" onSubmit={cancelById}>
            <label htmlFor="cancel-invite-id">Cancel existing invitation ID</label>
            <div className="inline-controls">
              <input
                id="cancel-invite-id"
                name="invitation_id"
                maxLength={36}
                placeholder="UUID"
                required
                disabled={disabled}
              />
              <button type="submit" className="danger" disabled={disabled}>
                Cancel
              </button>
            </div>
          </form>
        </div>
        <div>
          <h3>Members</h3>
          {!loaded ? (
            <p>Load members to review workspace access.</p>
          ) : !members.length ? (
            <p>No active members found.</p>
          ) : (
            <ul className="data-list" aria-label="Workspace members">
              {members.map((member) => {
                const selectedRole = pendingRoles[member.subject_id] ?? member.role;
                return (
                  <li key={member.subject_id} className="data-item">
                    <div className="between">
                      <strong>{member.external_subject}</strong>
                      <span className="badge">{member.status}</span>
                    </div>
                    <small>{member.subject_id}</small>
                    <div className="inline-controls">
                      <select
                        aria-label={`Role for ${member.external_subject}`}
                        value={selectedRole}
                        disabled={disabled}
                        onChange={(event) => {
                          const nextRole = event.currentTarget.value as Role;
                          setPendingRoles((prev) => ({
                            ...prev,
                            [member.subject_id]: nextRole,
                          }));
                        }}
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={disabled || selectedRole === member.role}
                        onClick={() => updateRole(member)}
                      >
                        Update role
                      </button>
                      <button
                        type="button"
                        className="plain danger"
                        disabled={disabled}
                        onClick={() => revokeMember(member)}
                      >
                        Revoke
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

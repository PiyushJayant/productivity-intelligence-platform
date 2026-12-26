import { type FormEvent, useState } from 'react';
import { formatDate } from '../lib/time';
import type { ErasureRequestRecord, ErasureRequestsResponse } from '../lib/types';
import { validUuid } from '../lib/validators';
import { validErasureRecord } from '../lib/workspaceValidators';
import type { ConsoleController } from '../state/useConsoleState';

export function PrivacyPanel({ ctrl }: { ctrl: ConsoleController }) {
  const disabled = ctrl.busy || !ctrl.trustedOrigin;
  const isAdmin = ctrl.role === 'admin' || ctrl.role === 'owner';
  const [loaded, setLoaded] = useState(false);
  const [requests, setRequests] = useState<ErasureRequestRecord[]>([]);

  const loadRequests = async () => {
    const res = await ctrl.api<ErasureRequestsResponse>(
      'privacy/erasure-requests',
      undefined,
      false,
      (data) =>
        Boolean(data) &&
        typeof data === 'object' &&
        Array.isArray((data as ErasureRequestsResponse).requests) &&
        (data as ErasureRequestsResponse).requests.every(validErasureRecord),
    );
    setRequests(res.requests);
    setLoaded(true);
    return 'Privacy requests refreshed.';
  };

  const submitErasure = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const subjectRaw = isAdmin ? String(form.get('subject_id') ?? '').trim() : '';
    if (subjectRaw && !validUuid(subjectRaw)) {
      ctrl.notice('Enter a valid subject UUID or leave it blank for your own account.', true);
      return;
    }
    const targetDesc = subjectRaw ? `subject ${subjectRaw}` : 'your account';
    ctrl.confirmChange(
      'Request data erasure?',
      `Submit a permanent erasure request for ${targetDesc}.`,
      'Submit request',
      async () => {
        const body = subjectRaw
          ? { subject_id: subjectRaw, confirmation: 'ERASE_SUBJECT_DATA' }
          : { confirmation: 'ERASE_SUBJECT_DATA' };
        const created = await ctrl.api<ErasureRequestRecord>(
          'privacy/erasure-requests',
          body,
          false,
          validErasureRecord,
          202,
        );
        setRequests((prev) => [
          created,
          ...prev.filter((item) => item.request_id !== created.request_id),
        ]);
        setLoaded(true);
        ctrl.refs.decisionDialogRef.current?.close();
        return 'Erasure request queued.';
      },
    );
  };

  return (
    <section className="panel" aria-labelledby="privacy-heading">
      <div className="between">
        <div>
          <h2 id="privacy-heading">Privacy &amp; erasure</h2>
          <p>Submit and track confirmation-gated data erasure requests.</p>
        </div>
        <button type="button" disabled={disabled} onClick={() => void ctrl.action(loadRequests)}>
          {loaded ? 'Refresh requests' : 'Load requests'}
        </button>
      </div>
      <div className="panel-grid">
        <form className="subcard" onSubmit={submitErasure}>
          <h3>Request data erasure</h3>
          <p>Erasure requests are processed asynchronously and cannot be undone once executed.</p>
          {isAdmin && (
            <>
              <label htmlFor="erasure-subject">Subject ID (optional, admin/owner)</label>
              <input
                id="erasure-subject"
                name="subject_id"
                maxLength={36}
                placeholder="Leave blank for your own account"
                disabled={disabled}
              />
            </>
          )}
          <div className="row">
            <button type="submit" className="danger" disabled={disabled}>
              Request erasure
            </button>
          </div>
        </form>
        <div>
          <h3>Recent requests</h3>
          {!loaded ? (
            <p>Load requests to check status.</p>
          ) : !requests.length ? (
            <p>No erasure requests recorded.</p>
          ) : (
            <ul className="data-list" aria-label="Erasure requests">
              {requests.map((req) => (
                <li key={req.request_id} className="data-item">
                  <div className="between">
                    <strong>{req.subject_id}</strong>
                    <span className="badge">{req.status}</span>
                  </div>
                  <small>
                    Requested {formatDate(req.requested_at)}
                    {req.completed_at ? ` · Completed ${formatDate(req.completed_at)}` : ''}
                  </small>
                  {req.failure_code && <small className="warning">Failure: {req.failure_code}</small>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

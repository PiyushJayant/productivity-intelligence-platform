import { type FormEvent, useState } from 'react';
import { formatDate, validZone } from '../lib/time';
import type {
  WatchInboxResponse,
  WatchNotification,
  WatchSettings,
  WatchSettingsResponse,
  WatchSource,
} from '../lib/types';
import {
  validQuietHours,
  validWatchNotification,
  validWatchSettings,
} from '../lib/workspaceValidators';
import type { ConsoleController } from '../state/useConsoleState';

const SOURCES: ReadonlyArray<{ source: WatchSource; label: string }> = [
  { source: 'task', label: 'Task updates' },
  { source: 'calendar', label: 'Calendar updates' },
];

const KIND_LABELS: Record<WatchNotification['kind'], string> = {
  task_completed: 'Task completed',
  event_scheduled: 'Event scheduled',
  event_deleted: 'Event deleted',
};

export function WatchPanel({ ctrl }: { ctrl: ConsoleController }) {
  const disabled = ctrl.busy || !ctrl.trustedOrigin;
  const defaultZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const [loaded, setLoaded] = useState(false);
  const [subscriptions, setSubscriptions] = useState<WatchSettings[]>([]);
  const [notifications, setNotifications] = useState<WatchNotification[]>([]);

  const loadAll = async () => {
    const [settingsRes, inboxRes] = await Promise.all([
      ctrl.api<WatchSettingsResponse>(
        'watches',
        undefined,
        false,
        (res) =>
          Boolean(res) &&
          typeof res === 'object' &&
          Array.isArray((res as WatchSettingsResponse).subscriptions) &&
          (res as WatchSettingsResponse).subscriptions.every(validWatchSettings),
      ),
      ctrl.api<WatchInboxResponse>(
        'watches/inbox',
        undefined,
        false,
        (res) =>
          Boolean(res) &&
          typeof res === 'object' &&
          Array.isArray((res as WatchInboxResponse).notifications) &&
          (res as WatchInboxResponse).notifications.every(validWatchNotification),
      ),
    ]);
    setSubscriptions(settingsRes.subscriptions);
    setNotifications(inboxRes.notifications);
    setLoaded(true);
    return 'Activity refreshed.';
  };

  const saveSource = (source: WatchSource, event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const timezone = String(form.get('timezone') ?? '').trim();
    const muted = form.get('muted') === 'on';
    const quietStart = String(form.get('quiet_start') ?? '').trim();
    const quietEnd = String(form.get('quiet_end') ?? '').trim();
    if (!validZone(timezone)) {
      ctrl.notice('Enter a valid IANA time zone (for example UTC or Asia/Kolkata).', true);
      return;
    }
    if (!validQuietHours(quietStart, quietEnd)) {
      ctrl.notice('Set two different HH:MM quiet-hour boundaries or leave both empty.', true);
      return;
    }
    void ctrl.action(async () => {
      const updated = await ctrl.api<WatchSettingsResponse>(
        'watches/' + source,
        {
          confirmation: 'SUBSCRIBE',
          timezone,
          muted,
          quiet_start: quietStart || null,
          quiet_end: quietEnd || null,
        },
        false,
        (res) =>
          Boolean(res) &&
          typeof res === 'object' &&
          Array.isArray((res as WatchSettingsResponse).subscriptions) &&
          (res as WatchSettingsResponse).subscriptions.every(validWatchSettings),
        200,
        { method: 'PUT' },
      );
      setSubscriptions(updated.subscriptions);
      setLoaded(true);
      return `Saved ${source} watch settings.`;
    });
  };

  const removeSource = (source: WatchSource) => {
    ctrl.confirmChange(
      `Remove ${source} watch?`,
      `Stop delivering ${source} activity alerts to your inbox.`,
      'Remove watch',
      async () => {
        const updated = await ctrl.api<WatchSettingsResponse>(
          'watches/' + source,
          undefined,
          false,
          (res) =>
            Boolean(res) &&
            typeof res === 'object' &&
            Array.isArray((res as WatchSettingsResponse).subscriptions) &&
            (res as WatchSettingsResponse).subscriptions.every(validWatchSettings),
          200,
          { method: 'DELETE' },
        );
        setSubscriptions(updated.subscriptions);
        setLoaded(true);
        ctrl.refs.decisionDialogRef.current?.close();
        return `Removed ${source} watch.`;
      },
    );
  };

  return (
    <section className="panel" aria-labelledby="activity-heading">
      <div className="between">
        <div>
          <h2 id="activity-heading">Activity &amp; watches</h2>
          <p>Review delivered task and calendar notices and manage quiet-hour rules.</p>
        </div>
        <button type="button" disabled={disabled} onClick={() => void ctrl.action(loadAll)}>
          {loaded ? 'Refresh activity' : 'Load activity'}
        </button>
      </div>
      <div className="panel-grid">
        <div>
          <h3>Notification inbox</h3>
          {!loaded ? (
            <p>Load activity to check recent notifications.</p>
          ) : !notifications.length ? (
            <p>No delivered notifications yet.</p>
          ) : (
            <ul className="data-list" aria-label="Delivered notifications">
              {notifications.map((n) => (
                <li key={n.activity_event_id} className="data-item">
                  <div className="between">
                    <strong>{KIND_LABELS[n.kind]}</strong>
                    <span className="badge">{n.source}</span>
                  </div>
                  <small>
                    Item #{n.entity_id} · Delivered {formatDate(n.delivered_at)}
                  </small>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3>Watch subscriptions</h3>
          <div className="panel-stack">
            {SOURCES.map(({ source, label }) => {
              const current = subscriptions.find((s) => s.source === source);
              const formKey = current
                ? `${source}-${current.timezone}-${current.muted}-${current.quiet_start ?? ''}-${current.quiet_end ?? ''}`
                : `${source}-none`;
              return (
                <form
                  key={formKey}
                  className="subcard"
                  onSubmit={(event) => saveSource(source, event)}
                >
                  <div className="between">
                    <strong>{label}</strong>
                    <span className="badge">{current ? (current.muted ? 'muted' : 'active') : 'off'}</span>
                  </div>
                  <label htmlFor={`watch-zone-${source}`}>Time zone</label>
                  <input
                    id={`watch-zone-${source}`}
                    name="timezone"
                    maxLength={80}
                    defaultValue={current?.timezone ?? defaultZone}
                    disabled={disabled}
                    required
                  />
                  <div className="settings">
                    <div>
                      <label htmlFor={`watch-start-${source}`}>Quiet start (HH:MM)</label>
                      <input
                        id={`watch-start-${source}`}
                        name="quiet_start"
                        placeholder="22:00"
                        defaultValue={current?.quiet_start ?? ''}
                        disabled={disabled}
                      />
                    </div>
                    <div>
                      <label htmlFor={`watch-end-${source}`}>Quiet end (HH:MM)</label>
                      <input
                        id={`watch-end-${source}`}
                        name="quiet_end"
                        placeholder="07:00"
                        defaultValue={current?.quiet_end ?? ''}
                        disabled={disabled}
                      />
                    </div>
                  </div>
                  <label className="check-row" htmlFor={`watch-muted-${source}`}>
                    <input
                      id={`watch-muted-${source}`}
                      name="muted"
                      type="checkbox"
                      defaultChecked={current?.muted ?? false}
                      disabled={disabled}
                    />
                    Mute deliveries for {source}
                  </label>
                  <div className="row">
                    <button type="submit" className="primary" disabled={disabled}>
                      Save watch
                    </button>
                    {current && (
                      <button
                        type="button"
                        className="plain danger"
                        disabled={disabled}
                        onClick={() => removeSource(source)}
                      >
                        Remove watch
                      </button>
                    )}
                  </div>
                </form>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

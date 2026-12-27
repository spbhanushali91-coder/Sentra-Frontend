import { useState } from 'react';

const ALERT_LABEL = {
  sos_alert: 'Emergency SOS',
  sos_reminder: 'SOS reminder',
  task_escalated: 'Staff task escalation',
};

function formatTime(value) {
  if (!value) return '—';

  const d = new Date(value);

  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString();
}

export default function AlertsPanel({ adminAlerts }) {
  const {
    alerts,
    pending,
    loading,
    error,
    live,
    acknowledge,
  } = adminAlerts;

  const [acceptingId, setAcceptingId] = useState('');

  async function handleAccept(id) {
    if (acceptingId) return;

    setAcceptingId(id);

    try {
      await acknowledge(id);
    } finally {
      setAcceptingId('');
    }
  }

  return (
    <section className="sd-box" aria-label="Live campus alerts">
      <div className="sd-top">
        <div>
          <h2 className="sd-r-title">Live campus alerts</h2>
          <p className="sd-muted">
            SOS alerts, reminders, and staff task escalations
          </p>
        </div>

        <div>
          <span className={'sd-sla' + (live === 'online' ? '' : ' is-late')}>
            {live === 'online' ? '● Live' : live}
          </span>
          {' '}
          <span className="sd-sla">
            {pending} pending
          </span>
        </div>
      </div>

      {error && (
        <p className="sd-error" role="alert">{error}</p>
      )}

      {loading ? (
        <p className="sd-muted">Loading alerts…</p>
      ) : alerts.length === 0 ? (
        <p className="sd-muted">No campus alerts right now.</p>
      ) : (
        <div className="sd-alert-list">
          {alerts.map((alert) => {
            const isReminder = alert.type === 'sos_reminder';

            return (
              <article
                key={alert.id}
                className={'sd-alert-card' + (alert.ackAt ? ' is-acked' : '')}
              >
                <div className="sd-top">
                  <strong>
                    {ALERT_LABEL[alert.type] || 'Campus alert'}
                  </strong>

                  <span className={'sd-sla' + (alert.ackAt ? '' : ' is-late')}>
                    {alert.ackAt
                      ? (isReminder ? 'Dismissed' : 'Accepted')
                      : 'Action required'}
                  </span>
                </div>

                <p>{alert.title || 'Campus alert'}</p>

                {alert.from && (
                  <p><strong>From:</strong> {alert.from}</p>
                )}

                <p>{alert.message}</p>

                <p className="sd-muted">
                  Reference: {alert.ref || '—'}
                </p>

                <p className="sd-muted">
                  Received: {formatTime(alert.createdAt)}
                </p>

                {!alert.ackAt && (
                  <button
                    className="sd-btn sd-btn-primary"
                    onClick={() => handleAccept(alert.id)}
                    disabled={!!acceptingId}
                  >
                    {acceptingId === alert.id
                      ? (isReminder ? 'Dismissing…' : 'Accepting…')
                      : (isReminder ? 'Dismiss' : 'Accept alert')}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
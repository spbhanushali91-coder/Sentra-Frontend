
import { useEffect, useRef, useState } from 'react';
import useSos from './useSos';
import { sosMessage } from './sosText';
import {
  cancelSos,
  answerSosArrival,
  submitSosSolved,
  loadSosContacts,
  logMySosCall,
  sendSosLocation,
  downloadSosSummary,
} from '../api';
import { CONTACTS, telLink } from './emergencyContacts';
import '../admin/emergency.css';

const SECURITY = CONTACTS.find((c) => c.id === 'security');

const STAGE_TEXT = {
  assigned: 'Staff assigned, waiting for response',
  accepted: 'Staff accepted',
  approaching: 'Staff is on the way',
  arrived: 'Staff reported arrival',
  confirmed: 'Arrival confirmed',
  disputed: 'You reported staff has not arrived',
};

const CLOSED = ['resolved', 'closed_unconfirmed', 'cancelled'];

const GEO_OPTIONS = {
  enableHighAccuracy: true,
  timeout: 8000,
  maximumAge: 60000,
};

const GEO_TEXT = {
  idle: '',
  getting: 'Getting your location…',
  ready: 'Location ready. It will be sent with the alert.',
  unavailable: 'Location is unavailable. The alert can still be sent.',
};

const getId = (item) => item?.id || item?._id || '';

const getStaffStage = (item) =>
  item?.staff?.stage || item?.assignedStaff?.stage || '';

const getStaffName = (item) =>
  item?.staff?.name || item?.assignedStaff?.name || '';

// The newest thing that happened on the student's cases, shown on top of the panel.
function latestUpdate(cases) {
  let best = null;

  cases.forEach((item) => {
    const staff = item.staff || {};
    const name = staff.name || 'Staff';
    const cancel = item.cancellation || {};
    const add = (at, text, urgent = false) => {
      if (!at) return;
      const time = new Date(at).getTime();
      if (!best || time >= best.time) best = { time, text, urgent, ref: item.ref };
    };

    add(item.createdAt, 'Your SOS was sent to the campus team.');
    add(item.ackAt, 'Admin has seen your SOS.');
    add(staff.assignedAt, `${name} has been assigned to help you.`);
    add(staff.acceptedAt, `${name} accepted your emergency.`);
    add(staff.approachingAt, `${name} is on the way to you.`);
    add(staff.nearbyAt, `${name} appears to be nearby (GPS signal).`);
    add(staff.arrivedAt, `${name} reported arrival. Please confirm below.`, staff.stage === 'arrived');
    add(staff.confirmedAt, `You confirmed that ${name} reached you.`);
    add(cancel.requestedAt, 'Cancellation requested. Waiting for Admin.');
    add(
      cancel.reviewedAt,
      cancel.status === 'rejected'
        ? 'Admin rejected the cancellation. Your case is still open.'
        : 'Admin approved the cancellation.'
    );
    add(item.problemSolvedResponses?.at(-1)?.submittedAt, 'Your response was sent to the campus team.');
    add(item.closedAt || item.cancelledAt, 'Your case is now closed.');

    // Disputed arrival has no timestamp of its own, so it wins while it lasts.
    if (staff.stage === 'disputed') {
      add(Date.now(), `Admin has been told that ${name} has not reached you.`, true);
    }
  });

  return best;
}

// Vertical timeline of one case (oldest first), built from the times the backend sends.
function Timeline({ item }) {
  const staff = item.staff || {};
  const name = staff.name || 'Staff';
  const cancel = item.cancellation || {};

  const steps = [
    [item.createdAt, 'You sent an SOS'],
    [item.ackAt, 'Admin saw your SOS'],
    [staff.assignedAt, `${name} was assigned`],
    [staff.acceptedAt, `${name} accepted`],
    [staff.approachingAt, `${name} is on the way`],
    [staff.nearbyAt, `${name} is nearby (GPS signal only)`],
    [staff.arrivedAt, `${name} reported arrival`],
    [staff.confirmedAt, 'You confirmed arrival'],
    ...(item.problemSolvedResponses || []).map((r) => [r.submittedAt, 'You sent a response']),
    [cancel.requestedAt, 'You requested cancellation'],
    [cancel.reviewedAt, cancel.status === 'rejected' ? 'Cancellation rejected' : 'Cancellation approved'],
    [item.closedAt || item.cancelledAt, 'Case closed'],
  ]
    .filter(([at]) => at)
    .sort((a, b) => new Date(a[0]) - new Date(b[0]));

  return (
    <>
      <h3 className="ec-section-title">Emergency Timeline</h3>
      <ol className="ec-timeline">
        {steps.map(([at, label], index) => (
          <li key={`${label}-${at}`} className="ec-step is-done">
            <span className="ec-step-num">{index + 1}</span>
            <div>
              <div>{label}</div>
              <span className="ec-step-time">
                {new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

export default function SosPanel() {
  const {
    phase,
    noReply,
    adminsOffline,
    alert,
    alerts = [],
    activeAlerts = [],
    live,
    sending,
    cancelling,
    error,
    loading,
    send,
    cancel,
    dismiss,
    refresh,
  } = useSos();

  const [confirm, setConfirm] = useState(false);
  const [place, setPlace] = useState('');
  const [description, setDescription] = useState('');
  const [share, setShare] = useState(false);
  const [geo, setGeo] = useState('idle');
  const [pos, setPos] = useState(null);

  const [cancelId, setCancelId] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionMessage, setActionMessage] = useState('');

  // Cases that closed while this panel is open, so their PDF can still be downloaded.
  const [closedCases, setClosedCases] = useState({});

  useEffect(() => {
    const done = [alert, ...alerts].filter((a) => a && CLOSED.includes(a.status));
    if (!done.length) return;

    setClosedCases((old) => {
      const fresh = done.filter((a) => !old[getId(a)]);
      if (!fresh.length) return old;
      return { ...old, ...Object.fromEntries(fresh.map((a) => [getId(a), a])) };
    });
  }, [alert, alerts]);

  const mounted = useRef(true);
  const openBtn = useRef(null);
  const firstField = useRef(null);
  const wasConfirming = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (confirm) firstField.current?.focus();
    else if (wasConfirming.current) openBtn.current?.focus();

    wasConfirming.current = confirm;
  }, [confirm]);

  const cases = activeAlerts.length
    ? activeAlerts
    : alerts.filter((item) =>
        ['sent', 'acknowledged'].includes(item.status) &&
        !item.safeAt
      );

  const currentAlert = alert || cases[0] || null;

  const open =
    phase === 'sent' ||
    phase === 'seen' ||
    cases.length > 0;

  const msg = sosMessage({
    phase,
    noReply,
    adminsOffline,
    live,
    sharedLocation: currentAlert?.sharedLocation,
  });

  // Open cases, plus ones that closed while the panel was open.
  const news = latestUpdate([
    ...cases.filter((item) => !closedCases[getId(item)]),
    ...Object.values(closedCases),
  ]);

  const resetShare = () => {
    setShare(false);
    setGeo('idle');
    setPos(null);
  };

  const closeConfirm = () => {
    setConfirm(false);
    resetShare();
  };

  const onShare = (checked) => {
    setShare(checked);
    setPos(null);

    if (!checked) {
      setGeo('idle');
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.geolocation
    ) {
      setGeo('unavailable');
      return;
    }

    setGeo('getting');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!mounted.current) return;

        setPos({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });

        setGeo('ready');
      },
      () => {
        if (mounted.current) {
          setPos(null);
          setGeo('unavailable');
        }
      },
      GEO_OPTIONS
    );
  };

  const onSend = async () => {
    const cleanDescription = description.trim();

    if (cleanDescription.length < 5) {
      setActionError('Please describe the emergency (at least 5 characters).');
      return;
    }

    setActionError('');
    const location = share && pos ? pos : undefined;

    closeConfirm();

    const result = await send({
      place,
      location,
      description: cleanDescription,
    });

    if (result?.ok && mounted.current) {
      setPlace('');
      setDescription('');
    }
  };

  const requestCancellation = async (id) => {
    const reason = cancelReason.trim();

    if (reason.length < 3 || reason.length > 500) {
      setActionError('Cancellation reason must be 3–500 characters.');
      return;
    }

    setBusyId(id);
    setActionError('');
    setActionMessage('');

    try {
      const result = await cancelSos(id, reason);

      if (!mounted.current) return;

      if (result.error) {
        setActionError(result.error);
        if (result.status === 409) await refresh();
        return;
      }

      setActionMessage(
        'Cancellation request sent. Your SOS remains open until Admin reviews it.'
      );
      setCancelId('');
      setCancelReason('');
      await refresh();
    } catch {
      if (mounted.current) {
        setActionError('Could not request cancellation. Please call for help if needed.');
      }
    } finally {
      if (mounted.current) setBusyId('');
    }
  };

  const answerArrival = async (item, arrived) => {
    const id = getId(item);
    if (!id) return;

    setBusyId(id);
    setActionError('');
    setActionMessage('');

    try {
      const result = await answerSosArrival(id, arrived);

      if (!mounted.current) return;

      if (result.error) {
        setActionError(result.error);
        if (result.status === 409) await refresh();
        return;
      }

      setActionMessage(
        arrived
          ? 'Your arrival confirmation was sent.'
          : 'Admin has been informed that staff has not arrived.'
      );

      await refresh();
    } catch {
      if (mounted.current) {
        setActionError('Could not send your arrival response.');
      }
    } finally {
      if (mounted.current) setBusyId('');
    }
  };

  const sendSolvedResponse = async (item, form) => {
    const id = getId(item);
    if (!id) return;

    if (form.description.trim().length < 3) {
      setActionError('Please add a short description of the situation.');
      return;
    }

    setBusyId(id);
    setActionError('');
    setActionMessage('');

    try {
      const result = await submitSosSolved(id, {
        outcome: form.outcome,
        helpReceived: form.helpReceived,
        furtherAssistance: form.furtherAssistance,
        description: form.description.trim(),
      });

      if (!mounted.current) return;

      if (result.error) {
        setActionError(result.error);
        if (result.status === 409) await refresh();
        return;
      }

      setActionMessage(
        'Your response was sent. The case remains open until Admin closes it.'
      );

      await refresh();
    } catch {
      if (mounted.current) {
        setActionError('Could not send your response.');
      }
    } finally {
      if (mounted.current) setBusyId('');
    }
  };

  const callContact = async (id, target) => {
    setBusyId(id);
    setActionError('');
    setActionMessage('');

    const result = await loadSosContacts(id);
    const phone = result.contacts?.[target]?.phone;

    if (!mounted.current) return;
    setBusyId('');

    if (result.error || !phone) {
      setActionError(
        result.error || 'This number is not available yet. Please call Campus security.'
      );
      return;
    }

    // Logging must never delay or block an emergency call.
    logMySosCall(id, target);
    window.location.href = telLink(phone);
  };

  const shareLocation = (id) => {
    setActionError('');
    setActionMessage('');

    if (!navigator.geolocation) {
      setActionError('Location is not supported on this device.');
      return;
    }

    setBusyId(id);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const result = await sendSosLocation(id, {
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: coords.accuracy,
        });

        if (!mounted.current) return;
        setBusyId('');

        if (result.error) setActionError(result.error);
        else setActionMessage('Your location was shared.');
      },
      () => {
        if (!mounted.current) return;
        setBusyId('');
        setActionError('Could not get your location.');
      },
      GEO_OPTIONS
    );
  };

  const downloadPdf = async (item) => {
    setActionError('');
    const result = await downloadSosSummary(getId(item), item.ref);
    if (result?.error && mounted.current) setActionError(result.error);
  };

  const onConfirmKey = (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      closeConfirm();
    } else if (
      event.key === 'Enter' &&
      event.target?.tagName === 'INPUT'
    ) {
      event.preventDefault();
    }
  };

  return (
    // "ec-" classes: same styling as the admin SOS popup (admin/emergency.css).
    <div className="sd-sos">
      <div className="ec-modal ec-modal--case" style={{ width: '100%', maxHeight: 'none' }}>
        <div className="ec-head">
          <span className="ec-brand">SENTRA EMERGENCY</span>
          <h2 className="ec-title">Campus SOS</h2>
          {open && (
            <p className="ec-sub">
              {cases.length} active {cases.length === 1 ? 'case' : 'cases'}
            </p>
          )}
        </div>
        {news && (
          <div style={{ flex: 'none', padding: '14px 24px 0' }}>
            <div className={news.urgent ? 'ec-error' : 'ec-done'} role="alert" style={{ marginBottom: 0 }}>
              {!news.urgent && <span className="ec-tick" aria-hidden="true">✓</span>}
              <div>
                <strong>{news.text}</strong>
                <span style={{ display: 'block' }}>
                  {[news.ref, new Date(news.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="ec-body">
      {msg && (!news || msg.urgent) && (
        <div
          className={msg.urgent ? 'ec-error' : 'ec-done'}
          role={msg.urgent ? 'alert' : 'status'}
        >
          <div>
            {msg.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </div>
      )}

      {loading && (
        <p className="ec-hint" role="status">
          Checking your emergency status…
        </p>
      )}

      {open && (
        <div>
          <h3 className="ec-section-title">Your active SOS cases</h3>

          {cases.map((item) => {
            const id = getId(item);
            const stage = getStaffStage(item);
            const staffName = getStaffName(item);
            const isBusy = busyId === id;
            const cancellationPending =
              item?.cancellation?.status === 'pending';

            return (
              <article className="ec-card is-red" key={id}>
                <div className="ec-card-top">
                  <span>SOS {item.ref || id.slice(-6)}</span>
                  <span className={`ec-pill ${item.status === 'acknowledged' ? 'is-green' : 'is-yellow'}`}>
                    {item.status === 'acknowledged' ? 'Seen by campus team' : 'Waiting for campus team'}
                  </span>
                </div>

                {staffName && (
                  <p className="ec-card-name">
                    Assigned staff: <strong>{staffName}</strong>
                  </p>
                )}

                {stage && (
                  <p className="ec-card-meta">
                    Staff status: <strong>{STAGE_TEXT[stage] || stage}</strong>
                  </p>
                )}

                <div className="ec-actions" style={{ margin: '12px 0' }}>
                  <button type="button" className="ec-btn" disabled={isBusy} onClick={() => callContact(id, 'admin')}>
                    Call Admin desk
                  </button>
                  <button
                    type="button"
                    className="ec-btn"
                    disabled={isBusy || !staffName}
                    onClick={() => callContact(id, 'staff')}
                  >
                    Call staff
                  </button>
                  <a className="ec-btn" style={{ textAlign: 'center', textDecoration: 'none' }} href={telLink(SECURITY.phone)}>
                    Call Campus security
                  </a>
                  <button type="button" className="ec-btn" disabled={isBusy} onClick={() => shareLocation(id)}>
                    Share my location
                  </button>
                </div>

                {cancellationPending ? (
                  <p role="status">
                    Cancellation pending Admin approval. Your case is still open.
                  </p>
                ) : (
                  <>
                    {stage === 'arrived' && (
                      <div>
                        <p>
                          Staff reported arrival. Have they actually reached you?
                        </p>

                        <div className="ec-actions">
                          <button
                            type="button"
                            className="ec-btn ec-btn--primary"
                            disabled={isBusy}
                            onClick={() => answerArrival(item, true)}
                          >
                            Yes, staff arrived
                          </button>

                          <button
                            type="button"
                            className="ec-btn"
                            disabled={isBusy}
                            onClick={() => answerArrival(item, false)}
                          >
                            No, staff has not arrived
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Only after the student confirms that staff reached them. */}
                    {item.status === 'acknowledged' && stage === 'confirmed' && (
                      <ProblemSolved
                        sent={item.problemSolvedResponses?.length || 0}
                        disabled={isBusy}
                        onSubmit={(form) => sendSolvedResponse(item, form)}
                      />
                    )}

                    <button
                      type="button"
                      className="ec-btn"
                      disabled={isBusy}
                      onClick={() => {
                        setCancelId(cancelId === id ? '' : id);
                        setCancelReason('');
                        setActionError('');
                      }}
                    >
                      Request cancellation
                    </button>

                    {cancelId === id && (
                      <div>
                        <label className="sd-sos-field">
                          Why do you want to cancel? (required)
                          <textarea
                            rows={3}
                            maxLength={500}
                            value={cancelReason}
                            onChange={(event) =>
                              setCancelReason(event.target.value)
                            }
                          />
                        </label>

                        <div className="ec-actions">
                          <button
                            type="button"
                            className="ec-btn ec-btn--primary"
                            disabled={isBusy}
                            onClick={() => requestCancellation(id)}
                          >
                            {isBusy ? 'Sending…' : 'Send cancellation request'}
                          </button>

                          <button
                            type="button"
                            className="ec-btn"
                            onClick={() => setCancelId('')}
                          >
                            Go back
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}

                <Timeline item={item} />
              </article>
            );
          })}
        </div>
      )}

      {Object.values(closedCases).map((item) => (
        <article className="ec-card is-green" key={getId(item)}>
          <div className="ec-card-top">
            <span>SOS {item.ref || getId(item).slice(-6)}</span>
            <span className="ec-pill is-green">Closed</span>
          </div>
          <button type="button" className="ec-btn" style={{ marginTop: 10 }} onClick={() => downloadPdf(item)}>
            Download summary (PDF)
          </button>
          <Timeline item={item} />
        </article>
      ))}

      {actionError && !confirm && (
        <p className="ec-error" role="alert">{actionError}</p>
      )}

      {actionMessage && (
        <p className="ec-hint" role="status">{actionMessage}</p>
      )}

      {error && (
        <p className="ec-error" role="alert">{error}</p>
      )}

      {phase === 'cancelled' && (
        <button
          type="button"
          className="ec-btn"
          onClick={dismiss}
        >
          Dismiss
        </button>
      )}

      {phase !== 'sending' && !sending && !confirm && (
        <>
          <button
            ref={openBtn}
            type="button"
            className="ec-btn ec-btn--primary ec-btn--wide"
            onClick={() => setConfirm(true)}
          >
            {open ? 'Send another emergency alert' : 'Alert campus team'}
          </button>

          <p className="ec-hint">
            Sends a live alert to the campus team. It does not call anyone, so call as well.
          </p>
          <a className="ec-map" href={telLink(SECURITY.phone)}>
            Call Campus security
          </a>
        </>
      )}

      {(phase === 'sending' || sending) && (
        <button type="button" className="ec-btn ec-btn--primary ec-btn--wide" disabled>
          Sending…
        </button>
      )}

      {phase !== 'sending' && !sending && confirm && (
        <div
          role="group"
          aria-label="Confirm alert to the campus team"
          onKeyDown={onConfirmKey}
        >
          <p className="ec-section-title">
            Send an alert to the campus team?
          </p>

          <label className="sd-sos-field">
            Where are you? (optional)
            <input
              ref={firstField}
              type="text"
              maxLength={200}
              value={place}
              onChange={(event) => setPlace(event.target.value)}
            />
          </label>

          <label className="sd-sos-field">
            Describe the emergency (required)
            <textarea
              rows={3}
              maxLength={1500}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Briefly explain what happened…"
            />
          </label>

          <label className="sd-sos-check">
            <input
              type="checkbox"
              checked={share}
              onChange={(event) => onShare(event.target.checked)}
            />
            Share my location (optional)
          </label>

          {share && (
            <p className="ec-hint" role="status">
              {GEO_TEXT[geo]}
            </p>
          )}

          <p className="ec-hint">
            Campus admins will see your name, even if your report is anonymous.
          </p>

          {actionError && (
            <p className="ec-error" role="alert">{actionError}</p>
          )}

          <div className="ec-actions">
            <button
              type="button"
              className="ec-btn ec-btn--primary"
              disabled={sending || description.trim().length < 5}
              onClick={onSend}
            >
              Yes, send alert
            </button>

            <button
              type="button"
              className="ec-btn"
              onClick={closeConfirm}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
        </div>
      </div>
    </div>
  );
}

// Green tick once the response is saved; the student can still update it until Admin closes the case.
function ProblemSolved({ sent, disabled, onSubmit }) {
  const [editAt, setEditAt] = useState(-1);

  if (sent && editAt !== sent) {
    return (
      <>
        <div className="ec-done" role="status">
          <span className="ec-tick" aria-hidden="true">✓</span>
          <div>
            <strong>Response sent</strong>
            <span>The case stays open until Admin closes it.</span>
          </div>
        </div>
        <button type="button" className="ec-btn" onClick={() => setEditAt(sent)}>
          Update my response
        </button>
      </>
    );
  }

  return <ProblemSolvedForm disabled={disabled} onSubmit={onSubmit} />;
}

function ProblemSolvedForm({ disabled, onSubmit }) {
  const [outcome, setOutcome] = useState('fully_solved');
  const [helpReceived, setHelpReceived] = useState('yes');
  const [furtherAssistance, setFurtherAssistance] = useState(false);
  const [description, setDescription] = useState('');

  return (
    // Not a <form>: this panel sits inside the Report Incident form, and forms cannot be nested.
    <div
      className="ec-section"
      onKeyDown={(event) => {
        // Enter must not submit the report form around this panel.
        if (event.key === 'Enter' && ['INPUT', 'SELECT'].includes(event.target.tagName)) {
          event.preventDefault();
        }
      }}
    >
      <h4 className="ec-section-title">How are you now?</h4>

      <label className="sd-sos-field">
        Situation
        <select
          value={outcome}
          onChange={(event) => setOutcome(event.target.value)}
          disabled={disabled}
        >
          <option value="fully_solved">Fully solved</option>
          <option value="partially_solved">Partially solved</option>
          <option value="not_solved">Not solved</option>
        </select>
      </label>

      <label className="sd-sos-field">
        Did you receive help?
        <select
          value={helpReceived}
          onChange={(event) => setHelpReceived(event.target.value)}
          disabled={disabled}
        >
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      </label>

      <label className="sd-sos-field">
        Describe the current situation
        <textarea
          rows={3}
          maxLength={1000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          disabled={disabled}
        />
      </label>

      <label className="sd-sos-check">
        <input
          type="checkbox"
          checked={furtherAssistance}
          onChange={(event) => setFurtherAssistance(event.target.checked)}
          disabled={disabled}
        />
        I need further assistance
      </label>

      <button
        type="button"
        className="ec-btn ec-btn--primary"
        disabled={disabled || description.trim().length < 3}
        onClick={() =>
          onSubmit({
            outcome,
            helpReceived: helpReceived === 'yes', // the backend needs true / false
            furtherAssistance,
            description,
          })
        }
      >
        Submit my response
      </button>

      <p className="ec-hint">
        Sending this response does not close your SOS. Admin will review and close the case.
      </p>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { CONTACTS, telLink } from '../student/emergencyContacts';
import { loadSosStaff, downloadSosSummary } from '../api';
import './emergency.css';

const SECURITY = CONTACTS.find((contact) => contact.id === 'security');

// Timeline labels, by backend event type.
const EVENT_LABELS = {
  received: 'Student triggered SOS',
  repeat_press: 'SOS pressed again',
  seen: 'Admin acknowledged alert',
  staff_assigned: 'Staff assigned',
  staff_reassigned: 'Staff changed',
  staff_acknowledged: 'Staff accepted',
  help_approaching: 'Help is approaching',
  staff_nearby: 'GPS: staff is nearby (signal only)',
  staff_arrived: 'Staff reported arrival',
  arrival_confirmed: 'Student confirmed arrival',
  arrival_disputed: 'Student says staff has NOT arrived',
  problem_solved_submitted: 'Student sent a response',
  student_safe: 'Student confirmed safe',
  priority_set: 'Priority set',
  gps_updated: 'Location sharing started',
  cancellation_requested: 'Cancellation requested',
  cancellation_approved: 'Cancellation approved',
  cancellation_rejected: 'Cancellation rejected',
  student_cancelled: 'Cancelled by student',
  reminder: 'Reminder sent',
  call_student: 'Call to student',
  call_staff: 'Call to staff',
  call_security: 'Call to security',
  call_admin: 'Call to admin desk',
  resolved: 'Case closed',
  closed_unconfirmed: 'Closed without confirmation',
};

// Events that are news FOR the admin (not the admin's own actions) and are shown on top of the popup.
const ALERT_EVENTS = [
  'received', 'repeat_press', 'staff_acknowledged', 'help_approaching', 'staff_nearby', 'staff_arrived',
  'arrival_confirmed', 'arrival_disputed', 'problem_solved_submitted', 'student_safe',
  'cancellation_requested', 'student_cancelled',
];
const URGENT_EVENTS = ['received', 'repeat_press', 'arrival_disputed', 'cancellation_requested'];

// The newest piece of news across the given cases.
function latestNews(cases) {
  let news = null;
  cases.forEach((item) => {
    (item.events || []).forEach((event) => {
      if (!ALERT_EVENTS.includes(event.type)) return;
      if (!news || new Date(event.at) >= new Date(news.event.at)) news = { item, event };
    });
  });
  return news;
}

const STAGE_LABELS = {
  assigned: 'Waiting for staff acknowledgement',
  accepted: 'Staff accepted',
  approaching: 'Help is approaching',
  arrived: 'Staff reported arrival, waiting for student',
  confirmed: 'Student confirmed arrival',
  disputed: 'Student says staff has NOT arrived',
};

const OUTCOMES = {
  fully_solved: 'Fully solved',
  partially_solved: 'Partially solved',
  not_solved: 'Not solved',
};

const isOpen = (sos) =>
  ['sent', 'acknowledged'].includes(sos?.status);

const eventsOf = (sos) =>
  Array.isArray(sos?.events) ? sos.events : [];

const ACCEPT_MINUTES = 2; // staff must accept within this time
const ARRIVE_MINUTES = 5; // and arrive within this time after accepting

const isStaffDisputed = (sos) =>
  sos?.staff?.stage === 'disputed' ||
  eventsOf(sos).some((event) => event.type === 'arrival_disputed');

const show = (value) =>
  value === null || value === undefined || value === ''
    ? 'Not available'
    : value;

const studentOf = (sos) => {
  const student = sos?.student || {};

  return {
    name: student.name || student.fullName || sos?.studentName || '',
    department: student.department || student.branch || '',
    year: student.year || student.academicYear || '',
    phone:
      student.phone ||
      student.mobile ||
      student.mobileNumber ||
      sos?.studentPhone ||
      '',
  };
};

const locationOf = (sos) => {
  const location = sos?.location || {};
  const lat =
    location.latitude ?? location.lat ?? sos?.latitude ?? sos?.lat ?? null;
  const lng =
    location.longitude ?? location.lng ?? sos?.longitude ?? sos?.lng ?? null;

  return {
    place:
      location.place ||
      location.address ||
      location.name ||
      sos?.place ||
      sos?.locationName ||
      '',
    mapUrl:
      lat !== null && lng !== null
        ? `https://www.google.com/maps?q=${lat},${lng}`
        : null,
  };
};

const caseNumber = (sos) =>
  String(
    sos?.displayId ||
      sos?.caseNumber ||
      String(sos?.id || '').slice(-6)
  );

const clock = (value) => {
  const date = value ? new Date(value) : null;

  if (!date || Number.isNaN(date.getTime())) return '';

  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
};

const statusPill = (sos) => {
  if (sos.status === 'sent') return ['is-new', 'NEW SOS'];
  if (sos.status === 'acknowledged')
    return ['is-ack', 'ACKNOWLEDGED'];
  if (sos.status === 'resolved')
    return ['is-live', '✓ RESOLVED'];
  if (sos.status === 'cancelled')
    return ['is-blue', 'CANCELLED'];
  if (sos.status === 'closed_unconfirmed')
    return ['is-blue', 'CLOSED · UNCONFIRMED'];

  return ['is-blue', 'CLOSED'];
};

function StudentCard({ student }) {
  const initials =
    student.name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join('') || '?';

  return (
    <div className="ec-profile">
      <div className="ec-profile-top">
        <span className="ec-avatar" aria-hidden="true">
          {initials}
        </span>

        <div>
          <strong className="ec-profile-name">
            {show(student.name)}
          </strong>
          <span className="ec-profile-role">Student</span>
        </div>
      </div>

      <dl className="ec-facts">
        <div className="ec-fact--full">
          <dt>Department</dt>
          <dd>{show(student.department)}</dd>
        </div>

        <div>
          <dt>Year</dt>
          <dd>{show(student.year)}</dd>
        </div>

        <div>
          <dt>Mobile</dt>
          <dd>{show(student.phone)}</dd>
        </div>
      </dl>
    </div>
  );
}

function CaseCard({ sos, onOpen }) {
  const student = studentOf(sos);

  const staffAssigned = Boolean(
    sos.assignedStaff ||
      sos.staff ||
      eventsOf(sos).some(
        (event) => event.type === 'staff_assigned'
      )
  );

  let [tone, label] = statusPill(sos);
  let colour = '';

  if (isOpen(sos)) {
    if (staffAssigned) {
      [colour, tone, label] = [
        'is-yellow',
        'is-yellow',
        'STAFF ASSIGNED',
      ];
    } else if (sos.status === 'acknowledged') {
      [colour, tone] = ['is-green', 'is-green'];
    } else {
      [colour, tone] = ['is-red', 'is-red'];
    }
  }

  return (
    <article className={`ec-card ${colour}`}>
      <div className="ec-card-top">
        <span>SOS #{caseNumber(sos)}</span>
        <span className={`ec-pill ${tone}`}>{label}</span>
      </div>

      <h4 className="ec-card-name">
        {student.name || 'Student details unavailable'}
      </h4>

      <p className="ec-card-meta">
        {show(student.department)} · {show(student.year)}
      </p>

      <p className="ec-card-loc">
        Location: {show(locationOf(sos).place)}
      </p>

      <div className="ec-tags">
        {isStaffDisputed(sos) && isOpen(sos) ? (
          <span className="ec-pill is-new">
            URGENT · ARRIVAL DISPUTED
          </span>
        ) : isOpen(sos) && staffAssigned ? (
          <span className="ec-pill is-blue">
            Staff assigned
          </span>
        ) : isOpen(sos) ? (
          <>
            <span className="ec-pill is-ack">Unassigned</span>

            {sos.status === 'sent' && (
              <span className="ec-pill is-new">
                Needs attention
              </span>
            )}
          </>
        ) : null}
      </div>

      <button
        type="button"
        className="ec-btn ec-btn--primary"
        onClick={() => onOpen(sos.id)}
      >
        View Emergency Details →
      </button>
    </article>
  );
}

export default function EmergencyControlModal({
  sosList = [],
  sosById = {},
  initialId = null,
  markSeen,
  logCall,
  resolve,
  closeUnconfirmed,
  assignStaff,
  setPriority,
  reviewCancellation,
  onClose,
}) {
  const [selectedId, setSelectedId] = useState(initialId);
  const [snapshot, setSnapshot] = useState(null);
  const [showInfo, setShowInfo] = useState(false);
  const [showAssign, setShowAssign] = useState(false);

  // Top alerts the admin has already closed with ×. Kept across page refreshes.
  const [dismissed, setDismissed] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('sos-dismissed-news')) || [];
    } catch {
      return [];
    }
  });

  const dismissNews = (key) => {
    const next = [...dismissed, key].slice(-100);
    setDismissed(next);
    try {
      localStorage.setItem('sos-dismissed-news', JSON.stringify(next));
    } catch {
      /* storage blocked: the alert stays hidden until refresh */
    }
  };
  // Re-checks the staff time limits while the popup is open.
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [staffList, setStaffList] = useState(null);
  const [note, setNote] = useState('');

  // Fresh staff list each time the picker opens.
  useEffect(() => {
    if (!showAssign) return undefined;

    let current = true;
    setStaffList(null);

    loadSosStaff().then((r) => {
      if (!current) return;

      if (r.error) setError(r.error);

      setStaffList(r.staff || []);
    });

    return () => {
      current = false;
    };
  }, [showAssign]);

  const live = selectedId ? sosById[selectedId] : null;

  // Esc also closes the modal.
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Keep the last copy, so an open case does not vanish if it leaves the list.
  useEffect(() => {
    if (live) setSnapshot(live);
  }, [live]);

  const sos =
    live || (snapshot && snapshot.id === selectedId ? snapshot : null);

  const open = (id) => {
    setSelectedId(id);
    setShowInfo(false);
    setShowAssign(false);
    setError('');
    setNote('');
  };

  const run = async (action, afterSuccess) => {
    if (busy) return;

    setBusy(true);
    setError('');

    try {
      const result = await action();

      if (result?.error) {
        setError(result.error);
        return;
      }

      afterSuccess?.();
    } catch (err) {
      setError(
        err?.message || 'Something went wrong. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const call = (target, phone) => {
    if (!phone) return;

    // Campus security is a direct tel: fallback, not an SOS call-log event.
    if (target === 'security') {
      window.location.href = telLink(phone);
      return;
    }

    run(
      () => logCall(sos.id, target, ''),
      () => {
        window.location.href = telLink(phone);
      }
    );
  };

  const byNewest = (a, b) =>
    new Date(b.createdAt || 0) - new Date(a.createdAt || 0);

  const activeCases = sosList.filter(isOpen).sort(byNewest);

  const closedCases = sosList
    .filter((item) =>
      ['resolved', 'closed_unconfirmed', 'cancelled'].includes(
        item.status
      )
    )
    .sort(byNewest);

  const student = studentOf(sos);
  const location = locationOf(sos);
  const events = eventsOf(sos);
  const staffPhone = sos?.staff?.phone || '';
  const assigned = sos?.staff || null;
  const cancelPending = sos?.cancellation?.status === 'pending';

  const responses = sos?.problemSolvedResponses || [];
  const latest = responses[responses.length - 1];

  const isNew = sos?.status === 'sent';

  const active = Boolean(live) && isOpen(live);
  const disputed = sos ? isStaffDisputed(sos) : false;

  const needsMoreHelp = Boolean(
    latest &&
      (latest.outcome !== 'fully_solved' ||
        latest.furtherAssistance)
  );

  // "Assign another staff" is offered only when there is a real reason.
  const minutesSince = (value) =>
    value ? (now - new Date(value).getTime()) / 60000 : 0;

  const askedMoreHelp = Boolean(
    latest &&
      (latest.furtherAssistance || latest.outcome === 'not_solved') &&
      new Date(latest.submittedAt) > new Date(assigned?.assignedAt || 0)
  );

  let reassignReason = '';
  if (assigned) {
    if (assigned.stage === 'disputed') {
      reassignReason = 'The student says the staff member has not arrived.';
    } else if (askedMoreHelp) {
      reassignReason = 'The student still needs help.';
    } else if (assigned.stage === 'assigned' && minutesSince(assigned.assignedAt) >= ACCEPT_MINUTES) {
      reassignReason = `Staff has not accepted within ${ACCEPT_MINUTES} minutes.`;
    } else if (
      ['accepted', 'approaching'].includes(assigned.stage) &&
      minutesSince(assigned.acceptedAt) >= ARRIVE_MINUTES
    ) {
      reassignReason = `Staff has not arrived within ${ARRIVE_MINUTES} minutes.`;
    }
  }

  const canAssign = !assigned || Boolean(reassignReason);

  // Same rule as the backend: "Resolve" needs the student's safe confirmation.
  const canResolve = Boolean(sos?.studentSafeAt);

  const repeats = events.filter(
    (event) => event.type === 'repeat_press'
  ).length;

  const [tone, label] = sos ? statusPill(sos) : ['', ''];

  return (
    <div
      className="ec-overlay"
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          !busy
        ) {
          onClose?.();
        }
      }}
    >
      <section
        className={`ec-modal ${sos ? 'ec-modal--case' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ec-title"
      >
        <div className="ec-head">
          <div className="ec-head-top">
            <span className="ec-brand">
              {sos ? 'SENTRA · EMERGENCY' : 'SENTRA'}
            </span>

            <div className="ec-head-right">
              <span className={`ec-pill ${sos ? tone : 'is-live'}`}>
                {sos ? label : 'LIVE'}
              </span>

              <button
                type="button"
                className="ec-close"
                onClick={onClose}
                disabled={busy}
                aria-label="Close Emergency Control"
              >
                ×
              </button>
            </div>
          </div>

          <h2 id="ec-title" className="ec-title">
            {sos
              ? `Emergency #${caseNumber(sos)}`
              : 'Emergency Control'}
          </h2>

          {!sos && (
            <>
              <p className="ec-sub">
                Campus emergency response centre
              </p>

              <div className="ec-count">
                <b>{activeCases.length}</b> Active
              </div>
            </>
          )}
        </div>

        {/* The latest alert stays on top; only the body below scrolls. */}
        {(() => {
          const news = latestNews(sos ? [sos] : activeCases);
          const lastReply = news?.item.problemSolvedResponses?.at(-1);
          const urgent =
            news &&
            (URGENT_EVENTS.includes(news.event.type) ||
              (news.event.type === 'problem_solved_submitted' &&
                lastReply &&
                (lastReply.outcome !== 'fully_solved' || lastReply.furtherAssistance)));
          if (!news) return null;

          const newsKey = `${news.item.id}|${news.event.type}|${news.event.at}`;
          if (dismissed.includes(newsKey)) return null;

          // Older news also shows its date, so it is not mistaken for something new.
          const at = new Date(news.event.at);
          const day =
            at.toDateString() === new Date().toDateString()
              ? ''
              : at.toLocaleDateString([], { day: 'numeric', month: 'short' });

          return (
            <div style={{ flex: 'none', padding: '14px 24px 0' }}>
              {news && (
                <div className={urgent ? 'ec-error' : 'ec-done'} role="alert" style={{ marginBottom: 10 }}>
                  {!urgent && <span className="ec-tick" aria-hidden="true">✓</span>}
                  <div>
                    <strong>{EVENT_LABELS[news.event.type]}</strong>
                    <span style={{ display: 'block' }}>
                      {[!sos && news.item.ref, day, clock(news.event.at), news.event.by]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                  {!sos && (
                    <button
                      type="button"
                      className="ec-btn"
                      style={{ marginLeft: 'auto' }}
                      onClick={() => open(news.item.id)}
                    >
                      Open
                    </button>
                  )}
                  <button
                    type="button"
                    className="ec-btn"
                    aria-label="Dismiss this alert"
                    style={{ marginLeft: sos ? 'auto' : 6 }}
                    onClick={() => dismissNews(newsKey)}
                  >
                    ×
                  </button>
                </div>
              )}
            </div>
          );
        })()}

        <div className="ec-body">
          {/* STEP 1: all SOS cases */}
          {!sos && (
            <>
              <div className="ec-list-head">
                <h3 className="ec-section-title">
                  Active SOS Cases
                </h3>

                <span className="ec-pill is-live">
                  Live updates
                </span>
              </div>

              {activeCases.length === 0 && (
                <div className="ec-empty">
                  No active SOS cases.
                </div>
              )}

              {activeCases.map((item) => (
                <CaseCard
                  key={item.id}
                  sos={item}
                  onOpen={open}
                />
              ))}

              {closedCases.length > 0 && (
                <>
                  <h3 className="ec-section-title">
                    Closed cases
                  </h3>

                  {closedCases.map((item) => (
                    <CaseCard
                      key={item.id}
                      sos={item}
                      onOpen={open}
                    />
                  ))}
                </>
              )}
            </>
          )}

          {/* STEP 2 and STEP 3 */}
          {sos && (
            <>
              <button
                type="button"
                className="ec-back"
                onClick={() => open(null)}
              >
                ← Back to Active Cases
              </button>

              {sos.status === 'resolved' && (
                <div className="ec-done" role="status">
                  <span className="ec-tick" aria-hidden="true">
                    ✓
                  </span>

                  <div>
                    <strong>Case resolved by Admin</strong>
                    <span>
                      The case is closed. Student feedback did not
                      close it automatically.
                    </span>
                  </div>
                </div>
              )}

              {disputed && active && (
                <div className="ec-error" role="alert">
                  <strong>
                    URGENT: Student reports that staff has NOT arrived.
                  </strong>

                  <p>
                    Contact the student and assigned staff, then
                    arrange alternate help if needed.
                  </p>
                </div>
              )}

              {sos.status === 'closed_unconfirmed' && (
                <div className="ec-error" role="status">
                  Case closed without student confirmation.
                </div>
              )}

              {repeats > 0 && active && (
                <p className="ec-error">
                  Student pressed SOS again ({repeats}).
                </p>
              )}

              {assigned && (
                <div className="ec-section">
                  <h3 className="ec-section-title">
                    Assigned staff
                  </h3>

                  <strong className="ec-place">
                    {assigned.name}
                  </strong>

                  <p
                    className={
                      assigned.stage === 'disputed'
                        ? 'ec-error'
                        : 'ec-hint'
                    }
                  >
                    {STAGE_LABELS[assigned.stage] ||
                      assigned.stage}
                  </p>
                </div>
              )}

              {sos.description && (
                <div className="ec-section">
                  <h3 className="ec-section-title">
                    Description
                  </h3>

                  <p>{sos.description}</p>
                </div>
              )}

              {latest && (
                <div className="ec-section">
                  <h3 className="ec-section-title">
                    Student response
                  </h3>

                  <div className={needsMoreHelp ? 'ec-error' : 'ec-done'}>
                    {!needsMoreHelp && (
                      <span className="ec-tick" aria-hidden="true">✓</span>
                    )}
                    <div>
                      <strong>
                        {OUTCOMES[latest.outcome] ||
                          latest.outcome}
                      </strong>

                      {latest.furtherAssistance
                        ? ' · Further assistance requested'
                        : ''}
                    </div>
                  </div>

                  <p className="ec-hint">
                    Help received: {latest.helpReceived ? 'Yes' : 'No'}
                  </p>

                  {latest.description && (
                    <p>{latest.description}</p>
                  )}

                  {needsMoreHelp && active && (
                    <p className="ec-error" role="alert">
                      Do not resolve this case yet. The student
                      reported that the issue is not fully solved
                      or requested more assistance.
                    </p>
                  )}
                </div>
              )}

              {cancelPending && active && (
                <div className="ec-section">
                  <h3 className="ec-section-title">
                    Cancellation requested
                  </h3>

                  <p className="ec-error">
                    {sos.cancellation.reason}
                  </p>

                  <div className="ec-actions">
                    {['approved', 'rejected'].map((decision) => (
                      <button
                        key={decision}
                        type="button"
                        className="ec-btn"
                        disabled={busy}
                        onClick={() =>
                          run(
                            () =>
                              reviewCancellation(
                                sos.id,
                                decision,
                                note
                              ),
                            () => setNote('')
                          )
                        }
                      >
                        {decision === 'approved'
                          ? 'Approve cancellation'
                          : 'Reject, keep open'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="ec-section">
                <h3 className="ec-section-title">
                  Student Information
                </h3>

                {isNew ? (
                  <StudentCard student={student} />
                ) : (
                  <>
                    <button
                      type="button"
                      className="ec-more"
                      aria-expanded={showInfo}
                      onClick={() =>
                        setShowInfo((value) => !value)
                      }
                    >
                      {showInfo
                        ? 'Show Less ↑'
                        : 'Show More ↓'}
                    </button>

                    {showInfo && (
                      <StudentCard student={student} />
                    )}
                  </>
                )}
              </div>

              <div className="ec-section">
                <h3 className="ec-section-title">
                  Location
                </h3>

                <strong className="ec-place">
                  {show(location.place)}
                </strong>

                <p className="ec-hint">
                  Student&apos;s reported GPS location
                </p>

                {location.mapUrl && (
                  <a
                    className="ec-map"
                    href={location.mapUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open location map ↗
                  </a>
                )}
              </div>

              {active && (
                <div className="ec-section">
                  <h3 className="ec-section-title">
                    Admin Actions
                  </h3>

                  <div className="ec-actions">
                    {isNew ? (
                      <button
                        type="button"
                        className="ec-btn ec-btn--primary"
                        disabled={busy}
                        onClick={() =>
                          run(() => markSeen(sos.id))
                        }
                      >
                        {busy
                          ? 'Processing...'
                          : 'Accept & Mark as Seen'}
                      </button>
                    ) : canAssign && (
                      <button
                        type="button"
                        className="ec-btn ec-btn--primary"
                        aria-expanded={showAssign}
                        onClick={() =>
                          setShowAssign((value) => !value)
                        }
                      >
                        {assigned
                          ? 'Assign another staff'
                          : 'Assign Staff'}
                      </button>
                    )}

                    {!isNew && canResolve && (
                      <button
                        type="button"
                        className="ec-btn ec-btn--primary"
                        disabled={busy}
                        onClick={() =>
                          run(() => resolve(sos.id, note.trim()))
                        }
                      >
                        ✓ Resolve Case
                      </button>
                    )}

                    <button
                      type="button"
                      className="ec-btn"
                      disabled={busy || !student.phone}
                      onClick={() =>
                        call('student', student.phone)
                      }
                    >
                      Call Student
                    </button>

                    {!isNew && (
                      <button
                        type="button"
                        className="ec-btn"
                        disabled={busy || !staffPhone}
                        onClick={() =>
                          call('staff', staffPhone)
                        }
                      >
                        Call Staff
                      </button>
                    )}

                    <button
                      type="button"
                      className={`ec-btn ${
                        isNew ? '' : 'ec-btn--wide'
                      }`}
                      disabled={busy || !SECURITY?.phone}
                      onClick={() =>
                        call('security', SECURITY?.phone)
                      }
                    >
                      Call Security
                    </button>
                  </div>

                  {!isNew && reassignReason && (
                    <p className="ec-error" role="alert">{reassignReason}</p>
                  )}

                  {showAssign && !isNew && canAssign && (
                    <div>
                      {staffList === null && (
                        <p className="ec-hint">
                          Loading staff...
                        </p>
                      )}

                      {staffList?.length === 0 && (
                        <p className="ec-hint">
                          No active staff found.
                        </p>
                      )}

                      {staffList?.map((person) => (
                        <button
                          key={person.id}
                          type="button"
                          className="ec-btn ec-btn--wide"
                          disabled={
                            busy || person.id === assigned?.id
                          }
                          onClick={() =>
                            run(
                              () =>
                                assignStaff(
                                  sos.id,
                                  person.id
                                ),
                              () => setShowAssign(false)
                            )
                          }
                        >
                          {person.name} ·{' '}
                          {person.online ? 'Online' : 'Offline'} ·{' '}
                          {person.openEmergencies} open
                          {person.id === assigned?.id
                            ? ' (assigned)'
                            : ''}
                        </button>
                      ))}
                    </div>
                  )}

                  <label className="ec-hint">
                    Priority{' '}
                    <select
                      value={sos.priority || ''}
                      disabled={busy}
                      onChange={(e) =>
                        e.target.value &&
                        run(() =>
                          setPriority(
                            sos.id,
                            e.target.value
                          )
                        )
                      }
                    >
                      <option value="">Not set</option>
                      <option>Critical</option>
                      <option>High</option>
                      <option>Moderate</option>
                    </select>
                  </label>

                  {!isNew && !canResolve && (
                    <>
                      <textarea
                        rows={2}
                        maxLength={500}
                        value={note}
                        style={{ width: '100%' }}
                        placeholder="Case note (required to close without confirmation)"
                        onChange={(e) =>
                          setNote(e.target.value)
                        }
                      />

                      <button
                        type="button"
                        className="ec-btn ec-btn--wide"
                        disabled={
                          busy || note.trim().length < 3
                        }
                        onClick={() =>
                          run(() =>
                            closeUnconfirmed(
                              sos.id,
                              note.trim()
                            )
                          )
                        }
                      >
                        Close without confirmation
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Timeline */}
              {sos.status !== 'sent' && (
                <div className="ec-section">
                  <h3 className="ec-section-title">
                    Emergency Timeline
                  </h3>

                  <ol className="ec-timeline">
                    {events
                      .filter((event) => event.type !== 'reminder')
                      .map((event, index) => (
                        <li
                          key={`${event.type}-${event.at}-${index}`}
                          className="ec-step is-done"
                        >
                          <span className="ec-step-num">
                            {index + 1}
                          </span>

                          <div>
                            <div>
                              {EVENT_LABELS[event.type] ||
                                event.type}
                            </div>

                            {event.note && (
                              <div className="ec-hint">
                                {event.note}
                              </div>
                            )}

                            <span className="ec-step-time">
                              {clock(event.at)}
                              {event.by ? ` · ${event.by}` : ''}
                            </span>
                          </div>
                        </li>
                      ))}
                  </ol>
                </div>
              )}

              {!isOpen(sos) && (
                <button
                  type="button"
                  className="ec-btn ec-btn--wide"
                  disabled={busy}
                  onClick={() =>
                    run(() =>
                      downloadSosSummary(sos.id, sos.ref)
                    )
                  }
                >
                  Download summary PDF
                </button>
              )}

              {!live && (
                <p className="ec-hint">
                  This case is no longer in the live list.
                </p>
              )}

              {error && (
                <p className="ec-error" role="alert">
                  {error}
                </p>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
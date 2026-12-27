
import { useCallback, useEffect, useState } from 'react';
import {
  loadAssignedSos,
  sosStaffStep,
  logStaffSosCall,
  sendStaffSosLocation,
  loadSosContacts,
} from '../api';
import { connectAlerts } from '../realtime';
import '../student/student.css';
import '../admin/emergency.css';

const STAGES = {
  assigned: ['Waiting for your response', 'is-red'],
  accepted: ['You accepted', 'is-yellow'],
  approaching: ['You are approaching', 'is-blue'],
  arrived: ['You reported arrival', 'is-blue'],
  confirmed: ['Arrival confirmed', 'is-green'],
  disputed: ['Arrival disputed', 'is-red'],
};

// Next step buttons per stage (matches the backend's allowed transitions).
const STEPS = {
  assigned: [['accept', 'Accept assignment']],
  accepted: [['approaching', 'Mark as approaching'], ['arrived', 'I have arrived']],
  approaching: [['arrived', 'I have arrived']],
  disputed: [['approaching', 'Mark as approaching'], ['arrived', 'I have arrived']],
};

const CLOSED_TEXT = {
  resolved: 'Admin has resolved this case. No further action is needed.',
  closed_unconfirmed: 'Admin has closed this case. No further action is needed.',
  cancelled: 'This emergency was cancelled. No further action is needed.',
};

const OUTCOMES = {
  fully_solved: 'Fully solved',
  partially_solved: 'Partially solved',
  not_solved: 'Not solved',
};

// Timeline built from the times the backend sends for this case (oldest first).
function timelineOf(item) {
  const staff = item.staff || {};
  return [
    [item.createdAt, 'Student triggered SOS'],
    [staff.assignedAt, 'Assigned to you'],
    [staff.acceptedAt, 'You accepted'],
    [staff.approachingAt, 'You are approaching'],
    [staff.nearbyAt, 'GPS: you are nearby (signal only)'],
    [staff.arrivedAt, 'You reported arrival'],
    [staff.confirmedAt, 'Student confirmed arrival'],
    ...(item.problemSolvedResponses || []).map((r) => [r.submittedAt, 'Student sent a response']),
  ]
    .filter(([at]) => at)
    .sort((a, b) => new Date(a[0]) - new Date(b[0]));
}

const getId = (item) => item?.id || item?._id || item?.sosId || '';
const getStage = (item) => item?.staff?.stage || item?.stage || 'assigned';
const getStudent = (item) => item?.student || {};
const getName = (item) => {
  const student = getStudent(item);
  return student.name || student.fullName || item?.studentName || 'Student';
};
const getPhone = (item) => {
  const student = getStudent(item);
  return student.phone || student.mobile || student.mobileNumber || '';
};
const getPlace = (item) =>
  item?.place ||
  item?.location?.place ||
  item?.location?.address ||
  'Location not shared';

function getCoordinates() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Location is not supported by this device.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({
        lat: coords.latitude,
        lng: coords.longitude,
        accuracy: coords.accuracy,
      }),
      (error) => reject(new Error(
        error.code === 1
          ? 'Location permission was denied.'
          : 'Could not get your current location.'
      )),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  });
}

export default function StaffSos({ user }) {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [connection, setConnection] = useState('connecting');
  const [contactById, setContactById] = useState({});
  const [closed, setClosed] = useState({}); // cases closed while this page is open

  const refresh = useCallback(async () => {
    const result = await loadAssignedSos();

    if (result.error) {
      setError(result.error);
      return;
    }

    const list =
      result.alerts ||
      result.assignments ||
      result.sos ||
      result.items ||
      [];

    setCases(Array.isArray(list) ? list : []);
    setError('');
  }, []);

  useEffect(() => {
    let mounted = true;

    const firstLoad = async () => {
      setLoading(true);
      await refresh();
      if (mounted) setLoading(false);
    };

    firstLoad();

    const live = connectAlerts({
      onStatus: (status) => {
        if (mounted) setConnection(status);
        if (status === 'online') refresh();
      },
      onCleared: () => refresh(),
      onSos: (sos) => {
        if (mounted && CLOSED_TEXT[sos.status]) {
          setClosed((old) => ({ ...old, [sos.id]: sos }));
          setMessage('');
        }
        refresh();
      },
      onSosActive: () => refresh(),
      onExpired: () => {
        if (mounted) setError('Your session expired. Please sign in again.');
      },
    });

    const onFocus = () => refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      mounted = false;
      live.close();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const updateStep = async (item, step) => {
    const id = getId(item);
    if (!id || busyId) return;

    setBusyId(id);
    setError('');
    setMessage('');

    try {
      const result = await sosStaffStep(id, step);

      if (result.error) {
        if (result.status === 409) await refresh();
        setError(result.error);
        return;
      }

      setMessage('Emergency status updated.');
      await refresh();
    } catch {
      setError('Could not update the emergency. Please try again.');
    } finally {
      setBusyId('');
    }
  };

  const callStudent = async (item) => {
    const id = getId(item);
    let phone = getPhone(item);

    setBusyId(id);
    setError('');
    setMessage('');

    try {
      if (!phone) {
        let contacts = contactById[id];

        if (!contacts) {
          const result = await loadSosContacts(id);

          if (result.error) {
            setError(result.error);
            return;
          }

          contacts = result.contacts || result;
          setContactById((old) => ({ ...old, [id]: contacts }));
        }

        phone =
          contacts?.student?.phone ||
          contacts?.student?.mobile ||
          contacts?.studentPhone ||
          '';
      }

      if (!phone) {
        setError('Student phone number is not available.');
        return;
      }

      const logged = await logStaffSosCall(id, 'student');

      if (logged.error) {
        setError(logged.error);
        return;
      }

      window.location.href = `tel:${String(phone).replace(/[^\d+]/g, '')}`;
    } catch {
      setError('Could not prepare the student call.');
    } finally {
      setBusyId('');
    }
  };

  const callAdmin = async (item) => {
    const id = getId(item);
    setBusyId(id);
    setError('');

    try {
      let contacts = contactById[id];

      if (!contacts) {
        const result = await loadSosContacts(id);

        if (result.error) {
          setError(result.error);
          return;
        }

        contacts = result.contacts || result;
        setContactById((old) => ({ ...old, [id]: contacts }));
      }

      const phone =
        contacts?.admin?.phone ||
        contacts?.adminPhone ||
        contacts?.adminDesk?.phone ||
        '';

      if (!phone) {
        setError('Admin desk number is not available.');
        return;
      }

      const logged = await logStaffSosCall(id, 'admin');

      if (logged.error) {
        setError(logged.error);
        return;
      }

      window.location.href = `tel:${String(phone).replace(/[^\d+]/g, '')}`;
    } catch {
      setError('Could not prepare the admin call.');
    } finally {
      setBusyId('');
    }
  };

  const shareLocation = async (item) => {
    const id = getId(item);
    setBusyId(id);
    setError('');
    setMessage('');

    try {
      const location = await getCoordinates();
      const result = await sendStaffSosLocation(id, location);

      if (result.error) {
        setError(result.error);
        return;
      }

      setMessage('Your location was shared for this active assignment.');
    } catch (err) {
      setError(err.message || 'Could not share your location.');
    } finally {
      setBusyId('');
    }
  };

  return (
    // "sd" + "ec-" classes: same styling as the admin SOS popup (admin/emergency.css).
    <div className="sd" style={{ display: 'block', minHeight: 0, background: 'transparent' }}>
      <div className="ec-modal ec-modal--case" style={{ width: '100%', maxHeight: 'none' }}>
        <div className="ec-head">
          <div className="ec-head-top">
            <span className="ec-brand">SENTRA EMERGENCY</span>
            <span className={`ec-pill ${connection === 'online' ? 'is-live' : 'is-yellow'}`}>
              {connection === 'online' ? '● Live' : `● ${connection}`}
            </span>
          </div>
          <h2 className="ec-title">Emergency assignments</h2>
          <p className="ec-sub">Respond to SOS cases assigned to you.</p>
          <div className="ec-count">
            <b>{cases.length}</b> active
          </div>
        </div>

        <div className="ec-body">
          <div className="ec-list-head">
            <h3 className="ec-section-title">Your cases</h3>
            <button type="button" className="ec-btn" onClick={refresh} disabled={loading}>
              Refresh
            </button>
          </div>

          {error && <div className="ec-error" role="alert">{error}</div>}
          {message && <div className="ec-done" role="status">{message}</div>}

          {Object.values(closed).map((item) => (
            <div className="ec-done" role="status" key={item.id}>
              <span className="ec-tick" aria-hidden="true">✓</span>
              <div>
                <strong>Case closed: {item.ref}</strong>
                <span>{CLOSED_TEXT[item.status]}</span>
              </div>
            </div>
          ))}

          {loading ? (
            <div className="ec-empty">Loading assigned emergencies…</div>
          ) : cases.length === 0 ? (
            <div className="ec-empty">
              No active SOS assignments. New assignments will appear here.
            </div>
          ) : (
            cases.map((item) => {
              const id = getId(item);
              const stage = getStage(item);
              const [stageLabel, tone] = STAGES[stage] || [stage, 'is-blue'];
              const busy = busyId === id;
              const student = getStudent(item);
              const location = item.location || {};
              const lat = location.lat ?? location.latitude;
              const lng = location.lng ?? location.longitude;
              const hasMap = lat != null && lng != null;
              const reply = item.problemSolvedResponses?.at(-1);
              const allGood = reply?.outcome === 'fully_solved' && !reply.furtherAssistance;

              return (
                <article key={id} className={`ec-card ${stage === 'confirmed' ? 'is-green' : 'is-red'}`}>
                  <div className="ec-card-top">
                    <span>SOS · {item.ref || id.slice(-6)}</span>
                    <span className={`ec-pill ${tone}`}>{stageLabel}</span>
                  </div>
                  <h4 className="ec-card-name">{getName(item)}</h4>
                  <p className="ec-card-meta">
                    {[student.department, student.year].filter(Boolean).join(' · ') ||
                      'Department not available'}
                  </p>
                  <p className="ec-card-loc">📍 {getPlace(item)}</p>
                  {hasMap && (
                    <a
                      className="ec-map"
                      href={`https://www.google.com/maps?q=${lat},${lng}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open map ↗
                    </a>
                  )}
                  {item.description && <p className="ec-card-loc">“{item.description}”</p>}

                  <div className="ec-tags">
                    {stage === 'arrived' && (
                      <span className="ec-pill is-blue">Waiting for student confirmation</span>
                    )}
                  </div>

                  {reply && (
                    <div className={allGood ? 'ec-done' : 'ec-error'} role="status">
                      {allGood && <span className="ec-tick" aria-hidden="true">✓</span>}
                      <div>
                        <strong>Student response: {OUTCOMES[reply.outcome]}</strong>
                        <span style={{ display: 'block' }}>“{reply.description}”</span>
                        <span style={{ display: 'block' }}>
                          {reply.furtherAssistance
                            ? 'Student needs further assistance. Contact the Admin desk.'
                            : 'Waiting for Admin to close the case.'}
                        </span>
                      </div>
                    </div>
                  )}

                  {stage === 'disputed' && (
                    <div className="ec-error" role="alert">
                      Student reports that you have not arrived. Contact the student and Admin now.
                    </div>
                  )}

                  <div className="ec-actions">
                    {(STEPS[stage] || []).map(([step, label]) => (
                      <button
                        key={step}
                        type="button"
                        className="ec-btn ec-btn--primary"
                        disabled={busy}
                        onClick={() => updateStep(item, step)}
                      >
                        {busy ? 'Please wait…' : label}
                      </button>
                    ))}
                    <button type="button" className="ec-btn" disabled={busy} onClick={() => callStudent(item)}>
                      Call student
                    </button>
                    <button type="button" className="ec-btn" disabled={busy} onClick={() => callAdmin(item)}>
                      Call Admin desk
                    </button>
                    <button
                      type="button"
                      className="ec-btn ec-btn--wide"
                      disabled={busy}
                      onClick={() => shareLocation(item)}
                    >
                      Share my location
                    </button>
                  </div>

                  <p className="ec-hint">
                    Location sharing is optional. GPS does not change your arrival status.
                  </p>

                  <h3 className="ec-section-title">Emergency Timeline</h3>
                  <ol className="ec-timeline">
                    {timelineOf(item).map(([at, label], index) => (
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
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

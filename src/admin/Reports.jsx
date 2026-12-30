
import { useEffect, useMemo, useState } from 'react';
import { CATS, STATUSES, loadStaffList, assignIncident, updateIncident, downloadAttachment, reopenIncident, exportReports } from '../api';
import StickyNotes from '../components/StickyNotes';

export default function Reports({ items, onRefresh, initialId  }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState('');
  const [selected, setSelected] = useState(initialId || null);
  const [staff, setStaff] = useState([]);
  const [staffError, setStaffError] = useState('');
  const [staffLoading, setStaffLoading] = useState(true);
  const [assigning, setAssigning] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    loadStaffList().then((r) => {
      if (!active) return;
      if (r.error) setStaffError(r.error);
      else setStaff(r.staff);
      setStaffLoading(false);
    });

    return () => { active = false; };
  }, []);

  const reports = useMemo(() => {
    const q = search.trim().toLowerCase();

    return items.filter((r) => {
      const matchesSearch = !q ||
        [r.id, r.title, r.category, r.location]
          .some((v) => String(v || '').toLowerCase().includes(q));

      const matchesStatus = !status || r.status === status;
      const matchesCategory = !category || r.category === category;
      const matchesPriority = !priority || r.priority === priority;

      return matchesSearch && matchesStatus && matchesCategory && matchesPriority;
    });
  }, [items, search, status, category, priority]);

  const [exporting, setExporting] = useState('');
  const [exportError, setExportError] = useState('');

  const doExport = async (format) => {
    setExporting(format);
    setExportError('');
    const r = await exportReports(format, reports.map((x) => x.id));
    if (r.error) setExportError(r.error);
    setExporting('');
  };

  const current = items.find((r) => r.id === selected);

  const [draft, setDraft] = useState({}); // only the fields the admin has changed
  const [saving, setSaving] = useState(false);
  const [reviewMsg, setReviewMsg] = useState('');
  const [reviewErr, setReviewErr] = useState('');

  useEffect(() => {
    setDraft({});
    setReviewMsg('');
    setReviewErr('');
  }, [selected]);

  const edit = (patch) => {
    setDraft((d) => ({ ...d, ...patch }));
    setReviewMsg('');
    setReviewErr('');
  };

  const saveReview = async () => {
    const patch = {};
    if (draft.status && draft.status !== current.status) patch.status = draft.status;
    if (draft.category && draft.category !== current.category) patch.category = draft.category;
    if (draft.outcome !== undefined && draft.outcome.trim() !== (current.outcome || '')) {
      patch.outcome = draft.outcome.trim();
    }
    if (!Object.keys(patch).length) return setReviewErr('Nothing to update.');
    if (patch.status === 'Resolved' && !(patch.outcome ?? current.outcome)) {
      return setReviewErr('Write the outcome before resolving the report.');
    }

    setSaving(true);
    setReviewErr('');
    const r = await updateIncident(current.id, patch);
    if (r.error) {
      setReviewErr(r.error);
    } else {
      await onRefresh();
      setDraft({});
      setReviewMsg('Changes saved.');
    }
    setSaving(false);
  };

  const openEvidence = async () => {
    setReviewErr('');
    const r = await downloadAttachment(current.id, current.file);
    if (r?.error) setReviewErr(r.error);
  };

  const reopen = async () => {
    setSaving(true);
    setReviewMsg('');
    setReviewErr('');
    const r = await reopenIncident(current.id);
    if (r.error) {
      setReviewErr(r.error);
    } else {
      await onRefresh();
      setDraft({});
      setReviewMsg('Report reopened.');
    }
    setSaving(false);
  };

  const assign = async (staffId) => {
    if (!current || !staffId || assigning) return;

    setAssigning(true);
    setMessage('');
    setError('');

    const r = await assignIncident(current.id, staffId);

    if (r.error) {
      setError(r.error);
    } else {
      setMessage(
        r.alert?.delivered
          ? `${r.message}. Staff alert delivered to ${r.alert.delivered} active device(s).`
          : `${r.message}. Staff will receive the task when they come online.`
      );
      await onRefresh();
      await loadStaffList().then((result) => {
        if (!result.error) setStaff(result.staff);
      });
    }

    setAssigning(false);
  };

  const formatDate = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
  };

  return (
    <>
      <div className="sd-top">
        <div>
          <h1>Reports management</h1>
          <p className="sd-muted">
            Review incidents, monitor response time and assign reports to staff.
          </p>
        </div>
      </div>

      <section className="sd-box">
        <h3 className="sd-r-title">Find reports</h3>

        <div className="sd-ad-filters">
          <label>
            Search
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Reference, title, category or location"
            />
          </label>

          <label>
            Status
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>

          <label>
            Category
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All categories</option>
              {CATS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>

          <label>
            Priority
            <select value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="">All priorities</option>
              <option value="High">High</option>
              <option value="Normal">Normal</option>
            </select>
          </label>
        </div>

        <p className="sd-muted">
          Showing {reports.length} of {items.length} reports
        </p>

        <p>
          {['csv', 'pdf'].map((f) => (
            <button key={f} type="button" className="sd-btn sd-btn-outline sd-small" style={{ marginRight: 8 }}
              disabled={!!exporting || !reports.length} onClick={() => doExport(f)}>
              {exporting === f ? 'Preparing…' : 'Export ' + f.toUpperCase()}
            </button>
          ))}
        </p>
        {exportError && <p className="sd-error" role="alert">{exportError}</p>}
      </section>

      <section className="sd-box">
        <h3 className="sd-r-title">All reports</h3>

        <div className="tw">
          <table className="sd-m-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Incident</th>
                <th>Category</th>
                <th>Priority</th>
                <th>Status</th>
                <th>SLA</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {reports.map((r) => (
                <tr key={r.id} className={selected === r.id ? 'is-sel' : ''}>
                  <td>{r.id}</td>
                  <td className="sd-wrap">{r.title}</td>
                  <td>{r.category}</td>
                  <td>
                    <span className={r.priority === 'High' ? 'sd-sla is-late' : 'sd-sla'}>
                      {r.priority || 'Normal'}
                    </span>
                  </td>
                  <td>{r.status}</td>
                  <td>
                    {r.status === 'Pending'
                      ? <span className={'sd-sla' + (r.slaBreached ? ' is-late' : '')}>
                          {r.pendingHours ?? 0}h {r.slaBreached ? '· Breached' : '· Within SLA'}
                        </span>
                      : '—'}
                  </td>
                  <td>
                    <button
                      className="sd-btn sd-btn-outline sd-small"
                      onClick={() => {
                        setSelected(r.id);
                        setMessage('');
                        setError('');
                      }}
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!reports.length && (
          <p className="sd-muted">No reports match the selected filters.</p>
        )}
      </section>

      {current && (
        <section className="sd-box" aria-label="Report details">
          <div className="sd-top">
            <div>
              <h2>{current.id}</h2>
              <p className="sd-muted">{current.title}</p>
            </div>
            <button className="sd-btn sd-btn-outline" onClick={() => setSelected(null)}>
              Close details
            </button>
          </div>

          <p><strong>Category:</strong> {current.category}</p>
          <p><strong>Status:</strong> {current.status}</p>
          <p><strong>Priority:</strong> {current.priority || 'Normal'}</p>
          <p><strong>Location:</strong> {current.location || 'Not provided'}</p>
          <p><strong>Incident date:</strong> {current.date || '—'} {current.time || ''}</p>
          <p><strong>Submitted:</strong> {formatDate(current.submittedAt)}</p>
          <p><strong>Description:</strong></p>
          <p>{current.description}</p>

          <p>
            <strong>Reporter:</strong>{' '}
            {current.anon ? 'Identity withheld (anonymous)' : (current.who || 'Not available')}
          </p>

          <p><strong>Assigned staff:</strong> {current.assignee || 'Not assigned'}</p>

          {current.outcome && (
            <p><strong>Outcome:</strong> {current.outcome}</p>
          )}

          {current.feedback && (
            <p>
              <strong>Reporter feedback:</strong>{' '}
              {current.feedback.satisfied ? 'Satisfied' : `Not resolved: ${current.feedback.comment}`}
            </p>
          )}

          {current.reopenRequested && (
            <p>
              <button type="button" className="sd-btn sd-btn-accent" disabled={saving} onClick={reopen}>
                Reopen report
              </button>
            </p>
          )}

          {current.file && (
            <p>
              <strong>Evidence attachment:</strong> {current.file}{' '}
              <button type="button" className="sd-btn sd-btn-outline sd-small" onClick={openEvidence}>
                Download
              </button>
            </p>
          )}

          <StickyNotes key={[current.id, current.status, current.category, current.assignedTo].join()} refId={current.id} />

          <div className="sd-divider" />

          <h3>Review and update</h3>

          <div className="sd-ad-filters">
            <label>
              Status
              <select
                value={draft.status ?? current.status}
                disabled={saving}
                onChange={(e) => edit({ status: e.target.value })}
              >
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>

            <label>
              Category
              <select
                value={draft.category ?? current.category}
                disabled={saving}
                onChange={(e) => edit({ category: e.target.value })}
              >
                {CATS.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
          </div>

          {(draft.status ?? current.status) === 'Resolved' && (
            <label>
              Outcome (the reporter may see this)
              <textarea
                rows="3"
                value={draft.outcome ?? current.outcome ?? ''}
                disabled={saving}
                onChange={(e) => edit({ outcome: e.target.value })}
              />
            </label>
          )}

          <p>
            <button type="button" className="sd-btn sd-btn-accent" disabled={saving} onClick={saveReview}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </p>
          {reviewMsg && <p role="status">{reviewMsg}</p>}
          {reviewErr && <p className="sd-error" role="alert">{reviewErr}</p>}

          <div className="sd-divider" />

          <h3>Assign to staff</h3>

          {current.status === 'Resolved' ? (
            <p className="sd-muted">Resolved reports cannot be assigned.</p>
          ) : (
            <>
              {staffLoading && <p className="sd-muted">Loading staff list…</p>}
              {staffError && <p className="sd-error" role="alert">{staffError}</p>}

              {!staffLoading && !staffError && (
                <label>
                  Select staff member
                  <select
                    defaultValue=""
                    disabled={assigning || staff.length === 0}
                    onChange={(e) => {
                      if (e.target.value) assign(e.target.value);
                    }}
                  >
                    <option value="">Choose an active staff member</option>
                    {staff.map((s) => (
                      <option
                        key={s.id}
                        value={s.id}
                        disabled={s.id === current.assignedTo}
                      >
                        {s.name} · {s.openTasks} open task(s)
                        {s.id === current.assignedTo ? ' · Currently assigned' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {assigning && <p className="sd-muted">Assigning report…</p>}
              {message && <p role="status">{message}</p>}
              {error && <p className="sd-error" role="alert">{error}</p>}
            </>
          )}
        </section>
      )}
    </>
  );
}

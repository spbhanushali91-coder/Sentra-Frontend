
import { useEffect, useRef, useState } from 'react';
import { CATS } from '../api';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const DRAFT_PREFIX = 'sentra:student-report-draft:';

function localToday() {
  const now = new Date();
  return new Date(
    now.getTime() - now.getTimezoneOffset() * 60000
  ).toISOString().slice(0, 10);
}

const emptyForm = () => ({
  title: '',
  category: '',
  date: localToday(),
  time: '',
  location: '',
  description: '',
  anon: false,
  isOngoing: '',
  isSafe: '',
  file: '',
  fileType: '',
  fileSize: 0,
});

export default function StudentReport({ user, onSubmit, onSubmitted }) {
  const draftKey = DRAFT_PREFIX + user.id;

  const [form, setForm] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(draftKey));
      return saved
        ? {
            ...emptyForm(),
            ...saved,
            file: '',
            fileType: '',
            fileSize: 0,
          }
        : emptyForm();
    } catch {
      return emptyForm();
    }
  });

  const [selectedFile, setSelectedFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [draftMessage, setDraftMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const fileInput = useRef(null);

  useEffect(() => {
    try {
      const { file, fileType, fileSize, ...safeDraft } = form;
      sessionStorage.setItem(draftKey, JSON.stringify(safeDraft));
    } catch {
      // Draft storage is best-effort.
    }
  }, [form, draftKey]);

  const update = (field, value) => {
    setForm(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: '' }));
  };

  const handleFile = event => {
    const file = event.target.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith('image/');
    const isPdf =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf');

    if (!isImage && !isPdf) {
      setErrors(current => ({
        ...current,
        file: 'Choose an image or PDF file.',
      }));
      event.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setErrors(current => ({
        ...current,
        file: 'The file must be 5 MB or smaller.',
      }));
      event.target.value = '';
      return;
    }

    setSelectedFile(file);
    setForm(current => ({
      ...current,
      file: file.name,
      fileType: file.type,
      fileSize: file.size,
    }));

    setErrors(current => ({ ...current, file: '' }));
  };

  const removeFile = () => {
    setSelectedFile(null);

    setForm(current => ({
      ...current,
      file: '',
      fileType: '',
      fileSize: 0,
    }));

    if (fileInput.current) {
      fileInput.current.value = '';
    }
  };

  const saveDraft = () => {
    try {
      const { file, fileType, fileSize, ...safeDraft } = form;

      sessionStorage.setItem(
        draftKey,
        JSON.stringify(safeDraft)
      );

      setDraftMessage('Draft saved in this browser session.');
    } catch {
      setDraftMessage('Draft could not be saved.');
    }
  };

  const submit = event => {
    event.preventDefault();

    const nextErrors = {};

    if (form.title.trim().length < 5) {
      nextErrors.title = 'Enter a title of at least 5 characters.';
    }

    if (!form.category) {
      nextErrors.category = 'Select an incident category.';
    }

    if (!form.date) {
      nextErrors.date = 'Select the incident date.';
    } else if (form.date > localToday()) {
      nextErrors.date = 'Incident date cannot be in the future.';
    }

    if (!form.location.trim()) {
      nextErrors.location = 'Enter where the incident happened.';
    }

    if (form.description.trim().length < 20) {
      nextErrors.description =
        'Add at least 20 characters describing what happened.';
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length) {
      const firstFieldId = {
        title: 'sd-title',
        category: 'sd-category',
        date: 'sd-date',
        location: 'sd-location',
        description: 'sd-description',
      }[Object.keys(nextErrors)[0]];

      document.getElementById(firstFieldId)?.focus();
      return;
    }

    try {
      const reportId = onSubmit({
        ...form,
        title: form.title.trim(),
        location: form.location.trim(),
        description: form.description.trim(),
        file: selectedFile?.name || '',
        fileType: selectedFile?.type || '',
        fileSize: selectedFile?.size || 0,
      });

      setSubmitted(true);
      sessionStorage.removeItem(draftKey);
      onSubmitted(reportId);
    } catch {
      setErrors(current => ({
        ...current,
        submit: 'Unable to submit the report. Please try again.',
      }));
    }
  };

  return (
    <div className="sd-report-page">
      <div className="sd-page-heading">
        <div>
          <h1>Report an incident</h1>
          <p className="sd-muted">
            Share the details below. Required fields are marked with an asterisk.
          </p>
        </div>
      </div>

      <form onSubmit={submit} noValidate>
        <div className="sd-report-grid">

          <div className="sd-report-main-column">

            <section
              className="sd-box sd-form-card"
              aria-labelledby="sd-incident-heading"
            >
              <div className="sd-card-heading">
                <div>
                  <h2 id="sd-incident-heading">
                    Incident information
                  </h2>
                  <p className="sd-muted">
                    Provide clear details so the appropriate team can review your report.
                  </p>
                </div>
              </div>

              <div className="sd-form-grid">

                <div className="sd-field sd-field-full">
                  <label htmlFor="sd-title">
                    Incident title <span>*</span>
                  </label>
                  <input
                    id="sd-title"
                    value={form.title}
                    onChange={e => update('title', e.target.value)}
                    placeholder="e.g. Damaged railing near the library"
                    maxLength={100}
                    aria-invalid={Boolean(errors.title)}
                  />
                  {errors.title && (
                    <p className="sd-error" role="alert">{errors.title}</p>
                  )}
                </div>

                <div className="sd-field sd-field-full">
                  <label htmlFor="sd-category">
                    Incident category <span>*</span>
                  </label>
                  <select
                    id="sd-category"
                    value={form.category}
                    onChange={e => update('category', e.target.value)}
                    aria-invalid={Boolean(errors.category)}
                  >
                    <option value="">Select a category</option>
                    {CATS.map(category => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                  {errors.category && (
                    <p className="sd-error" role="alert">{errors.category}</p>
                  )}
                </div>

                <div className="sd-field">
                  <label htmlFor="sd-date">
                    Date of incident <span>*</span>
                  </label>
                  <input
                    id="sd-date"
                    type="date"
                    max={localToday()}
                    value={form.date}
                    onChange={e => update('date', e.target.value)}
                    aria-invalid={Boolean(errors.date)}
                  />
                  {errors.date && (
                    <p className="sd-error" role="alert">{errors.date}</p>
                  )}
                </div>

                <div className="sd-field">
                  <label htmlFor="sd-time">Approximate time</label>
                  <input
                    id="sd-time"
                    type="time"
                    value={form.time}
                    onChange={e => update('time', e.target.value)}
                  />
                  <p className="sd-field-hint">Optional, if known.</p>
                </div>

                <div className="sd-field sd-field-full">
                  <label htmlFor="sd-location">
                    Incident location <span>*</span>
                  </label>
                  <input
                    id="sd-location"
                    value={form.location}
                    onChange={e => update('location', e.target.value)}
                    placeholder="Building, floor, room or campus area"
                    maxLength={160}
                    aria-invalid={Boolean(errors.location)}
                  />
                  {errors.location && (
                    <p className="sd-error" role="alert">{errors.location}</p>
                  )}
                </div>

                <div className="sd-field sd-field-full">
                  <label htmlFor="sd-description">
                    What happened? <span>*</span>
                  </label>
                  <textarea
                    id="sd-description"
                    value={form.description}
                    onChange={e => update('description', e.target.value)}
                    placeholder="Describe what happened, when it occurred and any relevant details..."
                    rows={6}
                    maxLength={3000}
                    aria-invalid={Boolean(errors.description)}
                  />
                  <div className="sd-description-meta">
                    {errors.description ? (
                      <p className="sd-error" role="alert">
                        {errors.description}
                      </p>
                    ) : (
                      <p className="sd-field-hint">
                        Please avoid including unnecessary sensitive personal information.
                      </p>
                    )}
                    <span>{form.description.length}/3000</span>
                  </div>
                </div>

              </div>
            </section>

            <section
              className="sd-box sd-form-card"
              aria-labelledby="sd-evidence-heading"
            >
              <div className="sd-card-heading">
                <div>
                  <h2 id="sd-evidence-heading">Supporting evidence</h2>
                  <p className="sd-muted">
                    Attach a relevant image or PDF if it helps explain the incident.
                  </p>
                </div>
              </div>

              <div className="sd-upload-area">
                <label className="sd-upload-label" htmlFor="sd-evidence">
                  Choose a file
                </label>

                <input
                  ref={fileInput}
                  id="sd-evidence"
                  type="file"
                  accept="image/*,.pdf,application/pdf"
                  onChange={handleFile}
                />

                <p className="sd-field-hint">
                  Images or PDF · Maximum file size 5 MB · Optional
                </p>

                {selectedFile && (
                  <div className="sd-file-row">
                    <div className="sd-file-details">
                      <strong>{selectedFile.name}</strong>
                      <span>
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                      </span>
                    </div>
                    <button
                      type="button"
                      className="sd-text-button"
                      onClick={removeFile}
                    >
                      Remove
                    </button>
                  </div>
                )}

                {!selectedFile && form.file && (
                  <p className="sd-field-hint">
                    Please select the previous attachment again before submitting.
                  </p>
                )}

                {errors.file && (
                  <p className="sd-error" role="alert">{errors.file}</p>
                )}
              </div>
            </section>

          </div>

          <aside className="sd-report-side-column">

            <section
              className="sd-box sd-form-card"
              aria-labelledby="sd-privacy-heading"
            >
              <div className="sd-card-heading">
                <h2 id="sd-privacy-heading">Privacy preferences</h2>
              </div>

              <label className="sd-toggle-row" htmlFor="sd-anonymous">
                <span>Submit anonymously</span>
                <input
                  id="sd-anonymous"
                  type="checkbox"
                  checked={form.anon}
                  onChange={e => update('anon', e.target.checked)}
                />
                <span className="sd-toggle" aria-hidden="true" />
              </label>
            </section>

            <section
              className="sd-box sd-form-card"
              aria-labelledby="sd-safety-heading"
            >
              <div className="sd-card-heading">
                <h2 id="sd-safety-heading">Safety check</h2>
              </div>

              <fieldset className="sd-choice-group">
                <legend>Is the incident still ongoing?</legend>
                <div className="sd-choice-options">
                  {['Yes', 'No'].map(value => (
                    <label
                      key={value}
                      className={'sd-choice' + (form.isOngoing === value ? ' is-selected' : '')}
                    >
                      <input
                        type="radio"
                        name="sd-ongoing"
                        value={value}
                        checked={form.isOngoing === value}
                        onChange={() => update('isOngoing', value)}
                      />
                      {value}
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="sd-choice-group">
                <legend>Are you currently safe?</legend>
                <div className="sd-choice-options">
                  {['Yes', 'No'].map(value => (
                    <label
                      key={value}
                      className={'sd-choice' + (form.isSafe === value ? ' is-selected' : '')}
                    >
                      <input
                        type="radio"
                        name="sd-safe"
                        value={value}
                        checked={form.isSafe === value}
                        onChange={() => update('isSafe', value)}
                      />
                      {value}
                    </label>
                  ))}
                </div>
              </fieldset>
            </section>

          </aside>
        </div>

        {errors.submit && (
          <p className="sd-error" role="alert">{errors.submit}</p>
        )}

        <div className="sd-form-footer">
          <p className="sd-draft-message" role="status">
            {draftMessage}
          </p>

          <div className="sd-form-actions">
            <button
              type="button"
              className="sd-btn sd-btn-outline"
              onClick={saveDraft}
              disabled={submitted}
            >
              Save draft
            </button>

            <button
              type="submit"
              className="sd-btn"
              disabled={submitted}
            >
              {submitted ? 'Submitting…' : 'Submit report'}
            </button>
          </div>
        </div>

      </form>
    </div>
  );
}

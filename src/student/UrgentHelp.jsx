import { useEffect, useRef, useState } from 'react';
import { POLICE, CONTACTS, telLink } from './emergencyContacts';
import SosPanel from './SosPanel';

// Urgent help block for the report form.
// The call buttons open the phone's dialer. Only the "Alert campus team" box (SosPanel, level 'unsafe') sends an alert.
//
// level: 'unsafe'  -> red circle (Safe = No), plus 112 in two steps
//        'ongoing' -> soft sand box with one button to call campus security
//        anything else -> renders nothing
// size:  'lg' (~170px, safety check box) or 'sm' (~120px, success popup; the form is already sent there, so the lead line changes)
// announce: true only for the live form, so the screen reader reads the lead line when it appears
//
// Numbers come only from emergencyContacts.js. If a phone is empty, its button is hidden.

// +919372873221 -> +91 93728 73221 (same format as the Awareness Hub)
const showNumber = (phone) => phone.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');

const PhoneIcon = () => (
  <svg className="sd-uh-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  </svg>
);

const NOTE_DIALER = 'Opens your phone’s dialer. This form does not send an emergency alert.';

export default function UrgentHelp({ level, size = 'lg', announce = false }) {
  const [confirm, setConfirm] = useState(false); // step 2 of the 112 call
  const openBtn = useRef(null);
  const yesBtn = useRef(null);
  const wasConfirming = useRef(false);

  // Keyboard users: move focus into the confirmation, and back to "Call 112" on cancel.
  useEffect(() => {
    if (confirm) yesBtn.current?.focus();
    else if (wasConfirming.current) openBtn.current?.focus();
    wasConfirming.current = confirm;
  }, [confirm]);

  const security = CONTACTS.find((c) => c.id === 'security');
  const secPhone = security?.phone || '';

  // Still happening (and the student said they are safe): no circle, only a calm call button.
  if (level === 'ongoing') {
    if (!secPhone) return null;
    return (
      <div className="sd-uh-soft">
        <strong>If you are in danger, call campus security.</strong>
        <a className="sd-btn" href={telLink(secPhone)} aria-label={'Call campus security, ' + showNumber(secPhone)}>
          Call campus security
        </a>
        <p className="sd-uh-number">{showNumber(secPhone)}</p>
        <p className="sd-muted">{NOTE_DIALER}</p>
      </div>
    );
  }

  if (level !== 'unsafe') return null;

  const cancel = () => setConfirm(false);
  const onConfirmKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); cancel(); } // do not close the success popup behind it
  };

  return (
    <div className={'sd-uh sd-uh-' + (size === 'sm' ? 'sm' : 'lg')}>
      <p className="sd-uh-lead" role={announce ? 'alert' : undefined}>
        {size === 'sm' ? 'You said you are not safe. Get help now.' : 'Do not wait for this form. Get help now.'}
      </p>

      {secPhone && (
        <>
          <div className="sd-uh-stage">
            <span className="sd-uh-ring sd-uh-ring-1" aria-hidden="true" />
            <span className="sd-uh-ring sd-uh-ring-2" aria-hidden="true" />
            <span className="sd-uh-ring sd-uh-ring-3" aria-hidden="true" />
            <a className="sd-uh-circle" href={telLink(secPhone)} aria-label={'Call campus security, ' + showNumber(secPhone)}>
              <PhoneIcon />
              <span>Call campus security</span>
            </a>
          </div>
          <p className="sd-uh-number">{showNumber(secPhone)}</p>
        </>
      )}
      {secPhone && <p className="sd-muted sd-uh-note">The call buttons open your phone’s dialer.</p>}

      {POLICE.phone && (
        <div className="sd-uh-police">
          {!confirm ? (
            <button ref={openBtn} type="button" className="sd-btn sd-btn-accent" onClick={() => setConfirm(true)}>
              Call {POLICE.phone}
            </button>
          ) : (
            <div role="group" aria-label="Confirm emergency call" onKeyDown={onConfirmKey}>
              <p className="sd-uh-warn">Use only for a real emergency</p>
              <div className="sd-uh-confirm">
                <a ref={yesBtn} className="sd-btn sd-btn-accent" href={telLink(POLICE.phone)}>
                  Yes, call {POLICE.phone}
                </a>
                <button type="button" className="sd-btn sd-btn-outline" onClick={cancel}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}

      <SosPanel />
    </div>
  );
}
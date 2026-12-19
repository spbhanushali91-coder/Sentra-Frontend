import { useState } from 'react';
import Modal from './Modal';
import { POLICIES, POLICY_NOTE, SAFETY_TIPS } from './awarenessData';
import { POLICE, CONTACTS, HELPLINES, telLink } from './emergencyContacts';
import './awareness.css';

// +919372873221 -> +91 93728 73221
const showNumber = (phone) => phone.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');

export default function AwarenessHub() {
  const [policy, setPolicy] = useState(null);
  const [confirmPolice, setConfirmPolice] = useState(false);
  const [copied, setCopied] = useState('');

  const copy = async (contact) => {
    try {
      await navigator.clipboard.writeText(contact.phone);
      setCopied(contact.label + ' number copied.');
    } catch {
      setCopied('Could not copy. Please note the number down.');
    }
  };

  return (
    <>
      <div className="sd-top sd-a-head">
        <div>
          <h1>Awareness hub</h1>
          <p className="sd-muted">Stay informed. Stay safe. Know where to get help.</p>
        </div>
        <div className="sd-a-police">
          <div>
            <strong>{POLICE.label}</strong>
            <p className="sd-muted">{POLICE.note}</p>
          </div>
          <button type="button" className="sd-btn sd-btn-accent" onClick={() => setConfirmPolice(true)}>
            Call {POLICE.phone}
          </button>
        </div>
      </div>

      <div className="sd-a-grid">
        <section className="sd-box" aria-labelledby="a-support">
          <h2 id="a-support" className="sd-a-title">Need help? Contact support</h2>

          <ul className="sd-a-contacts">
            {[...CONTACTS, ...HELPLINES].map((c) => (
              <li className="sd-a-contact" key={c.id}>
                <strong>{c.label}</strong>
                <p className="sd-muted">{c.note}</p>
                <div className="sd-a-bottom">
                  {c.phone ? (
                    <>
                      <p className="sd-a-number">{showNumber(c.phone)}</p>
                      <div className="sd-a-actions">
                        <a className="sd-btn" href={telLink(c.phone)} aria-label={'Call ' + c.label}>Call</a>
                        <button type="button" className="sd-btn sd-btn-outline" onClick={() => copy(c)} aria-label={'Copy ' + c.label + ' number'}>
                          Copy
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="sd-a-pending">Pending institutional information</p>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <p className="sd-muted" role="status">{copied}</p>
          <p className="sd-muted">Call opens your phone’s dialer. On a laptop, dial from your phone.</p>
        </section>

        <section className="sd-box" aria-labelledby="a-policies">
          <h2 id="a-policies" className="sd-a-title">Campus policies</h2>
          <ul className="sd-a-list">
            {POLICIES.map((p) => (
              <li className="sd-a-policy" key={p.id}>
                <strong>{p.title}</strong>
                <button type="button" className="sd-a-more" onClick={() => setPolicy(p)} aria-label={'Read more about ' + p.title}>
                  Read more
                </button>
              </li>
            ))}
          </ul>
          <p className="sd-muted">{POLICY_NOTE}</p>
        </section>
      </div>

      <section className="sd-box" aria-labelledby="a-tips">
        <h2 id="a-tips" className="sd-a-title">Safety tips</h2>
        <div className="sd-a-tips">
          {SAFETY_TIPS.map((group) => (
            <div className="sd-a-tip" key={group.id}>
              <h3>{group.title}</h3>
              <ul>
                {group.tips.map((tip) => <li key={tip}>{tip}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {policy && (
        <Modal title={policy.title} onClose={() => setPolicy(null)}>
          <h2 style={{ margin: '0 40px 8px 0' }}>{policy.title}</h2>
          <p className="sd-muted">{policy.summary}</p>
          <ul className="sd-a-points">
            {policy.points.map((point) => <li key={point}>{point}</li>)}
          </ul>
          <p className="sd-muted">{POLICY_NOTE}</p>
        </Modal>
      )}

      {confirmPolice && (
        <Modal title="Confirm emergency call" onClose={() => setConfirmPolice(false)}>
          <h2 style={{ margin: '0 40px 10px 0' }}>Call {POLICE.phone}?</h2>
          <p className="sd-muted">Use this only for a real emergency. Close this box to cancel.</p>
          <a className="sd-btn sd-btn-accent sd-a-confirm" href={telLink(POLICE.phone)}>
            Yes, open dialer
          </a>
        </Modal>
      )}
    </>
  );
}
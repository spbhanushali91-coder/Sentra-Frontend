import { useState } from 'react';
import { POLICIES, POLICY_NOTE, SAFETY_TIPS } from '../student/awarenessData';

import {
  POLICE,
  CONTACTS,
  HELPLINES,
  telLink,
} from '../student/emergencyContacts';
import './staffAwareness.css';

const showNumber = (phone) =>
  phone.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');

export default function StaffAwareness() {
  const [expandedPolicy, setExpandedPolicy] = useState(null);
  const [copied, setCopied] = useState('');

  const copyNumber = async (contact) => {
    try {
      await navigator.clipboard.writeText(contact.phone);
      setCopied(`${contact.label} number copied.`);
    } catch {
      setCopied('Could not copy. Please note the number manually.');
    }
  };

  const allContacts = [...CONTACTS, ...HELPLINES];

  return (
    <div className="st-awareness">
      {/* Page heading */}
      <header className="st-aw-heading">
        <div>
          <span className="st-aw-eyebrow">STAFF RESOURCES</span>
          <h1>Awareness hub</h1>
          <p>
            Knowledge, guidance and the right support help build a safer campus.
          </p>
        </div>
      </header>

      {/* Premium hero */}
      <section className="st-aw-hero">
        <div className="st-aw-hero-content">
          <span className="st-aw-hero-label">SENTRA · CAMPUS WELLBEING</span>

          <h2>
            A safer campus
            <br />
            starts with <span>awareness.</span>
          </h2>

          <p>
            Know your rights, understand campus policies, and find the right
            support whenever you need it.
          </p>

          <a href="#st-aw-resources" className="st-aw-hero-link">
            Explore resources <span>→</span>
          </a>
        </div>

        <div className="st-aw-hero-art" aria-hidden="true">
          <div className="st-aw-orbit st-aw-orbit-one" />
          <div className="st-aw-orbit st-aw-orbit-two" />
          <div className="st-aw-shield">
            <span>S</span>
          </div>
          <div className="st-aw-art-caption">
            SAFETY
            <br />
            STARTS HERE
          </div>
        </div>
      </section>

      {/* Emergency strip */}
      <section className="st-aw-emergency">
        <div className="st-aw-emergency-copy">
          <span className="st-aw-emergency-label">IN CASE OF EMERGENCY</span>
          <strong>Need immediate assistance?</strong>
        </div>

        <div className="st-aw-emergency-number">
          <span>{POLICE.phone}</span>
          <small>{POLICE.note}</small>
        </div>

        <a
          className="st-aw-emergency-button"
          href={telLink(POLICE.phone)}
        >
          Call emergency services
        </a>
      </section>

      {/* Main content */}
      <div className="st-aw-main-grid">
        {/* Support contacts */}
        <section className="st-aw-panel">
          <div className="st-aw-section-heading">
            <div>
              <span className="st-aw-eyebrow">GET THE RIGHT SUPPORT</span>
              <h2>Support contacts</h2>
              <p>Reach the appropriate campus support team.</p>
            </div>
            <span className="st-aw-count">
              {allContacts.length} contacts
            </span>
          </div>

          <div className="st-aw-contact-list">
            {allContacts.map((contact) => (
              <article className="st-aw-contact" key={contact.id}>
                <div className="st-aw-contact-info">
                  <h3>{contact.label}</h3>
                  <p>{contact.note}</p>
                  {contact.phone ? (
                    <strong>{showNumber(contact.phone)}</strong>
                  ) : (
                    <span className="st-aw-pending">
                      Institutional information pending
                    </span>
                  )}
                </div>

                {contact.phone && (
                  <div className="st-aw-contact-actions">
                    <a href={telLink(contact.phone)}>Call</a>
                    <button
                      type="button"
                      onClick={() => copyNumber(contact)}
                    >
                      Copy
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>

          <p className="st-aw-feedback" role="status">
            {copied}
          </p>
        </section>

        {/* Safety resources */}
        <section className="st-aw-panel" id="st-aw-resources">
          <div className="st-aw-section-heading">
            <div>
              <span className="st-aw-eyebrow">LEARN & PREPARE</span>
              <h2>Safety & wellbeing</h2>
              <p>Simple guidance for everyday campus life.</p>
            </div>
          </div>

          <div className="st-aw-resource-list">
            <article className="st-aw-resource">
              <span>01 / PERSONAL SAFETY</span>
              <h3>Stay aware. Stay prepared.</h3>
              <p>Practical steps to help protect yourself on and off campus.</p>
              <a href="#st-aw-tip-personal">Explore guidance →</a>
            </article>

            <article className="st-aw-resource">
              <span>02 / DIGITAL WELLBEING</span>
              <h3>Be mindful online.</h3>
              <p>Protect personal information and use digital platforms responsibly.</p>
              <a href="#st-aw-tip-digital">Explore guidance →</a>            
            </article>

            <article className="st-aw-resource">
              <span>03 / REPORTING</span>
              <h3>Speak up when needed.</h3>
              <p>Understand when and how to report a campus concern.</p>
              <a href="#st-aw-policies">View policies →</a>
            </article>
          </div>
        </section>

        {/* Campus policies */}
        <section className="st-aw-panel" id="st-aw-policies">
          <div className="st-aw-section-heading">
            <div>
              <span className="st-aw-eyebrow">KNOW YOUR RIGHTS</span>
              <h2>Campus policies</h2>
              <p>Important institutional guidance and procedures.</p>
            </div>
          </div>

          <div className="st-aw-policy-list">
            {POLICIES.map((policy) => {
              const isOpen = expandedPolicy === policy.id;

              return (
                <article className="st-aw-policy" key={policy.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setExpandedPolicy(isOpen ? null : policy.id)
                    }
                  >
                    <span>{policy.title}</span>
                    <span className="st-aw-policy-arrow">
                      {isOpen ? '−' : '+'}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="st-aw-policy-content">
                      <p>{policy.summary}</p>
                      <ul>
                        {policy.points.map((point) => (
                          <li key={point}>{point}</li>
                        ))}
                      </ul>
                      <p className="st-aw-policy-note">{POLICY_NOTE}</p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        {/* Safety tips */}
        <section className="st-aw-panel" id="st-aw-tips">
          <div className="st-aw-section-heading">
            <div>
              <span className="st-aw-eyebrow">EVERYDAY AWARENESS</span>
              <h2>Small steps. Safer campus.</h2>
              <p>Keep these practical reminders in mind.</p>
            </div>
          </div>

          <div className="st-aw-tips-grid">
            {SAFETY_TIPS.map((group, index) => (
              <article className="st-aw-tip" key={group.id}>
                <span>0{index + 1}</span>
                <h3>{group.title}</h3>
                <ul>
                  {group.tips.map((tip) => (
                    <li key={tip}>{tip}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          <div className="st-aw-closing">
            <span>SENTRA CAMPUS SAFETY</span>
            <p>Awareness is the first step towards a safer community.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
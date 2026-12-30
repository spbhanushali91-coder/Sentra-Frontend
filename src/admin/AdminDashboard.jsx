
import { useCallback, useEffect, useRef, useState } from 'react';
import Overview from './Overview';
import Reports from './Reports';
import AdminMessages from './AdminMessages';
import SosPopup from './SosPopup';
import Users from './Users';
import useAdminAlerts from './useAdminAlerts';
import EmergencyControlModal from './EmergencyControlModal';

import {
  enableAudio,
  audioState,
  askDesktop,
  desktopState,
} from '../buzzer';

import '../student/student.css';
import '../student/myreport.css';
import '../student/report.css';
import './admin.css';

const NAV = ['Overview', 'Reports', 'Messages' ,'Users'];

function getAudioStatus() {
  const status = audioState();

  if (status === 'ready') return 'ready';
  if (status === 'off' || status === 'unsupported') return 'blocked';

  return 'not-enabled';
}

function getDesktopStatus() {
  const status = desktopState();

  if (status === 'granted') return 'ready';
  if (status === 'denied' || status === 'unsupported') return 'blocked';

  return 'not-enabled';
}

function getStatusLabel(status) {
  if (status === 'ready') return 'Ready';
  if (status === 'blocked') return 'Unavailable';
  return 'Not enabled';
}

export default function AdminDashboard({
  user,
  items,
  onUpdate,
  onRefresh,
  onSignOut,
}) {
  const [page, setPage] = useState(0);
  const [openSosId, setOpenSosId] = useState('');

  const [showWelcome, setShowWelcome] = useState(true);
  const [isEnabling, setIsEnabling] = useState(false);

  const [channelStatus, setChannelStatus] = useState({
    audio: 'not-enabled',
    desktop: 'not-enabled',
  });


const [showEmergencyControl, setShowEmergencyControl] = useState(false);
const [emergencyPulse, setEmergencyPulse] = useState(false);

const handleLiveAlert = useCallback((alert) => {
  if (alert.type === 'sos_alert') {
    setEmergencyPulse(true);
  }
}, []);

const adminAlerts = useAdminAlerts({ onLive: handleLiveAlert });

useEffect(() => {
  if (!emergencyPulse) return undefined;

  const timer = window.setTimeout(() => {
    setEmergencyPulse(false);
  }, 2600);

  return () => window.clearTimeout(timer);
}, [emergencyPulse]);



  const {
    sosList,
    sosById,
    sosError,
    markSeen,
    logCall,
    resolve,
    closeUnconfirmed,
    assignStaff,
    setPriority,
    reviewCancellation,
  } = adminAlerts;

  const activeCount = sosList.filter((sos) =>
    ['sent', 'acknowledged'].includes(sos.status)
  ).length;

  // Used by the new-SOS popup after "Mark as seen": open that case directly.
  const openEmergencyCase = (id) => {
    setOpenSosId(id);
    setShowEmergencyControl(true);
  };

  const openEmergencyList = () => {
    setOpenSosId('');
    setShowEmergencyControl(true);
  };

  // On login (after the welcome screen) and on every new SOS:
  // open Step 2 for an alert the admin has not accepted yet.
  const shownSos = useRef(new Set());

  useEffect(() => {
    if (showWelcome || showEmergencyControl) return;

    const waiting = sosList
      .filter((sos) => sos.status === 'sent' && !shownSos.current.has(sos.id))
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    if (waiting.length === 0) return;

    waiting.forEach((sos) => shownSos.current.add(sos.id));
    setOpenSosId(waiting[0].id);
    setShowEmergencyControl(true);
  }, [sosList, showWelcome, showEmergencyControl]);

  useEffect(() => {
    setChannelStatus({
      audio: getAudioStatus(),
      desktop: getDesktopStatus(),
    });
  }, []);

  // Refresh reports quietly every minute.
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') {
        onRefresh();
      }
    }, 60000);

    return () => clearInterval(t);
  }, [onRefresh]);

  const [reportRef, setReportRef] = useState('');

  const go = (i) => {
    setReportRef('');
    setPage(i);
    window.scrollTo(0, 0);
  };

  // "View report" button inside a chat
  const openReport = (ref) => {
    setReportRef(ref);
    setPage(1);
    window.scrollTo(0, 0);
  };

  // One click silently unlocks audio and requests desktop notification permission.
  // No audio preview is played. The welcome screen closes after this attempt.
  const startMonitoring = async () => {
    if (isEnabling) return;

    setIsEnabling(true);

    // Call both directly inside the click handler for browser permission rules.
    const audioRequest = enableAudio();
    const desktopRequest = askDesktop();

    const [soundResult, desktopResult] = await Promise.allSettled([
      audioRequest,
      desktopRequest,
    ]);

    const soundReady =
      soundResult.status === 'fulfilled' &&
      soundResult.value?.ok === true;

    const desktopReady =
      desktopResult.status === 'fulfilled' &&
      desktopResult.value === 'granted';

    setChannelStatus({
      audio: soundReady ? 'ready' : getAudioStatus() === 'ready' ? 'ready' : 'blocked',
      desktop: desktopReady ? 'ready' : getDesktopStatus() === 'ready' ? 'ready' : 'blocked',
    });

    setIsEnabling(false);
    setShowWelcome(false);
  };

  // Skip audio setup and enter the dashboard immediately.
  const continueWithoutAudio = () => {
    if (isEnabling) return;
    setShowWelcome(false);
  };

  return (
    <div className="sd">
      <button
        type="button"
        className={`sd-emergency-float ${activeCount > 0 ? 'has-active' : ''} ${emergencyPulse ? 'is-pulsing' : ''}`}
        onClick={openEmergencyList}
        aria-label={`Open Emergency Control. ${activeCount} active SOS cases`}
      >
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    aria-hidden="true"
  >
    <path d="M12 3v2M5.6 6.6L4.2 5.2M18.4 6.6l1.4-1.4" strokeLinecap="round" />
    <path d="M5 14a7 7 0 0114 0v3H5v-3z" strokeLinejoin="round" />
    <path d="M3 17h18M9 21h6" strokeLinecap="round" />
  </svg>

  <span>EMERGENCY</span>

  <span className="sd-emergency-count">
    {activeCount}
  </span>
      </button>
      <nav className="sd-side" aria-label="Administrator">
        <div className="sd-logo">SENTRA</div>

        <span className="sd-role">Administrator</span>

        {NAV.map((n, i) => (
          <button
            key={n}
            className="sd-link"
            aria-current={page === i ? 'page' : undefined}
            onClick={() => go(i)}
          >
            {n}


          </button>
        ))}

        <div className="sd-user">
          <span>{user.name}</span>

          <button className="sd-link" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </nav>

      <div className="sd-main" role="main">
        {sosError && (
          <p className="sd-error" role="alert">
            {sosError}
          </p>
        )}

        {page === 0 && (
          <>
            <Overview
              items={items}
              user={user}
              onGo={() => go(1)}
              onOpen={() => go(1)}
            />

          </>
        )}

        {page === 1 && (
          <Reports
            items={items}
            onRefresh={onRefresh}
            initialId={reportRef}
          />
        )}

        {page === 2 && <AdminMessages onOpenReport={openReport} />}

        {page === 3 && <Users />}        
      </div>

      {showEmergencyControl && (
        <EmergencyControlModal
          key={openSosId || 'list'}
          initialId={openSosId || null}
          sosList={sosList}
          sosById={sosById}
          markSeen={markSeen}
          logCall={logCall}
          resolve={resolve}
          closeUnconfirmed={closeUnconfirmed}
          assignStaff={assignStaff}
          setPriority={setPriority}
          reviewCancellation={reviewCancellation}
          onClose={() => setShowEmergencyControl(false)}
        />
      )}

      {/* Old popup is hidden; it stays mounted so any alert sound in it keeps working. */}
      <div hidden>
        <SosPopup
          sosList={sosList}
          markSeen={markSeen}
          logCall={logCall}
          onSeen={openEmergencyCase}
        />
      </div>

      {showWelcome && (
        <div className="sd-welcome-overlay">
          <section
            className="sd-welcome-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sd-welcome-title"
          >
            <h1 id="sd-welcome-title">
              Emergency monitoring
            </h1>

            <p className="sd-welcome-subtitle">
              Welcome to SENTRA Campus Safety.
            </p>

            <div className="sd-welcome-box">

              {/* Emergency audio */}
              <div className="sd-welcome-row">
                <div className="sd-welcome-row-left">
                  <span className="sd-row-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                      <path
                        d="M11 5L6 9H3v6h3l5 4V5z"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M15.5 9.5a4 4 0 010 5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>

                  <span className="sd-row-label">
                    Emergency audio alerts
                  </span>
                </div>

                
              </div>

              {/* Desktop notifications */}
              <div className="sd-welcome-row">
                <div className="sd-welcome-row-left">
                  <span className="sd-row-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                      <path
                        d="M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M13.73 21a2 2 0 01-3.46 0"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>

                  <span className="sd-row-label">
                    Desktop notifications
                  </span>
                </div>

              
              </div>

              {/* Live monitoring */}
              <div className="sd-welcome-row">
                <div className="sd-welcome-row-left">
                  <span className="sd-row-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                      <rect x="3" y="4" width="18" height="16" rx="2.5" />
                      <path
                        d="M7 14l3-3 2.5 2.5L17 9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>

                  <span className="sd-row-label">
                    Live emergency monitoring
                  </span>
                </div>

                
              </div>
            </div>

            <p className="sd-welcome-hint">
              Start monitoring to unlock audio and request notification permission. Browser restrictions may still prevent automatic sound.
            </p>

            <button
              type="button"
              className="sd-welcome-primary"
              onClick={startMonitoring}
              disabled={isEnabling}
            >
              {isEnabling
                ? 'Starting monitoring...'
                : 'OK, Start Monitoring'}
            </button>

            <button
              type="button"
              className="sd-welcome-skip"
              onClick={continueWithoutAudio}
              disabled={isEnabling}
            >
              Continue without audio
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

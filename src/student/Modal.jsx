import { useEffect, useRef, useState } from 'react';

export default function Modal({ title, onClose, children }) {
  const box = useRef(null);
  const [closing, setClosing] = useState(false);
  const close = () => {
    setClosing(true);
    setTimeout(onClose, 180); // wait for the closing animation
  };

  useEffect(() => {
    const opener = document.activeElement;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    box.current.querySelector('button').focus();
    return () => {
      document.body.style.overflow = oldOverflow;
      opener?.focus();
    };
  }, []);

  const onKeyDown = (e) => {
    if (e.key === 'Escape') close();
    if (e.key !== 'Tab') return;
    // keep keyboard focus inside the modal
    const els = box.current.querySelectorAll('button, a[href], input, select, textarea');
    const first = els[0];
    const last = els[els.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  return (
    <div className={'sd-overlay' + (closing ? ' is-closing' : '')} onKeyDown={onKeyDown}
      onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sd-modal" role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1}>
        <button className="sd-close" onClick={close} aria-label="Close">×</button>
        {children}
      </div>
    </div>
  );
}
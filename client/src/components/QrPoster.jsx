import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Modal } from './Primitives.jsx';

/**
 * Accept HTTP for a local test and HTTPS for a public classroom.
 * Only the origin is used so paths, fragments, and queries cannot alter the destination route.
 */
export function publicOrigin(value) {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function QrPoster({ onClose, kind, code, topic }) {
  const [override, setOverride] = useState('');
  const [view, setView] = useState(kind);
  const origin = override.trim() ? publicOrigin(override.trim()) : location.origin;
  // Only the two public student entry points can be shared from this dialog.
  const url = origin && origin + '/' + view + '/' + code;
  return <Modal title="QR codes" onClose={onClose}>
    <div className="qr-controls">
      <div className="button-row">
        <button className={'button ' + (view === 'join' ? 'primary' : 'secondary')} aria-pressed={view === 'join'}
          onClick={() => setView('join')}>Student Join</button>
        <button className={'button ' + (view === 'exit' ? 'primary' : 'secondary')}
          aria-pressed={view === 'exit'} onClick={() => setView('exit')}>Exit Ticket</button>
      </div>
      <label>Public URL override<input type="url" value={override} onChange={event => setOverride(event.target.value)}
        placeholder="https://your-public-url.example" /></label>
      {!origin && <p className="notice" role="status">Enter an absolute HTTP or HTTPS address.</p>}
    </div>
    {url && <div className="poster">
      <strong>ClassPulse</strong>
      <h3>{view === 'exit' ? 'Classroom exit ticket' : topic}</h3>
      {view === 'exit' && <p>{topic}</p>}
      <QRCodeSVG value={url} size={184} marginSize={4} title={view === 'exit' ? 'Exit ticket QR' : 'Student join QR'} />
      <p>Room {code}</p>
      <a href={url} target="_blank" rel="noreferrer">{url}</a>
    </div>}
  </Modal>;
}

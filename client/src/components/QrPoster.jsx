import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Printer } from 'lucide-react';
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

export function QrPoster({ onClose, kind, code, topic, pass }) {
  const [override, setOverride] = useState('');
  const [view, setView] = useState(kind);
  const origin = override.trim() ? publicOrigin(override.trim()) : location.origin;
  // The private pointer lives in a fragment and is never part of a server request URL.
  const url = origin && origin + '/' + view + '/' + code + (view === 'pocket' ? '#host=' + pass : '');
  const title = view === 'exit' ? 'Printable Exit-Ticket QR' : view === 'pocket' ? 'Pocket Mode Link' : 'Student Join QR';
  return <Modal title={title} onClose={onClose} className={view === 'exit' ? 'printable' : ''}>
    <div className="qr-controls">
      {view !== 'pocket' && <div className="button-row">
        <button className={'button ' + (view === 'join' ? 'primary' : 'secondary')} onClick={() => setView('join')}>Student Join</button>
        <button className={'button ' + (view === 'exit' ? 'primary' : 'secondary')}
          onClick={() => setView('exit')}>Printable Exit-Ticket QR</button>
      </div>}
      <label>Public URL override<input type="url" value={override} onChange={event => setOverride(event.target.value)}
        placeholder="https://your-public-url.example" /></label>
      {view === 'pocket' && <p className="muted">Share this link only with the teacher. It grants lecture controls.</p>}
      {!origin && <p className="notice" role="status">Enter an absolute HTTP or HTTPS address.</p>}
    </div>
    {url && <div className="poster">
      <strong>ClassPulse</strong>
      <h3>{view === 'exit' ? 'Classroom exit ticket' : view === 'pocket' ? 'Teacher pocket mode' : topic}</h3>
      {view === 'exit' && <p>{topic}</p>}
      <QRCodeSVG value={url} size={184} marginSize={4} title={title} />
      <p>Room {code}</p>
      <a href={url} target="_blank" rel="noreferrer">{view === 'pocket' ? 'Open private link' : url}</a>
    </div>}
    {view === 'exit' && url && <button className="button primary print-button" onClick={() => window.print()}>
      <Printer size={17} /> Print door poster</button>}
  </Modal>;
}

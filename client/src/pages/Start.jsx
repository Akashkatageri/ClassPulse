import { useState } from 'react';
import { Activity, AudioLines, DoorOpen, GraduationCap, ShieldCheck } from 'lucide-react';
import { Brand, Status } from '../components/Primitives.jsx';
import { save } from '../browser.js';
import { send, useRoom } from '../socket.js';

export function Start() {
  const { online, error } = useRoom({});
  const [mode, setMode] = useState('live');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Move the host grant through session storage before navigating away from the start page.
  async function create(event) {
    event.preventDefault();
    setBusy(true);
    const result = await send('host:create_room', { topic: new FormData(event.currentTarget).get('topic'), mode });
    if (result.ok) {
      const saved = save('classpulse.host.' + result.roomCode, result.pass, true);
      location.assign('/host/' + result.roomCode + (saved ? '' : '#host=' + result.pass));
      return;
    }
    setMessage(result.error);
    setBusy(false);
  }

  return <>
    <header className="topbar start-top"><Brand /><Status online={online}>{online ? 'Ready' : 'Connecting'}</Status></header>
    <main className="start-layout">
      <section className="intro">
        <span className="hero-icon"><AudioLines size={43} strokeWidth={1.55} /></span>
        <h1>Find out where<br />your class <em>gets stuck.</em></h1>
        <p>Give every student a quiet way to signal confusion. See what to revisit while there’s still time.</p>
        <div className="intro-points"><span><ShieldCheck size={17} /> Anonymous feedback</span>
          <span><GraduationCap size={17} /> No student accounts</span></div>
      </section>
      <div className="start-stack">
        <form className="panel setup" onSubmit={create}>
          <h2>Start a lecture</h2>
          <label>Lecture topic<input name="topic" placeholder="e.g. Pointers & memory allocation"
            autoComplete="off" required minLength={2} maxLength={90} /></label>
          <fieldset><legend>Lecture mode</legend>
            <div className="mode-picker">
              <label className={mode === 'live' ? 'selected' : ''}>
                <input type="radio" checked={mode === 'live'} onChange={() => setMode('live')} />
                <Activity size={20} /><strong>Live Radar</strong><small>Feedback during class</small>
              </label>
              <label className={mode === 'exit_only' ? 'selected' : ''}>
                <input type="radio" checked={mode === 'exit_only'} onChange={() => setMode('exit_only')} />
                <DoorOpen size={20} /><strong>Exit-Ticket Only</strong><small>Feedback at the door</small>
              </label>
            </div>
          </fieldset>
          <button className="button primary full" disabled={!online || busy}>Start Live Lecture</button>
          {(message || error) && <p className="notice" role="status">{message || error}</p>}
        </form>
        <form className="panel join-card" onSubmit={event => {
          event.preventDefault();
          const code = new FormData(event.currentTarget).get('code');
          if (/^[0-9]{4}$/.test(code)) location.assign('/join/' + code);
        }}>
          <label>Joining as a student?
            <input name="code" placeholder="4-digit code" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required />
          </label>
          <button className="button secondary">Join room</button>
        </form>
      </div>
    </main>
  </>;
}

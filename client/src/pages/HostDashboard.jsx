import { useMemo, useState } from 'react';
import { Activity, Eye, EyeOff, LogOut, MessageSquareText, QrCode, Users, Volume2, VolumeX } from 'lucide-react';
import { clearTeacherPass, secondsLeft, teacherPass, useClock } from '../browser.js';
import { Brand, Loading, Status } from '../components/Primitives.jsx';
import { Diagnostics, DoubtBoard } from '../components/Feedback.jsx';
import { Radar } from '../components/Radar.jsx';
import { QrPoster } from '../components/QrPoster.jsx';
import { Report } from '../components/Report.jsx';
import { send, useRoom } from '../socket.js';
import { useSpikeAlert } from '../spikeAlert.js';

/**
 * Share reconnection and action feedback between the main host dashboard and pocket view.
 * Send only the room identifier after the server binds this socket to the teacher.
 */
export function useTeacher(code) {
  const [pass] = useState(() => teacherPass(code));
  const payload = useMemo(() => ({ roomCode: code, pass }), [code, pass]);
  const room = useRoom({ event: 'host:join_pocket', payload, host: true });
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  async function action(event, data) {
    setPending(true);
    /**
     * The same acknowledgement updates loading state and any user-facing error.
     * Room updates arrive separately as snapshots from the server.
     */
    const result = await send('host:' + event, { roomCode: code, ...data });
    setPending(false);
    setNotice(result.ok ? '' : result.error);
    return result;
  }
  return { ...room, notice, pending, action };
}

export function HostDashboard({ code }) {
  const host = useTeacher(code);
  const { state, online, error, pending, action, notice } = host;
  const [modal, setModal] = useState('');
  const [projector, setProjector] = useState(false);
  const now = useClock();
  const spike = Boolean(state?.isSpike && !state.ended);
  const { enabled, soundNotice, toggleSound } = useSpikeAlert(spike);
  if (!state) return <Loading error={error} teacher />;
  const pulseLeft = secondsLeft(state.pulse?.endsAt ?? 0, now);
  const doubtLeft = secondsLeft(state.doubtsUntil, now);
  const live = state.mode === 'live' && !state.ended;
  const blocked = !online || pending;
  const summary = modal === 'summary' && state.summary;

  function logOut() {
    clearTeacherPass(code);
    location.replace('/');
  }

  // Hide per-room queue telemetry and feedback phrasings while projecting.
  return <>
    <header className="topbar">
      <Brand />
      <div className="head-right">
        <Status online={online}>{online ? state.ended ? 'Lecture ended' : 'Live room' : 'Disconnected'}</Status>
        {live && <button className="button secondary" onClick={toggleSound} aria-pressed={enabled}>
          {enabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          {enabled ? 'Sound alerts on' : 'Enable sound alerts'}
        </button>}
        <button className="button secondary" onClick={() => setProjector(value => !value)} aria-pressed={projector}>
          {projector ? <EyeOff size={16} /> : <Eye size={16} />}{projector ? 'Exit projector view' : 'Projector view'}
        </button>
      </div>
    </header>
    <main className="dashboard">
      <div className="lecture-head">
        <div><p className="eyebrow">{state.mode === 'exit_only' ? 'Exit-Ticket Only' : 'Live Radar'}</p><h1>{state.topic}</h1></div>
        <div className="lecture-stats">
          <div><span>Room code</span><strong className="room-code">{code}</strong></div>
          <div><span><Users size={16} /> Connected</span><strong>{state.connectedCount}</strong></div>
          <div><span>Confidence</span><strong className="mint-text">{state.clickedCount} clicked</strong></div>
        </div>
      </div>
      {!projector && <section className="panel controls" aria-label="Lecture controls">
        <div className="button-row">
          {live && <button className="button primary" disabled={blocked || pulseLeft > 0} onClick={() => action('start_pulse')}>
            <Activity size={17} /> {pulseLeft ? 'Pulse open · ' + pulseLeft + 's' : 'Run 15s Pulse Check'}
          </button>}
          <button className="button secondary" onClick={() => setModal(live ? 'join' : 'exit')}>
            <QrCode size={17} /> Show QR</button>
          <button className="button close-lecture" disabled={blocked && !state.ended} onClick={async () => {
            if (state.ended || (await action('end_lecture')).ok) setModal('summary');
          }}>{state.ended ? 'Open Summary' : 'End Lecture & Summary'}</button>
          {state.ended && !summary && <button className="button secondary" onClick={logOut}>
            <LogOut size={17} /> Log out</button>}
        </div>
        {pulseLeft > 0 && <progress value={pulseLeft} max={15} aria-label="Pulse time remaining" />}
        {live && <div className="control-strip">
          <button className="switch" role="switch" aria-checked={doubtLeft > 0} disabled={blocked}
            onClick={() => action('toggle_doubts', { enabled: !doubtLeft })}>
            <MessageSquareText size={16} /> Doubt Box <strong>{doubtLeft ? 'Open · ' + doubtLeft + 's' : 'Locked'}</strong>
          </button>
          <button className="switch" role="switch" aria-checked={state.jitterMode === 'fast'} disabled={blocked}
            onClick={() => action('toggle_jitter', { jitterMode: state.jitterMode === 'fast' ? 'live' : 'fast' })}>
            Privacy Jitter <strong>{state.jitterMode === 'fast' ? '1–2s Demo Fast' : '5–12s Live'}</strong>
          </button>
          <span className="queue">Privacy Queue: {state.bufferedCount} buffered</span>
        </div>}
      </section>}
      {spike && <p className="spike" role="alert">
        Confusion Spike: {state.confusionScore}% of the class is stuck right now</p>}
      {(notice || error || soundNotice) && <p className="notice" role="status">{notice || error || soundNotice}</p>}
      <div className={'dashboard-grid ' + (projector ? 'projector' : '')}>
        <div className="dashboard-left">
          <Radar state={state} mark={() => action('mark_addressed')} disabled={!live || blocked} />
          <Diagnostics pulse={state.pulseStats} diagnostics={state.diagnostics} showBoth />
        </div>
        {!projector && <DoubtBoard state={state} resolve={clusterId => action('resolve_doubt', { clusterId })} disabled={blocked} />}
      </div>
    </main>
    {modal && modal !== 'summary' && <QrPoster kind={modal} code={code} topic={state.topic} onClose={() => setModal('')} />}
    {summary && <Report topic={state.topic} summary={state.summary} onClose={() => setModal('')} onLogOut={logOut} />}
  </>;
}

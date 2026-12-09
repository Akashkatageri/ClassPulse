import { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, CircleHelp, DoorOpen, Moon, Turtle } from 'lucide-react';
import { read, save, secondsLeft, studentId, timeLabel, useClock, uuid, vibrate } from '../browser.js';
import { Brand, Loading, Modal, NoteForm, Status } from '../components/Primitives.jsx';
import { Pulse } from '../components/Pulse.jsx';
import { Bookmarks } from '../components/Bookmarks.jsx';
import { send, useRoom } from '../socket.js';
import { tags } from '../../../shared/rules.js';

/**
 * Keep the same anonymous session for the entire encounter.
 * Send the route’s role at join so the server decides which events are valid.
 */
export function useStudent(code, exit = false) {
  const [sessionId] = useState(studentId);
  const payload = useMemo(() => ({ roomCode: code, sessionId, exit }), [code, sessionId, exit]);
  const room = useRoom({ event: 'student:join', payload });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const inFlight = useRef(false);
  /**
   * Use a ref to reject double taps before React redraws disabled controls.
   * The server also enforces the applicable cooldown or one-response rule.
   */
  async function submit(event, data, success) {
    if (inFlight.current) return { ok: false };
    inFlight.current = true;
    setBusy(true);
    const result = await send('student:' + event, { ...payload, ...data });
    inFlight.current = false;
    setBusy(false);
    setNotice(result.ok ? success : result.error);
    return result;
  }
  return { ...room, busy, notice, setNotice, submit };
}

export function StudentView({ code }) {
  const { state, error, online, busy, notice, setNotice, submit } = useStudent(code);
  const key = 'classpulse.bookmarks.' + code;
  const [entries, setEntries] = useState(() => {
    const saved = read(key, []);
    return Array.isArray(saved) ? saved.filter(item => item && typeof item.id === 'string' && Number.isFinite(item.time)) : [];
  });
  const [sent, setSent] = useState(() => {
    const saved = read(key + '.sent', []);
    return Array.isArray(saved) ? saved : [];
  });
  const [stealth, setStealth] = useState(() => read('classpulse.stealth', false) === true);
  const [drawer, setDrawer] = useState(false);
  const [quick, setQuick] = useState(null);
  const [voted, setVoted] = useState(null);
  const [cooldown, setCooldown] = useState({ lost: 0, slow: 0 });
  const notedAddress = useRef(null);
  const now = useClock();
  const pulseLeft = secondsLeft(state?.pulse?.endsAt ?? 0, now);
  const showPulse = state && pulseLeft > 0 && !state.ended && voted !== state.pulse.id && state.votedPulseId !== state.pulse.id;

  useEffect(() => {
    if (!state) return;
    const changed = notedAddress.current !== null && notedAddress.current !== state.addressVersion;
    if (changed) {
      setCooldown({ lost: 0, slow: 0 });
      setQuick(null);
      setNotice(state.addressMessage || 'Professor addressed the spike — still stuck?');
    }
    notedAddress.current = state.addressVersion;
  }, [state, setNotice]);
  useEffect(() => {
    if (!quick || !showPulse) return;
    // The class-wide prompt takes precedence over the optional individual tagger.
    setQuick(null);
  }, [quick, showPulse]);
  if (!state) return <Loading error={error} />;

  const lostLeft = secondsLeft(cooldown.lost, now);
  const slowLeft = secondsLeft(cooldown.slow, now);
  const doubtLeft = secondsLeft(state.doubtsUntil, now);
  const locked = !online || busy;
  const live = !state.ended && state.mode === 'live';
  const activeEntries = entries.filter(entry => typeof entry.topic === 'string' && entry.topic === state.topic);

  /**
   * Store only the timestamp and label when a student taps lost.
   * Preserve the original time if the student then selects a more specific cause.
   */
  function bookmark(tag, existing) {
    const entry = { id: existing?.id ?? uuid(), time: existing?.time ?? Date.now(), tag, topic: state.topic };
    const next = [entry, ...entries.filter(item => item.id !== entry.id)].slice(0, 25);
    const kept = save(key, next);
    setEntries(next);
    if (!kept) setNotice('Bookmark saved for this tab. Your browser has disabled persistent storage.');
    return entry;
  }

  async function signal(type, tag) {
    if (type === 'lost') {
      bookmark(tag, quick);
      setQuick(null);
    }
    const result = await submit('signal', { type, ...(tag ? { tag } : {}) }, 'Signal buffered privately');
    if (result.cooldownRemaining) {
      setCooldown(previous => ({ ...previous, [type]: Date.now() + result.cooldownRemaining * 1000 }));
    }
    if (result.ok) vibrate(40);
  }

  /**
   * Dismiss the pulse after server acknowledgement.
   * A lost response also creates a private artifact for later clarification.
   */
  async function vote(status, tag) {
    const response = await submit('pulse_vote', { status, tag, pulseId: state.pulse.id }, 'Response buffered privately');
    if (response.ok) {
      setVoted(state.pulse.id);
      if (status === 'lost') bookmark(tag);
      vibrate(40);
    }
  }

  /**
   * Send only the draft the student explicitly submits.
   * Keep the timestamp reference generic and tie it to bookmark submissions only.
   */
  async function note(text, source, entry) {
    const result = await submit('doubt', {
      text, source, ...(entry ? { timestampRef: [timeLabel(entry.time), entry.tag].filter(Boolean).join(' · ') } : {}),
    }, 'Sent anonymously');
    if (result.ok && entry) {
      const next = [...sent, entry.id].slice(-25);
      save(key + '.sent', next);
      setSent(next);
    }
    return result.ok;
  }

  return <main className={'mobile-page student-view ' + (stealth ? 'stealth' : '')}>
    <header className="mobile-head">
      <Brand />
      <div className="button-row">
        <button className="icon-button" aria-label="Stealth Dark Mode" aria-pressed={stealth} onClick={() => {
          save('classpulse.stealth', !stealth);
          setStealth(!stealth);
        }}><Moon size={20} /></button>
        <a className="button secondary" href={'/exit/' + code} title="Open the exit ticket"><DoorOpen size={17} /> Exit</a>
      </div>
    </header>
    {showPulse ? <Pulse key={state.pulse.id} seconds={pulseLeft} submit={vote} busy={locked} notice={notice || error} /> : <>
      <div className="student-topic">
        <Status online={online}>{online ? 'Anonymous' : 'Offline'}</Status>
        <h1>{state.topic}</h1>
        <button className="button secondary" onClick={() => setDrawer(true)}>
          <Bookmark size={16} /> Bookmarks ({activeEntries.length})</button>
      </div>
      {live ? <div className="student-core">
        {doubtLeft > 0 && <NoteForm label="In 3–5 words: one thing that clicked OR one thing that’s fuzzy"
          placeholder="e.g. pointers make sense now" action={text => note(text, 'live')} disabled={locked}>
          <span className="muted">{doubtLeft}s remaining</span>
        </NoteForm>}
        {(notice || error) && <p className="student-status" role="status">{notice || error}</p>}
        <div className="signal-buttons">
          <button className="button slow-button" disabled={locked || !!slowLeft} onClick={() => signal('slow')}>
            <Turtle size={20} /> {slowLeft ? 'Slow Down · ' + slowLeft + 's' : 'Slow Down'}</button>
          <button className="button lost-button" disabled={locked || !!lostLeft} onClick={() => {
            if (stealth) {
              void signal('lost');
              return;
            }
            setQuick(bookmark());
            vibrate(40);
          }}><CircleHelp size={28} /> {lostLeft ? 'I’m Lost · ' + lostLeft + 's' : 'I’m Lost'}</button>
        </div>
      </div> : <div className="student-closed">
        <p>{state.ended ? 'The lecture ended. You can still send details from your bookmarks.'
          : 'This lecture uses an exit ticket. Tap Exit to leave feedback.'}</p>
        {(notice || error) && <p role="status">{notice || error}</p>}
      </div>}
      {quick && <Modal title="I’m Lost · Bookmark saved" onClose={() => signal('lost')}>
        <p className="muted">Add a quick label or send the signal as is.</p>
        <div className="pulse-choices tags">
          {tags.lost.map(tag => <button key={tag} className="button secondary"
            disabled={locked} onClick={() => signal('lost', tag)}>{tag}</button>)}
        </div>
        <button className="button primary full skip" disabled={locked} onClick={() => signal('lost')}>Send without a label</button>
      </Modal>}
      {drawer && <Bookmarks entries={activeEntries} onClose={() => setDrawer(false)}
        submit={(entry, text) => note(text, 'bookmark', entry)} sent={sent} busy={busy} online={online} notice={notice || error} />}
    </>}
  </main>;
}

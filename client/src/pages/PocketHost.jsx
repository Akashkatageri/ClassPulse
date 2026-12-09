import { useEffect, useRef, useState } from 'react';
import { Activity, Check, Volume2 } from 'lucide-react';
import { secondsLeft, useClock, vibrate } from '../browser.js';
import { Brand, Loading, Status } from '../components/Primitives.jsx';
import { useTeacher } from './HostDashboard.jsx';
import { zone } from '../../../shared/rules.js';

/**
 * A short tone follows explicit teacher opt-in.
 * Synthesis avoids shipping an audio asset or making a request during a spike.
 */
function playTone(context) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = 480;
  gain.gain.setValueAtTime(0.035, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.24);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.25);
}

export function PocketHost({ code }) {
  const { state, error, online, pending, action, notice } = useTeacher(code);
  const [sound, setSound] = useState(false);
  const [soundNotice, setSoundNotice] = useState('');
  const audio = useRef(null);
  const previousSpike = useRef(false);
  const now = useClock();
  const spike = online && state?.isSpike && !state.ended;
  useEffect(() => {
    if (spike && !previousSpike.current) {
      vibrate([200, 100, 200]);
      if (sound && audio.current?.state === 'running') playTone(audio.current);
    }
    previousSpike.current = spike;
  }, [spike, sound]);
  if (!state) return <Loading error={error} teacher />;
  const topCause = Object.entries(state.diagnostics).sort((left, right) => right[1] - left[1])[0];
  const pulse = secondsLeft(state.pulse?.endsAt ?? 0, now);
  const live = online && !pending && !state.ended && state.mode === 'live';

  async function toggleSound() {
    if (sound) {
      setSound(false);
      return;
    }
    try {
      audio.current ??= new AudioContext();
      await audio.current.resume();
      setSound(true);
      setSoundNotice('');
    } catch {
      setSoundNotice('Chime is unavailable on this device.');
    }
  }

  return <main className="mobile-page pocket">
    <header className="mobile-head"><Brand /><Status online={online}>Room {code}</Status></header>
    <div className="pocket-score">
      <span>{state.connectedCount} connected</span>
      <strong className={zone(state.confusionScore) + '-text'}>{state.confusionScore}%</strong>
      <span>Live confusion</span>
      {topCause?.[1] > 0 && <span className="cause-pill">Top blocker: {topCause[0]}</span>}
    </div>
    <div className="mobile-actions">
      <button className="button primary" disabled={!live || !!pulse} onClick={() => action('start_pulse')}>
        <Activity size={20} /> {pulse ? 'Pulse open · ' + pulse + 's' : 'Run 15s Pulse Check'}</button>
      <button className="button secondary" disabled={!live} onClick={() => action('mark_addressed')}>
        <Check size={20} /> Mark Addressed</button>
      <button className="button secondary" aria-pressed={sound} onClick={toggleSound}>
        <Volume2 size={18} /> Chime {sound ? 'on' : 'off'}</button>
    </div>
    {(error || notice || soundNotice) && <p className="notice" role="status">{error || notice || soundNotice}</p>}
  </main>;
}

import { Activity, Check, Volume2 } from 'lucide-react';
import { secondsLeft, useClock } from '../browser.js';
import { Brand, Loading, Status } from '../components/Primitives.jsx';
import { useTeacher } from './HostDashboard.jsx';
import { useSpikeAlert } from '../spikeAlert.js';
import { zone } from '../../../shared/rules.js';

export function PocketHost({ code }) {
  const { state, error, online, pending, action, notice } = useTeacher(code);
  const now = useClock();
  const { enabled, soundNotice, toggleSound } = useSpikeAlert(Boolean(state?.isSpike && !state.ended), true);
  if (!state) return <Loading error={error} teacher />;
  const topCause = Object.entries(state.diagnostics).sort((left, right) => right[1] - left[1])[0];
  const pulse = secondsLeft(state.pulse?.endsAt ?? 0, now);
  const live = online && !pending && !state.ended && state.mode === 'live';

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
      <button className="button secondary" aria-pressed={enabled} onClick={toggleSound}>
        <Volume2 size={18} /> Chime {enabled ? 'on' : 'off'}</button>
    </div>
    {(error || notice || soundNotice) && <p className="notice" role="status">{error || notice || soundNotice}</p>}
  </main>;
}

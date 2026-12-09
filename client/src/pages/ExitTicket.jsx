import { useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { Brand, Loading, NoteForm, Status } from '../components/Primitives.jsx';
import { Pulse } from '../components/Pulse.jsx';
import { read, save, vibrate } from '../browser.js';
import { useStudent } from './StudentView.jsx';

export function ExitTicket({ code }) {
  const { state, error, online, notice, busy, submit } = useStudent(code, true);
  const [voted, setVoted] = useState(false);
  const key = 'classpulse.exit.' + code;
  const [sent, setSent] = useState(() => read(key, false) === true);
  if (!state) return <Loading error={error} />;
  const complete = voted || state.exitSubmitted;

  // The optional note can be skipped; the response is already in the privacy queue.
  async function vote(status, tag) {
    const result = await submit('pulse_vote', { status, tag }, 'Response buffered privately');
    if (result.ok) {
      setVoted(true);
      vibrate(40);
    }
  }

  return <main className="mobile-page exit-view">
    <header className="mobile-head"><Brand /><Status online={online}>{online ? 'Anonymous' : 'Offline'}</Status></header>
    <p className="exit-topic">{state.topic} · Room {code}</p>
    {complete ? <section className="panel exit-complete">
      <CircleCheck size={37} className="mint-text" /><h1>{sent ? 'Thanks for the feedback' : 'Exit ticket received'}</h1>
      {!sent && <NoteForm label="Optional: leave one specific doubt or something that clicked"
        placeholder="What would help next time?" disabled={busy || !online} action={async text => {
          const result = await submit('doubt', { text, source: 'exit' }, 'Sent anonymously');
          if (result.ok) {
            setSent(true);
            save(key, true);
          }
          return result.ok;
        }} />}
      <a className="button primary" href="/">Done</a>
      {(notice || error) && <p className="notice" role="status">{notice || error}</p>}
    </section> : <Pulse exit submit={vote} busy={busy || !online} notice={notice || error} />}
  </main>;
}

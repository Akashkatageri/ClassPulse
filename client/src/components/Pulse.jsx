import { useState } from 'react';
import { Activity, CircleHelp, ThumbsUp } from 'lucide-react';
import { tags } from '../../../shared/rules.js';

// Both paths keep the same prompt, layout, target sizes, and number of taps.
export function Pulse({ seconds, submit, busy, exit = false, notice }) {
  const [choice, setChoice] = useState('');
  return <section className={'pulse-card panel ' + (exit ? '' : 'pulse-overlay')} aria-label="Pulse check">
    <div className="pulse-inner">
      <p className="eyebrow"><Activity size={17} /> {exit ? 'Exit ticket' : 'Class pulse'}</p>
      <h1>{choice ? 'Pick what fits best' : 'How did the lecture land?'}</h1>
      {!exit && <><progress max={15} value={seconds} aria-label="Time remaining" />
        <p className="muted">{seconds}s remaining</p></>}
      {choice ? <div className="pulse-choices tags">
        {tags[choice].map(tag => <button key={tag} className="button secondary"
          disabled={busy} onClick={() => submit(choice, tag)}>{tag}</button>)}
      </div> : <div className="pulse-choices">
        <button className="button following-choice" onClick={() => setChoice('following')}>
          <ThumbsUp size={24} /> Following</button>
        <button className="button lost-choice" onClick={() => setChoice('lost')}>
          <CircleHelp size={24} /> I’m Lost</button>
      </div>}
      {notice && <p className="notice" role="status">{notice}</p>}
    </div>
  </section>;
}

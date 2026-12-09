import { useState } from 'react';
import { Copy, LogOut } from 'lucide-react';
import { Modal } from './Primitives.jsx';
import { Diagnostics } from './Feedback.jsx';
import { timeLabel } from '../browser.js';

const markdownText = value => value.replace(/[<>\x60*_\x5b\x5d#\\]/gu, '\\$&');

/**
 * Export the same counts and notes used in the live report.
 * Escape note punctuation so submitted text cannot create Markdown structure.
 */
function markdown(topic, summary) {
  const revision = summary.revision.map(item => '- ' + markdownText(item.title) + ' (' + item.count + ' students)');
  const gaps = summary.gaps.flatMap(item => item.notes.filter(note => note.source === 'bookmark')
    .map(note => '- ' + markdownText(note.text) + (note.timestampRef ? ' (' + markdownText(note.timestampRef) + ')' : '')));
  const causes = Object.entries(summary.pulse.lostTags).map(([tag, count]) => '- ' + tag + ': ' + count);
  return [
    '# ClassPulse report — ' + markdownText(topic),
    '', '## Lecture metrics', '',
    '- Peak confusion: ' + summary.peak.score + '% at ' + new Date(summary.peak.time).toISOString(),
    '- Pulse: ' + summary.pulse.following + ' following / ' + summary.pulse.lost + ' lost',
    '- Checkpoints: ' + summary.checkpoints, '- Resolved doubts: ' + summary.resolved,
    '- Clicked confirmations: ' + summary.clicked, '- Spam filtered: ' + summary.spam,
    '', '## Diagnostic breakdown', '', ...causes,
    '', '## Top concepts to revise', '', ...(revision.length ? revision : ['- No topics recorded']),
    '', '## Prerequisite gaps', '', '- Missing basics flags: ' + summary.missingBasics, ...gaps, '',
  ].join('\n');
}

export function Report({ topic, summary, onClose, onLogOut }) {
  const [copyState, setCopyState] = useState('');
  const content = markdown(topic, summary);
  async function copy() {
    try {
      await navigator.clipboard.writeText(content);
      setCopyState('Copied Markdown report.');
    } catch {
      setCopyState('Clipboard unavailable. Select and copy the report below.');
    }
  }

  return <Modal title="Post-Lecture Summary" onClose={onClose} className="report-modal">
    <p className="muted">{topic} · Refreshes as bookmark and exit-ticket notes arrive</p>
    <div className="report-metrics">
      {[
        ['Peak confusion', summary.peak.score + '% · ' + timeLabel(summary.peak.time)],
        ['Checkpoints', summary.checkpoints], ['Resolved doubts', summary.resolved],
        ['Clicked confirmations', summary.clicked], ['Spam filtered', summary.spam],
      ].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}
    </div>
    <Diagnostics pulse={summary.pulse} showBoth />
    <h3>Top 3 concepts to revise</h3>
    {summary.revision.length ? <ol>{summary.revision.map(item => <li key={item.id}>{item.title} · {item.count}</li>)}</ol>
      : <p className="muted">No concepts flagged yet.</p>}
    <h3>Prerequisite gaps</h3>
    <p>Missing basics flags: {summary.missingBasics}</p>
    {summary.gaps.map(item => <section key={item.id}><h4>{item.title}</h4><ul>
      {item.notes.filter(note => note.source === 'bookmark').map((note, index) => <li key={index}>
        {note.text} {note.timestampRef && <small>· {note.timestampRef}</small>}</li>)}
    </ul></section>)}
    <div className="button-row">
      <button className="button primary" onClick={copy}><Copy size={17} /> Copy Markdown Report</button>
      <button className="button secondary" onClick={onLogOut}><LogOut size={17} /> Log out</button>
    </div>
    {copyState && <p role="status">{copyState}</p>}
    {copyState.startsWith('Clipboard') && <textarea aria-label="Markdown report" value={content} readOnly rows={8} />}
  </Modal>;
}

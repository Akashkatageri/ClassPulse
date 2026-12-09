import { AlignLeft, CircleCheck, MessageSquareText } from 'lucide-react';
import { sourceNames } from '../../../shared/rules.js';

const percentage = (count, total) => Math.round(count / (total || 1) * 100);

/**
 * Use live diagnostic count when signals have labels, or the most recent pulse breakdown.
 * The colored bar and textual counts share the same denominator.
 */
export function Diagnostics({ pulse, diagnostics, showBoth = false }) {
  const recent = Object.values(diagnostics ?? {}).some(Boolean) ? diagnostics : pulse.lostTags;
  const entries = Object.entries(recent ?? {});
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  const follows = percentage(pulse.following, pulse.total);
  const lost = pulse.total ? 100 - follows : 0;
  return <section className="panel diagnostics">
    <div className="section-head"><div><p className="eyebrow"><AlignLeft size={15} /> Pulse check</p>
      <h2>What students need</h2></div><span className="muted">{pulse.total} responses</span></div>
    <div className="ratio-label"><span className="mint-text">{follows}% Following</span>
      <span className="rose-text">{lost}% Lost</span></div>
    <div className="ratio-track" aria-hidden="true">
      <div style={{ width: follows + '%' }} /><div style={{ width: lost + '%' }} />
    </div>
    {total > 0 && <div className="stacked" aria-label="Distribution of confusion causes">
      {entries.map(([name, count], index) => <span key={name} className={'segment shade-' + index}
        style={{ flexGrow: count }} title={name + ': ' + percentage(count, total) + '%'} />)}
    </div>}
    <div className="cause-grid">
      {entries.map(([name, count], index) => <div key={name} className="cause">
        <span className={'dot shade-' + index}>{name}</span><strong>{percentage(count, total)}%</strong>
      </div>)}
    </div>
    {showBoth && <div className="cause-grid confirmation-grid">
      {Object.entries(pulse.followingTags ?? {}).map(([name, count]) => <div key={name} className="cause">
        <span>{name}</span><strong>{count}</strong>
      </div>)}
    </div>}
  </section>;
}

/**
 * Existing ordering comes from the room snapshot so status changes are consistent between viewers.
 * Phrasings remain collapsed until the teacher chooses to inspect them.
 */
export function DoubtBoard({ state, resolve, disabled }) {
  return <section className="panel doubts">
    <div className="section-head"><div><p className="eyebrow"><MessageSquareText size={15} /> Doubt board</p>
      <h2>Topics to revisit</h2></div><span className="count">{state.clusters.length}</span>
    </div>
    {state.clusters.length === 0 && <div className="empty">
      <MessageSquareText size={31} strokeWidth={1.4} /><strong>No doubts yet</strong>
      <p>Related questions will appear together here as students submit them.</p>
    </div>}
    <div className="topic-list">
      {state.clusters.map(cluster => <article key={cluster.id} className={'topic-card ' + (cluster.resolved ? 'resolved' : '')}>
        <div className="topic-head"><h3>{cluster.title}</h3><span className="count">{cluster.count}</span></div>
        <div className="sources">{cluster.sources.map(source => <span key={source}>{sourceNames[source]}</span>)}</div>
        <div className="topic-actions">
          <details><summary>View phrasings</summary><ul>
            {cluster.notes.map((note, index) => <li key={index}>{note.text}
              {note.timestampRef && <small>{note.timestampRef}</small>}</li>)}
          </ul></details>
          {cluster.resolved ? <span className="mint-text"><CircleCheck size={15} /> Resolved</span> : <button
            className="button tiny secondary" disabled={disabled} onClick={() => resolve(cluster.id)}>Resolve ✓</button>}
        </div>
      </article>)}
    </div>
    <footer>Filtered spam/off-topic: {state.spamBlockedCount}
      {state.classifierStatus && <span>{state.classifierStatus}</span>}</footer>
  </section>;
}

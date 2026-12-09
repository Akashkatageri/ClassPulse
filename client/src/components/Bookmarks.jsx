import { Bookmark } from 'lucide-react';
import { Modal, NoteForm } from './Primitives.jsx';
import { timeLabel } from '../browser.js';

/**
 * Keep the draft in the bookmark drawer while the student reads the lecture status.
 * Each saved timestamp has a separate submission and acknowledgement.
 */
export function Bookmarks({ entries, onClose, submit, busy, online, notice, sent }) {
  return <Modal title="My Bookmarks" className="bookmark-drawer" onClose={onClose}>
    <p className="muted">Saved on this device. Send a detail anonymously when you’re ready.</p>
    {!entries.length && <div className="empty"><Bookmark size={28} /><p>No bookmarks yet. Tap I’m Lost to save your place.</p></div>}
    <div className="bookmark-list">
      {entries.map(entry => <article key={entry.id}>
        <h3>{timeLabel(entry.time)} · {entry.tag || 'I’m Lost'}</h3>
        <p className="muted">{entry.topic}</p>
        {sent.includes(entry.id) ? <p className="mint-text">Sent anonymously</p> : <NoteForm
          label="Add specific details" placeholder="What prerequisite would help?"
          action={text => submit(entry, text)} disabled={busy || !online} />}
      </article>)}
    </div>
    {notice && <p className="notice" role="status">{notice}</p>}
  </Modal>;
}

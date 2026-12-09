import { useEffect, useRef } from 'react';
import { AudioLines, X } from 'lucide-react';

export function Brand() {
  return <a className="brand" href="/" aria-label="ClassPulse home">
    <span className="brand-icon"><AudioLines size={20} aria-hidden="true" /></span><span>ClassPulse</span>
  </a>;
}

export function Status({ online, children }) {
  return <span className={'status ' + (online ? 'ready' : '')}><i aria-hidden="true" />{children}</span>;
}

export function Loading({ error, teacher = false }) {
  return <main className="loading">
    <Brand />
    <p role="status">{error || 'Connecting to your classroom…'}</p>
    {teacher && error && <p>Open the original host tab or use a private link from the teacher.</p>}
    {error && <a className="button secondary" href="/">ClassPulse home</a>}
  </main>;
}

// Native dialogs provide keyboard focus and allow Escape to return to the caller.
export function Modal({ title, onClose, children, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className={'modal ' + className} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className="modal-head"><h2>{title}</h2>
      <button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={20} /></button>
    </header>
    {children}
  </dialog>;
}

/**
 * Keep the current contents after a rejected submission so the student can correct or retry it.
 * Clear the form only after the server accepts the note.
 */
export function NoteForm({ label, placeholder, action, button = 'Send anonymously', disabled = false, children }) {
  return <form className="note-form" onSubmit={async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const text = new FormData(form).get('text');
    if (await action(text)) form.reset();
  }}>
    <label>{label}<input name="text" required minLength={4} maxLength={140} placeholder={placeholder} /></label>
    {children}
    <button type="submit" className="button secondary" disabled={disabled}>{button}</button>
  </form>;
}

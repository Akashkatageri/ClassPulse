import { useEffect, useState } from 'react';

// Keep the app functional on browsers that restrict local storage.
const memory = new Map();
export function read(key, fallback = null, session = false) {
  if (memory.has(key)) return memory.get(key);
  try {
    return JSON.parse((session ? sessionStorage : localStorage).getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * Return persistence status to callers that need to inform the user.
 * Keeping a memory copy lets the current tab continue when storage is restricted.
 */
export function save(key, value, session = false) {
  memory.set(key, value);
  try {
    (session ? sessionStorage : localStorage).setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * Prefer the native UUID API on secure origins.
 * The fallback uses cryptographic bytes for local-network HTTP development.
 */
export function uuid() {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const value = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return [value.slice(0, 8), value.slice(8, 12), value.slice(12, 16), value.slice(16, 20), value.slice(20)].join('-');
}

export function studentId() {
  const key = 'classpulse.device';
  const existing = read(key);
  if (typeof existing === 'string' && /^[a-f0-9-]{36}$/i.test(existing)) return existing;
  const created = uuid();
  save(key, created);
  return created;
}

// Keep the capability in the browser session and strip the fragment after a private pocket handoff.
export function teacherPass(code) {
  const key = 'classpulse.host.' + code;
  const fragment = new URLSearchParams(location.hash.slice(1)).get('host');
  if (fragment && /^[A-Za-z0-9_-]{32}$/.test(fragment)) {
    save(key, fragment, true);
    history.replaceState(null, '', location.pathname + location.search);
    return fragment;
  }
  return read(key, '', true);
}

// Clear the teacher grant for this browser session without changing the students' room.
export function clearTeacherPass(code) {
  save('classpulse.host.' + code, '', true);
}

/**
 * Use quarter-second updates to keep countdowns responsive around a second boundary.
 * A clock tick does not make a network request.
 */
export function useClock() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export const secondsLeft = (until, now) => Math.max(0, Math.ceil((until - now) / 1000));
export const timeLabel = time => new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function vibrate(pattern) {
  return navigator.vibrate?.(pattern) ?? false;
}

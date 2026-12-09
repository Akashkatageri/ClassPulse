import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';

export const socket = io({ autoConnect: false });

/**
 * Translate connection and acknowledgement failures to a consistent UI response.
 * Do not retry automatically because the server may already have accepted the first request.
 */
export async function send(event, payload) {
  if (!socket.connected) return { ok: false, error: 'Connecting to ClassPulse. Please try again.' };
  try {
    const answer = await socket.timeout(4_000).emitWithAck(event, payload);
    return answer ?? { ok: false, error: 'No reply from the server.' };
  } catch {
    return { ok: false, error: 'The server did not respond. Check your connection and retry.' };
  }
}

// Subscribe before connecting so a fast handshake cannot miss the initial state.
export function useRoom({ event, payload, host = false }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [online, setOnline] = useState(false);

  useEffect(() => {
    let active = true;
    /**
     * Rejoin each time a fresh transport connects so permission checks run again.
     * Wait for the server to acknowledge membership before enabling lecture actions.
     */
    async function join() {
      setOnline(false);
      if (!event) {
        setOnline(true);
        setError('');
        return;
      }
      const response = await send(event, payload);
      if (!active || !socket.connected) return;
      setOnline(response.ok);
      setError(response.ok ? '' : response.error);
      if (response.ok) setState(host ? response.roomState : response);
    }
    function disconnected() {
      setOnline(false);
      setError('Connection interrupted. Reconnecting…');
    }
    function expired() {
      setOnline(false);
      setError('This classroom has closed.');
    }
    const roomUpdate = data => setState(data);
    /**
     * Use a functional update to keep independent broadcasts from overwriting one another.
     * Ignore patches until the initial join establishes the room state.
     */
    const patch = data => setState(previous => previous && { ...previous, ...data });
    const controls = data => {
      // The control broadcast deliberately omits per-student response state.
      const { votedPulseId: omittedVote, exitSubmitted: omittedExit, ...publicData } = data;
      patch(publicData);
    };
    const pulse = data => patch({ pulse: data });
    const addressed = ({ addressVersion, message }) => patch({ addressVersion, addressMessage: message });
    const bindings = [
      ['connect', join], ['disconnect', disconnected], ['connect_error', disconnected],
      [host ? 'host:expired' : 'student:expired', expired],
      ...(host ? [['room:state', roomUpdate]] : [
        ['student:controls', controls], ['student:pulse_start', pulse], ['student:addressed', addressed],
      ]),
    ];
    for (const [name, handler] of bindings) socket.on(name, handler);
    if (socket.connected) void join();
    else socket.connect();
    return () => {
      active = false;
      for (const [name, handler] of bindings) socket.off(name, handler);
    };
  }, [event, payload, host]);

  return { state, error, online };
}

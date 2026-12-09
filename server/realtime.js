import { timingSafeEqual } from 'node:crypto';
import { Server } from 'socket.io';
import { intervals, isCode, isId } from '../shared/rules.js';
import { fail, ok } from './roomStore.js';
import { hostState, studentState } from './metrics.js';
import { simulate } from './simulator.js';

const hostGroup = code => 'host-' + code;
const studentGroup = code => 'student-' + code;
const unauthorized = () => fail('Join the room with an authorized link first.');

/**
 * Check the capability format first so the constant-time comparison always receives equal-length buffers.
 * Never send a host grant in a regular room snapshot.
 */
function matchesOwner(value, owner) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{32}$/.test(value)
    && timingSafeEqual(Buffer.from(value), Buffer.from(owner));
}

// Viewers on the same public origin work behind a tunnel without enabling cross-origin sockets.
export function allowsOrigin(origin, host, publicOrigin) {
  if (origin === undefined) return true;
  try {
    const url = new URL(origin);
    return ['https:', 'http:'].includes(url.protocol) && (url.host === host || url.origin === publicOrigin);
  } catch {
    return false;
  }
}

/**
 * The production page and sockets use the same HTTP listener.
 * The short payload ceiling accommodates all field limits without accepting large messages.
 */
export function attachRealtime(http, store, { publicOrigin, tickMs = intervals.tick } = {}) {
  const io = new Server(http, {
    maxHttpBufferSize: 8_192,
    allowRequest: (req, done) => done(null, allowsOrigin(req.headers.origin, req.headers.host, publicOrigin)),
  });
  const publish = room => io.to(hostGroup(room.code)).emit('room:state', hostState(room, store.clock()));
  const broadcast = (room, event, data) => io.to(studentGroup(room.code)).emit(event, data);
  const publicControls = room => broadcast(room, 'student:controls', studentState(room));

  function onSocket(socket) {
    let binding = null;
    let windowStart = 0;
    let requests = 0;
    /**
     * A socket has one role and one room at a time.
     * Detach before changing rooms to keep attendance and broadcast subscriptions aligned.
     */
    const detach = () => {
      if (binding?.role === 'student') {
        store.disconnect(binding.room, binding.sessionId);
        socket.leave(studentGroup(binding.room.code));
        if (store.find(binding.room.code)) publish(binding.room);
      }
      if (binding?.role === 'host') socket.leave(hostGroup(binding.room.code));
      binding = null;
    };

    // Bind trusted identity to this connection, not the values repeated in later messages.
    function register(event, role, action) {
      socket.on(event, async (data, ack) => {
        if (typeof ack !== 'function') return;
        if (!data || typeof data !== 'object' || Array.isArray(data)) return ack(fail('Invalid request.'));
        const now = store.clock();
        if (now - windowStart > 10_000) {
          windowStart = now;
          requests = 0;
        }
        if (++requests > 45) return ack(fail('Too many requests. Please wait.'));
        const room = isCode(data.roomCode) ? store.find(data.roomCode) : null;
        if (role && (!room || binding?.role !== role || binding.room !== room)) return ack(unauthorized());
        if (role === 'student' && data.sessionId !== binding.sessionId) return ack(unauthorized());
        try {
          return ack(await action(room, data));
        } catch (error) {
          // Surface a safe failure to the client and avoid logging payloads.
          console.error('ClassPulse socket handler failed', event, error.name);
          return ack(fail('We could not finish that action. Try again.'));
        }
      });
    }

    /**
     * Return the private host grant only to the socket that created this room.
     * A reload can use that same grant without requiring an account.
     */
    register('host:create_room', null, (_, { topic, mode }) => {
      const result = store.create(topic, mode);
      if (!result.ok) return result;
      const { room } = result;
      detach();
      binding = { room, role: 'host' };
      socket.join(hostGroup(room.code));
      return ok({ roomCode: room.code, pass: room.owner, roomState: hostState(room, store.clock()) });
    });

    /**
     * Desktop reloads and pocket mode share the same owner check.
     * A teacher can open a second device without evicting the first dashboard.
     */
    register('host:join_pocket', null, (room, { pass }) => {
      if (!room || !matchesOwner(pass, room.owner)) return unauthorized();
      if (binding?.room !== room || binding.role !== 'host') {
        detach();
        binding = { room, role: 'host' };
        socket.join(hostGroup(room.code));
      }
      return ok({ roomState: hostState(room, store.clock()) });
    });

    /**
     * Treat an unchanged join as idempotent.
     * Validate a new device before dropping an existing binding so an invalid join cannot change attendance.
     */
    register('student:join', null, (room, { sessionId, exit = false }) => {
      if (!room) return fail('Room not found or expired.');
      if (!isId(sessionId) || typeof exit !== 'boolean') return fail('Invalid student session.');
      if (binding?.room !== room || binding.sessionId !== sessionId || binding.exit !== exit) {
        const connected = store.connect(room, sessionId);
        if (!connected.ok) return connected;
        detach();
        binding = { room, role: 'student', sessionId, exit };
        socket.join(studentGroup(room.code));
        publish(room);
      }
      return ok(studentState(room, sessionId));
    });

    /**
     * Route every action according to the role and mode assigned at join.
     * An exit device cannot submit live signals even if it sets fields resembling the live view.
     */
    register('student:signal', 'student', (room, data) =>
      binding.exit ? fail('Use the exit-ticket form.') : store.signal(room, binding.sessionId, data));
    register('student:pulse_vote', 'student', (room, data) =>
      store.vote(room, binding.sessionId, { ...data, exit: binding.exit }));
    register('student:doubt', 'student', (room, data) =>
      binding.exit !== (data.source === 'exit')
        ? fail('Feedback source does not match this page.') : store.doubt(room, binding.sessionId, data));

    // Push controls immediately; user feedback only appears on a scheduled room tick.
    const hostAction = (event, action) => register(event, 'host', (room, data) => {
      const result = action(room, data);
      if (result.ok) publish(room);
      return result;
    });

    hostAction('host:start_pulse', room => {
      const result = store.startPulse(room);
      if (result.ok) broadcast(room, 'student:pulse_start', result.pulse);
      return result;
    });
    hostAction('host:mark_addressed', room => {
      const result = store.mark(room);
      if (result.ok) broadcast(room, 'student:addressed', {
        message: 'Professor addressed the spike — still stuck?', addressVersion: room.checkpointCount,
      });
      return result;
    });
    /**
     * Set an absolute end for the shared writing pause.
     * Clients can show a countdown while the server rejects notes after that deadline.
     */
    hostAction('host:toggle_doubts', (room, { enabled }) => {
      if (room.endedAt !== null || room.mode !== 'live' || typeof enabled !== 'boolean') return fail('Invalid doubt control.');
      room.doubtsUntil = enabled ? store.clock() + intervals.doubts : 0;
      publicControls(room);
      return ok();
    });
    hostAction('host:toggle_jitter', (room, { jitterMode }) => {
      if (!['fast', 'live'].includes(jitterMode)) return fail('Invalid privacy setting.');
      room.jitterMode = jitterMode;
      return ok();
    });
    hostAction('host:resolve_doubt', (room, { clusterId }) => {
      const cluster = isId(clusterId) && room.clusters.find(entry => entry.id === clusterId);
      if (!cluster) return fail('Doubt card not found.');
      cluster.resolved = true;
      return ok();
    });
    hostAction('host:simulate_class', room => {
      const result = simulate(store, room, (event, data) => broadcast(room, event, data));
      if (result.ok) publicControls(room);
      return result;
    });
    hostAction('host:end_lecture', room => {
      const result = store.end(room);
      publicControls(room);
      return result;
    });
    socket.on('disconnect', detach);
  }

  // Separate feedback publication from network classification so a provider timeout cannot stall the radar.
  const timer = setInterval(() => {
    for (const room of store.rooms.values()) {
      if (!store.find(room.code)) {
        broadcast(room, 'student:expired');
        io.to(hostGroup(room.code)).emit('host:expired');
        store.rooms.delete(room.code);
        continue;
      }
      const tick = store.tick(room);
      io.to(hostGroup(room.code)).emit('room:tick', tick);
      publish(room);
      store.applyDoubts(room).catch(error => {
        room.classifierStatus = 'A feedback item could not be classified';
        console.error('ClassPulse feedback processing failed', error.name);
      });
    }
  }, tickMs);
  timer.unref();
  io.on('connection', onSocket);
  return { io, close: () => { clearInterval(timer); return io.close(); } };
}

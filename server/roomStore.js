import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { intervals, isMode, isTag, isText } from '../shared/rules.js';
import { makeClassifier, recordDoubt } from './doubtEngine.js';
import { measure, report } from './metrics.js';

export const ok = payload => ({ ok: true, ...payload });
export const fail = error => ({ ok: false, error });

// Queue work stays associated with a room and is discarded with it.
export function createStore({ clock = Date.now, random = randomInt, classify = makeClassifier() } = {}) {
  const rooms = new Map();

  /**
   * Codes are easy to enter from a projector. They identify the room but grant no teacher permissions.
   * Linear probing after a collision guarantees a result while the room limit stays below the available code space.
   */
  function create(topic, mode) {
    if (!isText(topic, 2, 90) || !isMode(mode)) return fail('Enter a topic and select a lecture mode.');
    if (rooms.size >= 200) return fail('The server is at capacity. Try again shortly.');
    const start = random(1000, 10000);
    let index = 0;
    while (rooms.has(String(1000 + ((start - 1000 + index) % 9000)))) index++;
    const code = String(1000 + ((start - 1000 + index) % 9000));
    const createdAt = clock();
    const room = {
      code, topic: topic.trim(), mode, createdAt, closesAt: createdAt + intervals.idle,
      owner: randomBytes(24).toString('base64url'), endedAt: null,
      connected: new Map(), members: new Set(), cooldowns: new Map(),
      lost: new Map(), slow: new Map(), queue: [], pulses: new Map(), pulse: null,
      clicked: new Set(), clusters: [], exitVoters: new Set(), timeline: [], checkpoints: [],
      peak: { time: createdAt, score: 0 }, jitterMode: 'live', doubtsUntil: 0,
      checkpointCount: 0, spamBlockedCount: 0, prerequisiteCount: 0,
      simulated: false, simulating: false, processingDoubts: false, classifierStatus: '',
    };
    rooms.set(code, room);
    return ok({ room });
  }

  /**
   * Enforce the deadline on lookup even if a request arrives between housekeeping ticks.
   * The periodic loop then removes the expired object.
   */
  function find(code) {
    const room = rooms.get(code);
    return room && room.closesAt > clock() ? room : null;
  }

  /**
   * Count people using the device identifier, and count transport references separately.
   * Closing one of several tabs should not remove that device from attendance.
   */
  function connect(room, id) {
    if (!room.members.has(id) && room.members.size >= 600) return fail('This room has reached its device limit.');
    room.members.add(id);
    room.connected.set(id, (room.connected.get(id) ?? 0) + 1);
    return ok();
  }

  /**
   * Remove a device from attendance when its final transport disconnects.
   * Retain its room membership and cooldowns so reconnecting cannot reset them.
   */
  function disconnect(room, id) {
    const active = room.connected.get(id) ?? 0;
    if (active <= 1) room.connected.delete(id);
    else room.connected.set(id, active - 1);
  }

  // Reserve cooldown at receipt, before any feedback becomes visible.
  function queue(room, item, channel, cooldown = 0) {
    const now = clock();
    const key = channel + ':' + item.sessionId;
    const until = room.cooldowns.get(key) ?? 0;
    if (until > now) {
      return { ...fail('Please wait before sending again.'), cooldownRemaining: Math.ceil((until - now) / 1000) };
    }
    if (room.queue.length >= 300) return fail('Feedback is busy. Please try again.');
    const fast = room.jitterMode === 'fast';
    if (cooldown) room.cooldowns.set(key, now + cooldown);
    room.queue.push({ ...item, due: now + random(fast ? 1000 : 5000, fast ? 2001 : 12001) });
    return ok(cooldown ? { cooldownRemaining: cooldown / 1000 } : {});
  }

  /**
   * Use independent cooldowns for lost and slow signals.
   * A student can ask for a slower pace after flagging a specific gap.
   */
  function signal(room, sessionId, { type, tag }) {
    if (room.endedAt !== null || room.mode !== 'live') return fail('Live signals are closed.');
    if (!['lost', 'slow'].includes(type) || (tag !== undefined && (type !== 'lost' || !isTag('lost', tag)))) {
      return fail('Choose a valid signal.');
    }
    const answer = queue(room, { kind: type, sessionId, tag }, type, intervals.signal);
    if (answer.ok && tag === 'Missing basics') room.prerequisiteCount++;
    return answer;
  }

  /**
   * Keep older ballots available for reporting after the current prompt is replaced.
   * An earlier ballot can still be in the privacy queue when a new prompt opens.
   */
  function startPulse(room) {
    if (room.endedAt !== null || room.mode !== 'live') return fail('Live pulse checks are closed.');
    if (room.pulse?.endsAt > clock()) return fail('A pulse check is already open.');
    if (room.pulses.size >= 150) return fail('This room has reached its pulse limit.');
    const pulse = { id: randomUUID(), endsAt: clock() + intervals.pulse, accepted: new Set(), votes: new Map() };
    room.pulse = pulse;
    room.pulses.set(pulse.id, pulse);
    return ok({ pulse: { id: pulse.id, endsAt: pulse.endsAt, durationSec: 15 } });
  }

  /**
   * Check the deadline and choice against the server’s current pulse.
   * Mark participation on receipt to block a second submission during the hold.
   */
  function vote(room, sessionId, { status, tag, pulseId, exit = false }) {
    if (!isTag(status, tag) || typeof exit !== 'boolean') return fail('Choose a valid response.');
    const pulse = room.pulse;
    if (!exit && (room.endedAt !== null || !pulse || pulse.id !== pulseId || pulse.endsAt <= clock())) {
      return fail('This pulse check has closed.');
    }
    const accepted = exit ? room.exitVoters : pulse.accepted;
    if (accepted.has(sessionId)) return fail('Your response was already received.');
    const answer = queue(room, { kind: 'vote', sessionId, status, tag, exit, pulseId }, 'vote');
    if (answer.ok) accepted.add(sessionId);
    return answer;
  }

  /**
   * An ended lecture closes the live inbox while keeping bookmark and exit feedback.
   * All entry points share one cooldown so changing routes cannot bypass it.
   */
  function doubt(room, sessionId, { text, source, timestampRef }) {
    if (!['live', 'bookmark', 'exit'].includes(source) || !isText(text, 4, 140)) {
      return fail('Enter a note between 4 and 140 characters.');
    }
    if (timestampRef !== undefined && (source !== 'bookmark' || !isText(timestampRef, 1, 65))) {
      return fail('Choose a valid bookmark.');
    }
    if (source === 'live' && (room.doubtsUntil <= clock() || room.endedAt !== null)) {
      return fail('The live doubt box is locked.');
    }
    // The short-writing prompt is guidance; meaningful notes can exceed five words.
    return queue(room, { kind: 'doubt', sessionId, text: text.trim(), source, timestampRef },
      'doubt', intervals.doubts);
  }

  /**
   * Clear both applied signals and pending signals at the checkpoint.
   * A signal still in the queue should not reintroduce confusion from before the explanation.
   */
  function mark(room) {
    if (room.endedAt !== null || room.mode !== 'live') return fail('The live lecture is closed.');
    room.lost.clear();
    room.slow.clear();
    room.queue = room.queue.filter(item => !['lost', 'slow'].includes(item.kind));
    for (const key of room.cooldowns.keys()) {
      if (key.startsWith('lost:') || key.startsWith('slow:')) room.cooldowns.delete(key);
    }
    room.checkpoints.push(clock());
    room.checkpointCount++;
    return ok();
  }

  // The initial end time fixes the two-hour deadline even if the host retries.
  function end(room) {
    if (room.endedAt === null) {
      room.endedAt = clock();
      room.closesAt = room.endedAt + intervals.postClass;
      room.doubtsUntil = 0;
      room.queue = room.queue.filter(item => !['lost', 'slow'].includes(item.kind));
      if (room.pulse) room.pulse.endsAt = Math.min(room.pulse.endsAt, room.endedAt);
    }
    return ok({ summary: report(room) });
  }

  /**
   * Exit feedback is a separate ballot for the report.
   * It does not change the live pulse ratio projected during a lecture.
   */
  function applyVote(room, item) {
    if (item.exit && !room.pulses.has('exit')) room.pulses.set('exit', { id: 'exit', votes: new Map() });
    const pulse = room.pulses.get(item.exit ? 'exit' : item.pulseId);
    pulse.votes.set(item.sessionId, { status: item.status, tag: item.tag });
    if (item.tag === 'Missing basics') room.prerequisiteCount++;
  }

  /**
   * Process one queue per room in order so two similar notes can share a cluster.
   * Other rooms and the comprehension timeline continue while the provider answers.
   */
  async function applyDoubts(room) {
    if (room.processingDoubts) return;
    room.processingDoubts = true;
    try {
      let index = room.queue.findIndex(item => item.kind === 'doubt' && item.due <= clock());
      while (index !== -1 && find(room.code) === room) {
        const [item] = room.queue.splice(index, 1);
        const decision = await classify(item.text, room);
        if (find(room.code) === room) recordDoubt(room, item, decision);
        index = room.queue.findIndex(entry => entry.kind === 'doubt' && entry.due <= clock());
      }
    } finally {
      room.processingDoubts = false;
    }
  }

  /**
   * Apply every eligible non-text item in one batch and publish a single aggregate.
   * No chart point carries a device ID or an individual submission time.
   */
  function tick(room) {
    const now = clock();
    room.queue = room.queue.filter(item => {
      if (item.due > now || item.kind === 'doubt') return true;
      if (item.kind === 'vote') applyVote(room, item);
      if (item.kind === 'lost') room.lost.set(item.sessionId, { until: now + intervals.decay, tag: item.tag });
      if (item.kind === 'slow') room.slow.set(item.sessionId, now + intervals.decay);
      return false;
    });
    // Keep only three minutes of samples and checkpoint markers for chart rendering.
    const sample = measure(room, now);
    if (room.endedAt === null) {
      room.timeline = [...room.timeline.filter(point => point.time >= now - 180_000), {
        time: now, score: sample.confusionScore,
      }];
      if (sample.confusionScore > room.peak.score) room.peak = { time: now, score: sample.confusionScore };
    }
    room.checkpoints = room.checkpoints.filter(time => time >= now - 180_000 || room.endedAt !== null);
    for (const [key, until] of room.cooldowns) {
      if (until <= now) room.cooldowns.delete(key);
    }
    return sample;
  }

  return { rooms, create, find, connect, disconnect, signal, startPulse, vote, doubt, mark, end, tick, applyDoubts, clock };
}

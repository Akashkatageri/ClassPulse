import { tags } from '../shared/rules.js';

// Map student activity to counts before building any public view.
function breakdown(tagList, votes) {
  return Object.fromEntries(tagList.map(tag => [tag, votes.filter(vote => vote.tag === tag).length]));
}

/**
 * Both status paths have their own distribution.
 * An absent pulse is represented by zero counts so every dashboard can render its initial state.
 */
export function pulseMetrics(pulse) {
  const votes = [...(pulse?.votes.values() ?? [])];
  const lost = votes.filter(vote => vote.status === 'lost');
  const following = votes.filter(vote => vote.status === 'following');
  return {
    id: pulse?.id, total: votes.length, lost: lost.length, following: following.length,
    lostTags: breakdown(tags.lost, lost), followingTags: breakdown(tags.following, following),
  };
}

/**
 * Expire entries before dividing by current attendance.
 * Use a minimum denominator of one and cap scores to handle recent signals from devices that disconnected.
 */
export function measure(room, now) {
  for (const [id, signal] of room.lost) {
    if (signal.until <= now) room.lost.delete(id);
  }
  for (const [id, expires] of room.slow) {
    if (expires <= now) room.slow.delete(id);
  }
  const connectedCount = room.connected.size;
  const confusionScore = Math.min(100, Math.round(room.lost.size / Math.max(connectedCount, 1) * 100));
  return {
    time: now, connectedCount, confusionScore, activeSlowCount: room.slow.size,
    isSpike: confusionScore >= 25 && room.lost.size >= 2, bufferedCount: room.queue.length,
    diagnostics: breakdown(tags.lost, [...room.lost.values()]), pulseStats: pulseMetrics(room.pulse),
  };
}

/**
 * Serialize only display values. Membership sets and extracted keywords are internal.
 * Put unresolved questions first while preserving a descending count within each group.
 */
function publicClusters(room) {
  return room.clusters.map(cluster => ({
    id: cluster.id, title: cluster.title, count: cluster.members.size,
    sources: [...cluster.sources], notes: cluster.notes, resolved: cluster.resolved,
  })).sort((a, b) => Number(a.resolved) - Number(b.resolved) || b.count - a.count);
}

/**
 * Combine released votes from each pulse and the exit ticket.
 * Each response counts once per prompt, even when one device answered several prompts.
 */
export function report(room, clusters = publicClusters(room)) {
  const byCount = [...clusters].sort((a, b) => b.count - a.count);
  const votes = [...room.pulses.values()].flatMap(pulse => [...pulse.votes.values()]);
  const pulse = pulseMetrics({ votes: new Map(votes.map((vote, index) => [index, vote])) });
  return {
    peak: room.peak, pulse, revision: byCount.slice(0, 3),
    gaps: byCount.filter(cluster => cluster.sources.includes('bookmark')),
    missingBasics: room.prerequisiteCount, checkpoints: room.checkpointCount,
    resolved: clusters.filter(cluster => cluster.resolved).length,
    clicked: room.clicked.size, spam: room.spamBlockedCount,
  };
}

/**
 * Produce one teacher snapshot suitable for an initial join or reconnection.
 * The recap remains live because it is derived from current room state.
 */
export function hostState(room, now) {
  return {
    code: room.code, topic: room.topic, mode: room.mode, ended: room.endedAt !== null,
    closesAt: room.closesAt, doubtsUntil: room.doubtsUntil, jitterMode: room.jitterMode,
    pulse: room.pulse && { id: room.pulse.id, endsAt: room.pulse.endsAt },
    timeline: room.timeline, checkpoints: room.checkpoints, clusters: publicClusters(room),
    simulated: room.simulated, spamBlockedCount: room.spamBlockedCount, clickedCount: room.clicked.size,
    classifierStatus: room.classifierStatus, summary: room.endedAt !== null ? report(room) : null,
    ...measure(room, now),
  };
}

// Students receive room controls and their own completion state only.
export function studentState(room, sessionId) {
  return {
    topic: room.topic, mode: room.mode, pulse: room.pulse && { id: room.pulse.id, endsAt: room.pulse.endsAt },
    ended: room.endedAt !== null, closesAt: room.closesAt, doubtsUntil: room.doubtsUntil,
    votedPulseId: room.pulse?.accepted.has(sessionId) ? room.pulse.id : null,
    exitSubmitted: room.exitVoters.has(sessionId), addressVersion: room.checkpointCount,
  };
}

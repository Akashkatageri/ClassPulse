import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { createStore } from '../server/roomStore.js';
import { hostState, report, studentState } from '../server/metrics.js';
import { localClassification } from '../server/doubtEngine.js';
import { intervals } from '../shared/rules.js';

/**
 * The fake clock avoids waiting for real cooldowns and privacy delays.
 * Inject deterministic delay endpoints while preserving the real room logic and cryptographic IDs.
 */
function fixture(options = {}) {
  let now = 1_000_000;
  const store = createStore({ clock: () => now, random: (min, max) => options.last ? max - 1 : min,
    classify: (text, room) => localClassification(text, room.clusters) });
  const { room } = store.create('Pointers and memory', options.mode ?? 'live');
  const person = () => {
    const id = randomUUID();
    assert.equal(store.connect(room, id).ok, true);
    return id;
  };
  return { store, room, person, advance: ms => { now += ms; }, time: () => now };
}

test('creates distinct four-digit codes on a random collision', () => {
  const { store, room } = fixture();
  assert.match(room.code, /^[0-9]{4}$/);
  assert.notEqual(store.create('Memory', 'live').room.code, room.code);
});

test('rejects invalid topics and room modes', () => {
  const { store } = fixture();
  assert.equal(store.create(' ', 'live').ok, false);
  assert.equal(store.create('Memory', 'invalid').ok, false);
});

test('multiple tabs for one device count once until all disconnect', () => {
  const { store, room, person } = fixture();
  const id = person();
  store.connect(room, id);
  assert.equal(store.tick(room).connectedCount, 1);
  store.disconnect(room, id);
  assert.equal(store.tick(room).connectedCount, 1);
  store.disconnect(room, id);
  assert.equal(store.tick(room).connectedCount, 0);
});

// Check each queue endpoint while testing behavior before and after a release.
for (const [mode, minimum, maximum] of [['live', 5_000, 12_000], ['fast', 1_000, 2_000]]) {
  test(mode + ' buffers a signal until the minimum delay', () => {
    const { store, room, person, advance } = fixture();
    room.jitterMode = mode;
    assert.equal(store.signal(room, person(), { type: 'lost' }).ok, true);
    advance(minimum - 1);
    assert.equal(store.tick(room).confusionScore, 0);
    assert.equal(room.queue.length, 1);
    advance(1);
    assert.equal(store.tick(room).confusionScore, 100);
  });
  test(mode + ' uses the full maximum scheduling window', () => {
    const { store, room, person, time } = fixture({ last: true });
    room.jitterMode = mode;
    store.signal(room, person(), { type: 'lost' });
    assert.equal(room.queue[0].due, time() + maximum);
  });
}

test('reserves cooldown immediately and keeps lost and slow separate', () => {
  const { store, room, person } = fixture();
  const id = person();
  assert.equal(store.signal(room, id, { type: 'lost' }).ok, true);
  assert.equal(store.signal(room, id, { type: 'lost' }).cooldownRemaining, 60);
  assert.equal(store.signal(room, id, { type: 'slow' }).ok, true);
});

test('expires a released lost signal after 90 seconds', () => {
  const { store, room, person, advance } = fixture();
  store.signal(room, person(), { type: 'lost' });
  advance(5_000);
  assert.equal(store.tick(room).confusionScore, 100);
  advance(89_999);
  assert.equal(store.tick(room).confusionScore, 100);
  advance(1);
  assert.equal(store.tick(room).confusionScore, 0);
});

test('spike needs two unique lost devices as well as a 25 percent score', () => {
  const { store, room, person, advance } = fixture();
  const a = person();
  const b = person();
  for (let i = 0; i < 6; i++) person();
  store.signal(room, a, { type: 'lost' });
  advance(5_000);
  assert.equal(store.tick(room).isSpike, false);
  store.signal(room, b, { type: 'lost' });
  advance(5_000);
  assert.equal(store.tick(room).confusionScore, 25);
  assert.equal(store.tick(room).isSpike, true);
  person();
  assert.equal(store.tick(room).isSpike, false);
});

test('checkpoint removes delayed taps and releases cooldown with a marker', () => {
  const { store, room, person, advance, time } = fixture();
  const id = person();
  store.signal(room, id, { type: 'lost' });
  store.mark(room);
  assert.deepEqual(room.checkpoints, [time()]);
  advance(5_000);
  assert.equal(store.tick(room).confusionScore, 0);
  assert.equal(store.signal(room, id, { type: 'lost' }).ok, true);
});

test('rejects a tag from the other pulse path', () => {
  const { store, room, person } = fixture();
  const { pulse } = store.startPulse(room);
  assert.equal(store.vote(room, person(), { status: 'lost', tag: 'Crystal clear', pulseId: pulse.id }).ok, false);
});

test('rejects duplicate pulse votes during buffering', () => {
  const { store, room, person } = fixture();
  const id = person();
  const { pulse } = store.startPulse(room);
  const vote = { status: 'following', tag: 'Crystal clear', pulseId: pulse.id };
  assert.equal(store.vote(room, id, vote).ok, true);
  assert.equal(store.vote(room, id, vote).ok, false);
  assert.equal(studentState(room, id).votedPulseId, pulse.id);
});

test('rejects responses after the pulse deadline', () => {
  const { store, room, person, advance } = fixture();
  const { pulse } = store.startPulse(room);
  advance(intervals.pulse);
  const vote = { status: 'lost', tag: 'Missing basics', pulseId: pulse.id };
  assert.equal(store.vote(room, person(), vote).ok, false);
});

test('late queue releases count toward their own pulse', () => {
  const { store, room, person, advance } = fixture();
  const { pulse } = store.startPulse(room);
  advance(14_000);
  store.vote(room, person(), { status: 'lost', tag: 'Missing basics', pulseId: pulse.id });
  advance(1_000);
  assert.equal(store.startPulse(room).ok, true);
  advance(4_000);
  assert.equal(store.tick(room).pulseStats.total, 0);
  assert.equal(report(room).pulse.lostTags['Missing basics'], 1);
});

test('reports both symmetrical vote paths and diagnostics', () => {
  const { store, room, person, advance } = fixture();
  const { pulse } = store.startPulse(room);
  store.vote(room, person(), { status: 'lost', tag: 'Need an example', pulseId: pulse.id });
  store.vote(room, person(), { status: 'following', tag: 'Crystal clear', pulseId: pulse.id });
  advance(5_000);
  const stats = store.tick(room).pulseStats;
  assert.deepEqual([stats.total, stats.lost, stats.following], [2, 1, 1]);
  assert.equal(stats.lostTags['Need an example'], 1);
});

test('locks live doubts outside the open window and enforces length', () => {
  const { store, room, person, time } = fixture();
  const id = person();
  const item = { text: 'Explain pointer dereferencing again', source: 'live' };
  assert.equal(store.doubt(room, id, item).ok, false);
  room.doubtsUntil = time() + 10_000;
  assert.equal(store.doubt(room, id, { ...item, text: 'x' }).ok, false);
  assert.equal(store.doubt(room, id, { ...item, text: 'x'.repeat(141) }).ok, false);
  assert.equal(store.doubt(room, id, item).ok, true);
  assert.equal(store.doubt(room, id, item).cooldownRemaining, 30);
});

test('merges the pointer aliases, routes praise, and silently filters the canteen note', async () => {
  const { store, room, person, time, advance } = fixture();
  room.doubtsUntil = time() + 30_000;
  for (const text of ['What does *p mean in pointers?', 'Confused about pointer dereferencing',
    'Pointer syntax makes sense now', "bro let's go to canteen"]) {
    assert.equal(store.doubt(room, person(), { text, source: 'live' }).ok, true);
  }
  advance(5_000);
  await store.applyDoubts(room);
  const snapshot = hostState(room, time());
  assert.equal(snapshot.clusters.length, 1);
  assert.equal(snapshot.clusters[0].count, 2);
  assert.equal(snapshot.clickedCount, 1);
  assert.equal(snapshot.spamBlockedCount, 1);
});

test('does not mistake a negated statement for praise', () => {
  assert.equal(localClassification('This does not make sense', []).category, 'doubt');
  assert.equal(localClassification('The syntax is crystal clear', []).category, 'clicked');
  assert.equal(localClassification('aaaaaa', []).category, 'spam');
});

test('counts each contributor only once within a doubt cluster', async () => {
  const { store, room, person, advance } = fixture();
  const id = person();
  store.doubt(room, id, { text: 'What does pointer dereferencing mean', source: 'bookmark' });
  advance(30_000);
  await store.applyDoubts(room);
  store.doubt(room, id, { text: 'Help with pointer dereferencing', source: 'bookmark' });
  advance(5_000);
  await store.applyDoubts(room);
  assert.equal(room.clusters[0].members.size, 1);
  assert.equal(room.clusters[0].notes.length, 2);
});

test('accepts post-class bookmark notes and refreshes prerequisite gaps', async () => {
  const { store, room, person, advance, time } = fixture();
  store.end(room);
  assert.equal(store.doubt(room, person(), {
    text: 'Need more trigonometry examples', source: 'bookmark', timestampRef: '10:24 AM',
  }).ok, true);
  advance(5_000);
  await store.applyDoubts(room);
  assert.equal(hostState(room, time()).summary.gaps[0].notes[0].timestampRef, '10:24 AM');
});

test('exit-only rooms reject live actions and count a single exit response', () => {
  const { store, room, person, advance } = fixture({ mode: 'exit_only' });
  const id = person();
  const exit = { status: 'lost', tag: 'Missing basics', exit: true };
  assert.equal(store.startPulse(room).ok, false);
  assert.equal(store.signal(room, id, { type: 'lost' }).ok, false);
  assert.equal(store.vote(room, id, exit).ok, true);
  assert.equal(store.vote(room, id, exit).ok, false);
  advance(5_000);
  store.tick(room);
  assert.equal(report(room).pulse.lost, 1);
});

test('a retried end command never extends the two-hour retention period', () => {
  const { store, room, advance } = fixture();
  store.end(room);
  advance(intervals.postClass - 100);
  store.end(room);
  assert.equal(store.find(room.code), room);
  advance(100);
  assert.equal(store.find(room.code), null);
});

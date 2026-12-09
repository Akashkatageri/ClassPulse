import { randomUUID } from 'node:crypto';
import { intervals, tags } from '../shared/rules.js';
import { fail, ok } from './roomStore.js';

const demoNotes = [
  'What does pointer dereferencing mean', 'Confused about pointer dereferencing',
  'Explain pointer dereferencing again', 'Need another memory allocation example',
  'Memory allocation is fuzzy', 'Pointer syntax makes sense now',
  'Memory layout finally clicked', "bro let's go to canteen",
];

// The demonstration uses the same queue, voting rules and doubt classifier as live rooms.
export function simulate(store, room, broadcast) {
  if (room.endedAt !== null || room.mode !== 'live' || room.simulated || room.pulse?.endsAt > store.clock()) {
    return fail('Use a fresh live room for the class simulation.');
  }
  if (room.members.size > 588) return fail('This room is too full to add a simulated class.');
  room.simulating = true;
  room.simulated = true;
  const students = Array.from({ length: 12 }, () => randomUUID());
  for (const id of students) store.connect(room, id);
  const started = store.startPulse(room);
  if (!started.ok) {
    for (const id of students) store.disconnect(room, id);
    room.simulating = false;
    room.simulated = false;
    return started;
  }
  room.doubtsUntil = store.clock() + intervals.doubts;
  broadcast('student:pulse_start', started.pulse);
  const schedule = (delay, action) => {
    const timer = setTimeout(() => {
      if (store.find(room.code) === room) action();
    }, delay);
    timer.unref();
  };

  students.forEach((id, index) => schedule(700 + index * 440, () => {
    const status = index < 5 ? 'lost' : 'following';
    const tag = tags[status][index % 4];
    store.vote(room, id, { status, tag, pulseId: started.pulse.id });
    if (status === 'lost') store.signal(room, id, { type: 'lost', tag });
  }));
  demoNotes.forEach((text, index) => schedule(2_800 + index * 550, () => {
    store.doubt(room, students[index], { text, source: 'live' });
  }));
  schedule(11_000, () => {
    store.doubt(room, students[10], {
      text: 'I need help with the pointer dereferencing prerequisites.',
      source: 'bookmark', timestampRef: 'Missing basics · simulated bookmark',
    });
  });
  schedule(15_000, () => { room.simulating = false; });
  return ok();
}

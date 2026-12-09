/**
 * Keep both response paths the same length for the two-step prompt.
 * The browser and server use these same labels to avoid accepting values the UI cannot display.
 */
export const tags = Object.freeze({
  lost: Object.freeze(['Current step', 'Missing basics', 'Need an example', 'Going too fast']),
  following: Object.freeze(['Crystal clear', 'Ready to move on', 'Want a harder example', 'Good pace']),
});

/**
 * Durations use milliseconds internally. Only the display and cooldown acknowledgements
 * convert to seconds, so server deadlines never depend on a student’s clock.
 */
export const intervals = Object.freeze({
  tick: 2_000, pulse: 15_000, doubts: 30_000, signal: 60_000,
  decay: 90_000, postClass: 7_200_000, idle: 43_200_000,
});

// These predicates run on the server before room state changes.
export const isCode = value => typeof value === 'string' && /^[0-9]{4}$/.test(value);
export const isId = value => typeof value === 'string' && /^[a-f0-9-]{36}$/i.test(value)
  && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
export const isMode = value => ['live', 'exit_only'].includes(value);
export const isTag = (status, tag) => typeof status === 'string' && Object.hasOwn(tags, status) && tags[status].includes(tag);
/**
 * Check length before trimming to constrain payload size.
 * Reject control characters so topic and note text stay on one line.
 */
export const isText = (value, min, max) => typeof value === 'string' && value.length <= max
  && value.trim().length >= min && !/[\u0000-\u001f\u007f]/u.test(value);

export const zone = score => score >= 25 ? 'rose' : score >= 15 ? 'amber' : 'mint';

// Use a distinct source label for each entry point.
export const sourceNames = { live: 'Live', bookmark: 'Post-Class Bookmark', exit: 'Exit Ticket' };

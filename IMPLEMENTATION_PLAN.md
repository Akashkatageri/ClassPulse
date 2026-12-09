# ClassPulse implementation plan

## Goal and deliverables

Build a single-port classroom feedback app that lets students report confusion with two taps and gives teachers a live view of what to revisit. The MVP includes the host dashboard, anonymous student view, pocket controls, printable exit tickets, a live post-lecture summary, and a scripted class simulation. The complete feature and event requirements are in [PRD.md](PRD.md).

Deliver one source ZIP under 10 MB with the README, exact dependency versions or lockfile, Dockerfile, GitHub Actions workflow, and automated tests. Keep runtime configuration in the hosting environment. Add the actual demo video, live project, and LinkedIn post URLs once they exist, and verify all three before the judged upload.

## 1. Set up the project and define the room contract

- Put Express and Socket.IO in `server/`, React and Vite in `client/`, and automated checks in `tests/`. Vite proxies socket and API traffic in development. Express serves the production frontend and Socket.IO together on port 3000.
- Keep each room in an in-memory store keyed by a generated four-digit code. Track the topic, mode, connected sessions, cooldowns, queue, pulse window, timeline, checkpoints, clusters, and lecture end time. Inject time and randomness into core logic so tests can advance time without waiting.
- Validate every socket payload and enforce room membership and lifecycle rules on the server. Bind student events to the socket’s room and anonymous session. Count unique sessions with active sockets so a reconnect or duplicate tab does not inflate attendance.
- Use a room-scoped, cryptographically generated host capability issued when the lecture is created. Keep it out of the public join and exit URLs, room broadcasts, and logs. For pocket handoff, include it only in the private teacher link and remove it from the address bar once consumed. This adds permission checking without an account or login screen.
- Bound rooms, messages, queue sizes, snapshots, and session maps. Stop live controls when a room ends, retain bookmark and exit-ticket handling for two hours, then remove room state and pending work. Expect active rooms to be lost on restart. Run the MVP as one server instance.

## 2. Build room creation and the real-time feedback loop

- Wire the start page, host dashboard, and student join route first. The host receives aggregate ticks every two seconds. Show a three-minute Chart.js timeline with green, amber, and rose zones and a clear disconnected state.
- Validate a signal and reserve its cooldown before acknowledging it. Use cryptographic randomness to schedule release after 5–12 seconds in live mode or 1–2 seconds in demo mode. Apply due items on the shared tick, then publish a single aggregate update. Show the exact queue count in host controls and omit it from the projector-facing display, since per-item count changes can expose timing. Round or timestamp releases consistently without attaching student identifiers.
- Keep each unique lost session active for 90 seconds. Calculate the score as the rounded percentage of active lost sessions over connected sessions, capped at 100%. Require both a 25% score and two unique lost sessions for the alert. Use the same rule for podium alerts and document this conservative interpretation of the PRD’s threshold.
- Make **Mark Addressed** add a timestamped chart checkpoint, reset active signals and signal cooldowns, discard pre-checkpoint queued signals, and notify students. A delayed signal from before the checkpoint must never bring an addressed spike back.
- Give each 15-second pulse a server-issued identifier and deadline. Use the same two-step layout for both paths, validate status–tag pairs, and accept one vote per session per pulse. Buffer individual votes and publish the pulse ratio and diagnostic breakdown in aggregate. Handle a reconnect during an active pulse and prevent a late response from appearing in the next pulse.

## 3. Add the doubt engine and private bookmarks

- Model live doubts, bookmark doubts, and exit-ticket doubts as explicit sources. Enforce open-window checks for live doubts, the post-class deadline for delayed submissions, input length limits, and server-side cooldowns. Prompt students to write 3–5 words for live notes and accept the longer phrasing examples from the brief within the character limit.
- Build the offline classifier first. Normalize text and check for spam, positive phrases, and lingering confusion. Use the specified Jaccard cutoff and shared domain keywords. Include a pointer-alias fixture so the two example dereferencing doubts merge without a network call. Count unique contributors per card, keep valid distinct phrasings, and sort by resolution status and contributor count.
- Add Gemini as an opt-in enhancement with a runtime environment variable. Send only the text, topic, and necessary cluster metadata. Validate structured output against the category and known cluster IDs. If the request fails or exceeds three seconds, use the same deterministic local classifier. Allow the offline path to operate without external disclosure and surface recoverable service failures to the operator without logging raw student text.
- Store private bookmark timestamps and optional diagnostic tags on the student device. Save a bookmark immediately on a valid lost signal and update its tag if the student selects one. Keep the bookmark accessible after the session ends. Only the detail a student chooses to submit goes to the room.
- Render notes and titles as text. Show the same acknowledgement for accepted and filtered notes. Keep spam counts and dashboard controls in the teacher view.

## 4. Complete classroom modes and reporting

- Make the ordinary student view fit a phone viewport, with content scrolling inside the bookmark drawer when needed. Use pure black for stealth mode, large touch targets, and haptics when the device permits them. Preserve visual feedback on devices without vibration.
- Generate separate join and exit QR codes. Validate the optional public origin before using it to compose links. Provide a print layout with the exit QR and room code. Exit-only rooms support a two-tap exit response and optional doubt without exposing live lecture controls to students.
- Give the pocket dashboard the live score, connected count, top diagnostic, pulse and checkpoint controls, and an alert on the transition into spike state. Enable any chime after a teacher gesture and verify vibration on supported hardware.
- Build the post-lecture report from the same room data the host sees. Include peak percentage and timestamp, pulse and diagnostic breakdowns, the top three revision topics, prerequisite gaps, and checkpoint, resolution, confidence, and spam totals. Refresh as valid late feedback arrives. Provide a clipboard error state and selectable Markdown as a fallback.
- Route the roughly 15-second, 12-student simulation through the same validation and recording paths used by actual events. Include both pulse outcomes, overlapping doubts, clicked notes, spam, and a delayed bookmark example. Keep simulation data identifiable on the host display and prevent duplicate runs from overlapping.

## 5. Verify and package

### Automated checks

Use deterministic time and randomness for unit and Socket.IO integration tests. Implement at least 20 assertion-based cases across these areas.

| Area | Cases to assert |
| --- | --- |
| Room lifecycle and access | Code format and collision retry, invalid topic rejection, host permission enforcement, forged session rejection, reconnect and duplicate-tab counting, room expiry |
| Signals and privacy | Both jitter ranges, no effect before release, batched release, cooldown on receipt, slow and lost cooldowns, 90-second decay, score clamping, two-person alert threshold, checkpoint cancelling buffered signals |
| Pulse | Valid status–tag pairs, duplicate rejection, deadline enforcement, reconnect state, isolated results across consecutive pulses, diagnostic and ratio calculation |
| Doubts and reporting | Locked inbox, input bounds, duplicate contributor counts, pointer alias merge, clicked routing, negated positive phrasing, silent spam, optional classifier failure fallback, resolved-card ordering, bookmark and exit updates, Markdown export contents |

### Browser and device acceptance

1. Create a lecture, load the join QR, change the public URL, and preview the printable exit poster.
2. Join with two independent sessions. Start a pulse and send one lost and one following response. Verify the ratio and lost diagnostic after the queue releases.
3. Observe buffering before the chart changes, attempt a second signal during cooldown, and use **Mark Addressed** while a signal is queued.
4. Check the student layout on a narrow viewport. Toggle stealth and inspect pure black, tap size, and haptic fallback.
5. Submit both pointer doubts, the positive pointer note, and the canteen spam example. Assert one two-student topic card, a confidence increment, and one filtered note. Use distinct sessions or wait out the doubt cooldown.
6. Create a lost bookmark with **Missing basics**, end the lecture, and submit details from the same device. Confirm the prerequisite section updates and the copied report includes the gap.
7. Open the private pocket link and run a pulse. Open the public exit ticket on another device, submit two taps and a doubt, and check the summary.
8. Run the simulation in a fresh room and inspect the console, network connection, chart, diagnostics, confidence meter, and topic cards. Repeat the main flows against the production single-port build.

### Submission checks

- Run tests and the production build in GitHub Actions. Smoke-test the Docker image and verify the public landing page, direct route reloads, and secure WebSocket traffic on the demo host.
- Audit the source against all 20 rubric checks. Target about 1,000 distinct lines across at least 10 files, under 300 lines per file and under 140 characters per line. Aim for at least one explanatory comment per 10 lines, concentrated on validation, lifecycle, and timing decisions.
- Confirm the README exceeds 1,200 characters, has at least four headings and fenced setup commands, and contains the three verified external links. Confirm the LinkedIn post tags COPG Global and Zero Day Arena.
- Produce and list the contents of the ZIP. Exclude installed dependencies, virtual environments, builds, hidden secret files, and database files. Keep the first upload for the verified package and reserve the second for scoring fixes. Submit the round when uploads are finished.

## Build order for the 90-minute MVP

| Time | Finish line |
| --- | --- |
| 0–30 min | Room creation and access, teacher and student routes, signal handling, pulse, and chart |
| 30–55 min | Offline classifier, doubt board, bookmarks, checkpoints, and first automated cases |
| 55–75 min | Pocket view, QR and exit flow, live summary, and simulator |
| 75–90 min | Browser smoke test, packaging, and rubric review. If time remains, exercise the optional Gemini path. |

Record the demo and verify deployment and public links before uploading. Keep these delivery steps visible even if they extend beyond the build window.

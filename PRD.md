# Product Requirements Document (PRD): ClassPulse
**Subtitle:** Privacy-First Classroom Comprehension Radar, Symmetrical Pulse Check & Anonymous Doubt Aggregator  
**Build Target:** 90-Minute Hackathon MVP (Zero Auth, Zero Database, Single-Port Web App, Plain JavaScript)

---

## 1. Problem Statement & Core Value Proposition
In college lectures, shy students hesitate to raise their hands when they lose track of a concept or miss a prerequisite, and professors only discover these comprehension gaps during exams. Existing classroom Q&A tools fail for three real-world reasons:
1. **Noisy Chat & Trolling:** Unmoderated comment feeds distract lecturers and invite spam.
2. **Physical De-Anonymization:** Digital anonymity breaks down in a real room if only the confused student reaches for their phone, if their screen tap spikes the projector graph 0.2 seconds later (**timing leak**), or if toppers tap "Following" in 1 second while a confused student sits typing for 15 seconds (**typing-time leak**).
3. **Chalk-and-Talk Friction:** Many professors teach on blackboards without laptops and reject tools that force them to stare at dashboards or allow phones during class.

**ClassPulse** solves all three as an opt-in, mobile-first web app with zero signup:
- **Live Comprehension Radar** with a rolling-decay confusion heatmap and diagnostic root-cause breakdown.
- **Physical Anonymity Engine** combining symmetrical 2-tap Pulse Checks (crowd camouflage), randomized timing jitter + micro-batching, stealth dark-mode tapping, and symmetrical prompts.
- **Tap Now, Type Later Bookmarks** so students flag deep prerequisite gaps in 3 seconds during class and type specific details privately after class.
- **AI Doubt Clusterer & Silent Troll Filter** that merges overlapping doubts into ranked topic cards, converts "what clicked" notes into a confidence bar, and drops spam silently.
- **Zero-Screen Adoption Modes** (Pocket/Podium Vibration Mode + Printable Door QR Exit-Ticket Mode) for chalk-and-talk professors.

---

## 2. Strict Hackathon Constraints (For Agent Execution)
- **Plain JavaScript Only:** Use `.js` and `.jsx` (no TypeScript config overhead).
- **No Database & No Login:** Store all room state, timelines, clusters, and post-class bookmarks in server memory (`Map`). Do not scaffold SQL, MongoDB, Prisma, or auth flows.
- **Single-Port Deployment:** Serve both the Express + `socket.io` server and the React frontend from a single port (`3000`, with Vite proxy in dev and `client/dist` static serving in prod) so the entire app runs cleanly over one `cloudflared` or `ngrok` HTTPS tunnel.
- **Offline-Resilient Intelligence:** Use Gemini API (`gemini-2.5-flash` via `@google/genai`) when `GEMINI_API_KEY` is configured in `.env`, **AND** include a deterministic local JavaScript fallback (Jaccard keyword clustering + positive/doubt classifier + spam heuristic) so the app works 100% reliably even offline or without an API key.
- **Mobile-First & Projector-Safe:** Student screens must fit inside a single mobile viewport with zero scrolling; Teacher dashboard must use high-contrast typography readable from the back row.

---

## 3. Core Feature Pillars & Mechanics

### 3.1 Rolling-Decay Confusion Heatmap & Checkpoints
- Every active "I'm Lost" signal expires after **90 seconds** (sliding window) so the graph naturally recovers as confusion passes.
- Every **2 seconds**, the server prunes expired taps and calculates:
  `confusionScore = min(100, round((activeLostCount / max(connectedStudents, 1)) * 100))`
- **Dynamic Color Zones:**
  - **Green (`0% – 14%`):** Class is following.
  - **Amber (`15% – 24%`):** Rising friction.
  - **Red (`25%+`):** High-visibility alert banner (*"Confusion Spike: X% of the class is stuck right now"*).
- **Mark Addressed:** Professor clicks **"Mark Addressed"** after re-explaining -> drops a vertical labeled checkpoint on the timeline (`"Addressed @ 14:22"`), clears active taps, and resets student cooldowns with a toast (*"Professor addressed the spike — still stuck?"*).

### 3.2 Physical Anonymity Engine (Fixing Classroom Leaks)
1. **Symmetrical 2-Tap Pulse Check (Crowd Camouflage & Equal Screen Time):**
   - Teacher clicks **"Run 15s Pulse Check"**. Every student phone opens an identical 2-step prompt so confused students physically blend in with everyone else (everyone does *tap -> tap -> phone down* in ~4 seconds, zero typing):
     - **Path A — `I'm Lost 😕`** -> reveals 4 equal-sized diagnostic chips:
       `Current step` | `Missing basics` | `Need an example` | `Going too fast`
     - **Path B — `Following 👍`** -> reveals 4 matching confirmation chips:
       `Crystal clear` | `Ready to move on` | `Want a harder example` | `Good pace`
   - Teacher dashboard renders a live **Pulse Ratio** (e.g., `72% Following / 28% Lost`) and a **Diagnostic Breakdown Bar** (e.g., *55% Need an example, 30% Missing basics, 15% Current step*) so the professor knows *why* students are stuck without anyone typing.
2. **Timing Jitter & Micro-Batching (Anti-Timing Leak):**
   - Incoming live signals and doubts are held in a server-side **Privacy Jitter Buffer** for a randomized **5–12 seconds** before updating the teacher's graph or doubt board, breaking any visual link between a student tapping their phone and a spike on the projector.
   - **k-Anonymity Spike Threshold:** Red alert banners only trigger once at least **2 unique students** (or `>= 25%` when class size is `>= 4`) are active in the window.
   - **Demo Speed Switch:** Include a clean toggle in the Host Header (`Privacy Jitter: 5–12s Live` vs `1–2s Demo Fast`) plus a subtle badge showing `"Privacy Queue: N buffered"` so presenters can prove jitter works without stalling a 2-minute judge demo.
3. **Stealth Tap Dark Mode (Eyes-Up Mid-Lecture Tapping):**
   - Toggleable pitch-black (`#000000`) student interface with minimal dim gray text and a huge bottom-half **"I'm Lost"** tap zone + subtle haptic confirmation (`navigator.vibrate(40)`). Students can leave phones flat face-up on desks and tap once without unlocking or creating screen glare.

### 3.3 Tap Now, Type Later (Post-Class Private Bookmarks)
- Whenever a student taps `I'm Lost` (especially `Missing basics` or `Current step`), the student app silently saves a **timestamped private bookmark** in `localStorage` (e.g., `{ id, time: "10:24 AM", tag: "Missing basics", topic }`).
- Zero typing happens during class. After class—in the corridor, canteen, or bus—the student opens the **"My Bookmarks (N)"** drawer on the same page and types the specific gap anonymously (e.g., *"I'm weak at trigonometry identities used at 10:24"*).
- The room stays open for **2 hours after "End Lecture"** to accept post-class bookmark doubts, automatically clustering them into the teacher's **Post-Lecture Summary**.

### 3.4 Symmetrical Mid-Class Doubt Prompt, AI Clustering & Silent Troll Filter
- If a teacher chooses to unlock the **Doubt Box** mid-class during a 30-second pause, the prompt stays symmetrical so every thumb moves at once:
  > *"In 3–5 words: type one thing that clicked OR one thing that's fuzzy."*
- Every submission passes through the **Doubt Engine**:
  1. **Silent Spam/Troll Drop:** Jokes, greetings, profanity, gibberish, or off-topic remarks (*"sir cancel class"*, *"canteen chalo"*) are silently dropped. Student still sees neutral *"Sent anonymously"*; host footer quietly increments `Filtered spam: N`.
  2. **Positive / Clicked Routing:** Notes like *"chain rule makes sense"* are routed into a **Class Confidence Counter** (`"14 students confirmed a concept clicked"`) instead of cluttering the doubt list.
  3. **Semantic Clustering:** Real doubts asking about the same concept (e.g., *"what is *p?"*, *"pointer dereferencing confusion"*) merge into **one ranked Topic Card** sorted by student count, with expandable raw phrasings and a **"Resolve ✓"** button.

### 3.5 Chalk-and-Talk / Low-Tech Teacher Modes
1. **Pocket / Podium Mode (`/pocket/:code`):**
   - Dedicated distraction-free mobile view for teachers who don't use a laptop or projector.
   - Big black screen showing only: Room Code, Connected Count, Live Confusion %, and a **"Run Pulse Check"** button.
   - Triggers a quiet haptic alert (`navigator.vibrate([200, 100, 200])`) and optional subtle chime whenever confusion crosses `25%`, acting like a silent tap on the shoulder while the phone sits face-down on the desk.
2. **Exit-Ticket Mode (`/exit/:code` + Printable Door QR):**
   - On `/host`, a **"Printable Exit-Ticket QR"** button opens a clean, print-ready card with a static QR code meant to be taped near the classroom door.
   - Phones stay completely away during blackboard lectures. As students walk out in the last 60 seconds, they scan once, do the 2-tap Pulse Check + optional specific doubt, and feed directly into the professor's Post-Lecture Summary.

---

## 4. Detailed View Specifications

### View A: Teacher Desktop Dashboard (`/` and `/host/:code`)
- **Start Screen (`/`):** Topic Name input (e.g., *"Pointers & Memory Allocation"*), Mode selector (`Live Radar` or `Exit-Ticket Only`), and primary CTA **"Start Live Lecture"**.
- **Top Control Bar:**
  - Large 4-digit Room Code + **"Show QR / Door Poster"** modal (supports **Public URL Override** input so the presenter can paste their `cloudflared`/`ngrok` HTTPS URL and regenerate scannable QR codes live).
  - Live **Connected Students** count + **Confidence Meter** pill.
  - **"Run 15s Pulse Check"** primary action button (with countdown bar while active).
  - Toggle: **Symmetrical Doubt Box (Open / Locked)**.
  - Toggle: **Privacy Jitter (`5–12s Live` / `1–2s Demo`)** + subtle buffer indicator.
  - Button: **"Pocket Mode Link"** (shows QR/link to open `/pocket/:code` on teacher's phone).
  - Button: **"Simulate Class"** (scripted 15-second demo wave: connects 12 virtual students, fires a mixed Pulse Check with diagnostic tags, submits 5 overlapping doubts + 2 positive "clicked" notes + 1 troll message `"bro let's go to canteen"`, and adds 1 post-class bookmark doubt).
  - Button: **"End Lecture & Summary"**.
- **Main Grid:**
  - **Left Column (60%):**
    - **Live Confusion Heatmap** (rolling 3-minute area chart via `Chart.js` with green/amber/red fill and checkpoint markers + **"Mark Addressed"** button + active **"Slow Down"** pill).
    - **Diagnostic Root-Cause Bar** (horizontal stacked breakdown of `Current step`, `Missing basics`, `Need an example`, `Going too fast` + Pulse Check ratio).
  - **Right Column (40%):**
    - **Smart Aggregated Doubt Board** (ranked topic cards sorted by `resolved ASC, count DESC`, showing topic title, student count badge, source badge `[Live]` or `[Post-Class Bookmark]`, expandable raw phrasings, and **"Resolve ✓"** button).
    - Footer showing discrete counter: `Filtered spam/off-topic: N`.

### View B: Student Mobile View (`/join/:code`)
- Zero signup; auto-generates persistent anonymous `sessionId` (`crypto.randomUUID()`) in `localStorage`.
- Header: Lecture Topic, connection badge (`Anonymous`), **Stealth Dark Mode** toggle, and **"Bookmarks (N)"** button.
- **Active Pulse Check Overlay (when triggered by teacher):** Full-screen 15-second countdown with symmetrical 2-tap buttons (`Following 👍` vs `I'm Lost 😕`) -> immediate 4-chip follow-up -> auto-dismisses with `"Response buffered privately"`.
- **Standard Mid-Lecture Controls:**
  - Massive tactile red **"I'm Lost"** button (triggers quick 4-chip optional tagger, auto-saves a private timestamped bookmark, enforces 60s per-device cooldown).
  - Amber **"Slow Down"** button (60s cooldown).
  - **Symmetrical Doubt Input** (visible when teacher unlocks Doubt Box, or anytime inside the **Bookmarks Drawer**): prompt reads *"In 3–5 words: one thing that clicked OR one thing that's fuzzy"* (`maxLength: 140`, 30s cooldown).
- **Bookmarks Drawer ("Tap Now, Type Later"):** Lists saved timestamps from the lecture with an inline anonymous text field for each bookmark (e.g., *"Add specific details about 10:24 AM — Missing basics"*) that remains submittable even after the lecture ends.

### View C: Teacher Pocket Mode (`/pocket/:code`) & Exit-Ticket View (`/exit/:code`)
- `/pocket/:code`: High-contrast mobile control pad for teachers with no laptop. Displays live confusion %, diagnostic top cause, **"Run 15s Pulse Check"**, **"Mark Addressed"**, and enables vibration alerts on `>= 25%` spikes.
- `/exit/:code`: Single-screen 30-second feedback card for students exiting a blackboard class: 2-tap Pulse Check + optional specific doubt box -> submits directly into the session's Post-Lecture Summary.

### View D: Post-Lecture Summary Modal (Triggered on "End Lecture")
- **Peak Confusion Score & Exact Timestamp**
- **Pulse Check & Diagnostic Breakdown** (e.g., *"Top blocker: Missing basics (42%)"*)
- **Top 3 Concepts to Revise Next Class** (highest-count live + post-class bookmark clusters)
- **Prerequisite Gaps Flagged After Class** (dedicated section for post-class bookmarks & `Missing basics` tags)
- **Metrics:** Total Checkpoints Addressed, Total Doubts Resolved, Positive "Clicked" Confirmations, Spam Messages Blocked.
- **Live Post-Class Refresh:** Updates live if students submit delayed bookmark doubts after the bell rings.
- **"Copy Markdown Report"** button.

---

## 5. Core Algorithms & AI Classifier Specification

### 5.1 Privacy Jitter Queue
- On receiving `student:signal` or `student:doubt`:
  - Enforce per-`sessionId` cooldown immediately (`60s` for signals, `30s` for doubts) and return immediate Ack to the student so their UI feels snappy.
  - Calculate `delayMs`:
    - If `room.jitterMode === "live"`: random integer between `5000` and `12000` ms.
    - If `room.jitterMode === "fast"`: random integer between `1000` and `2000` ms.
  - Increment `room.bufferedCount`, schedule ingestion via `setTimeout`, and decrement `room.bufferedCount` once applied.

### 5.2 Symmetrical Doubt Classifier, Clusterer & Local Fallback (`server/doubtEngine.js`)
- **Primary (if `process.env.GEMINI_API_KEY` exists):** Call `gemini-2.5-flash` with strict JSON schema output:
  - Input: `{ text: string, existingClusters: Array<{ id: string, title: string }>, topic: string }`
  - Output JSON:
    ```json
    {
      "category": "doubt" | "clicked" | "spam",
      "matchedClusterId": "string or null",
      "clusterTitle": "concise 4-8 word academic summary (if category === 'doubt')"
    }
    ```
  - Rules:
    - `spam`: jokes, greetings, profanity, gibberish, or off-topic remarks (`canteen`, `cancel class`, `bored`).
    - `clicked`: positive confirmations that a concept made sense (`makes sense`, `got it`, `clear now`, `chain rule clicked`).
    - `doubt`: genuine academic confusion or prerequisite gap. Match `matchedClusterId` if semantically overlapping with an existing cluster; otherwise generate a crisp `clusterTitle`.
- **Fallback (if API fails, times out > 3s, or no key is set):**
  - **Spam check:** Length `< 4`, repeated single chars (`/(.)\1{3,}/`), or blocklist match (`canteen`, `cancel class`, `bored`, `sleep`, `hi`, `hello`, `test spam`, profanity).
  - **Clicked check:** Matches positive phrases (`makes sense`, `got it`, `crystal clear`, `understood`, `clicked`, `easy`, `clear`).
  - **Doubt clustering:** Strip stop words (`what`, `is`, `the`, `how`, `explain`, `sir`, `maam`, `again`, `please`, `doubt`, `understand`, `weak`, `about`, `with`) and merge with an existing cluster if Jaccard similarity `>= 0.28` or if any domain keyword (`length >= 5`) overlaps directly.

---

## 6. Technical Architecture & File Structure

### Stack
- **Backend:** Node.js (v18+) + Express + `socket.io` + optional `@google/genai`
- **Frontend:** React + Vite + Tailwind CSS + `lucide-react` + `chart.js` + `react-chartjs-2` + `qrcode.react`

```text
classpulse/
├── package.json              # Root scripts: "dev", "build", "start"
├── .env.example              # PORT=3000, GEMINI_API_KEY=optional
├── server/
│   ├── index.js              # Express + Socket.io, serves client/dist on port 3000
│   ├── roomStore.js          # In-memory rooms, rolling decay, jitter buffer, bookmarks
│   ├── doubtEngine.js        # Gemini Flash JSON classifier + deterministic local fallback
│   └── simulator.js          # "Simulate Class" demo wave generator
└── client/
    ├── index.html
    ├── vite.config.js        # Proxies /socket.io and /api to localhost:3000
    └── src/
        ├── App.jsx           # Routes: /, /host/:code, /join/:code, /pocket/:code, /exit/:code
        ├── socket.js
        ├── pages/
        │   ├── HostDashboard.jsx
        │   ├── StudentView.jsx
        │   ├── PocketHostView.jsx
        │   └── ExitTicketView.jsx
        └── components/
            ├── ConfusionChart.jsx
            ├── DiagnosticBar.jsx
            ├── DoubtBoard.jsx
            ├── PulseCheckOverlay.jsx
            ├── BookmarkDrawer.jsx
            ├── QrPosterModal.jsx
            └── SummaryModal.jsx

```

---

## 7. Socket.io Event Contract

| Event | Direction | Payload / Behavior |
| --- | --- | --- |
| `host:create_room` | Client -> Server | `{ topic, mode: "live" | "exit_only" }` -> Ack `{ roomCode, roomState }` |
| `host:join_pocket` | Client -> Server | `{ roomCode }` -> Ack `{ ok, roomState }` |
| `host:start_pulse` | Client -> Server | `{ roomCode, durationSec: 15 }` (broadcasts `student:pulse_start`) |
| `host:mark_addressed` | Client -> Server | `{ roomCode }` (resets active taps, drops chart marker, broadcasts `student:addressed`) |
| `host:toggle_doubts` | Client -> Server | `{ roomCode, enabled: boolean }` |
| `host:toggle_jitter` | Client -> Server | `{ roomCode, jitterMode: "live" | "fast" }` |
| `host:resolve_doubt` | Client -> Server | `{ roomCode, clusterId }` |
| `host:simulate_class` | Client -> Server | `{ roomCode }` |
| `host:end_lecture` | Client -> Server | `{ roomCode }` -> Ack `{ summary }` (keeps room open 2h for bookmarks/exit tickets) |
| `student:join` | Client -> Server | `{ roomCode, sessionId }` -> Ack `{ ok, topic, doubtsEnabled, ended }` |
| `student:signal` | Client -> Server | `{ roomCode, sessionId, type: "lost" | "slow", tag?: string }` -> Ack `{ ok, cooldownRemaining? }` |
| `student:pulse_vote` | Client -> Server | `{ roomCode, sessionId, status: "following" | "lost", tag: string }` -> Ack `{ ok }` |
| `student:doubt` | Client -> Server | `{ roomCode, sessionId, text, source: "live" | "bookmark" | "exit", timestampRef?: string }` -> Ack `{ ok, cooldownRemaining? }` |
| `room:tick` | Server -> Host/Pocket | `{ tick, connectedCount, confusionScore, activeSlowCount, isSpike, bufferedCount, diagnostics, pulseStats }` |
| `room:state` | Server -> Host/Pocket | `{ clusters, spamBlockedCount, clickedCount, doubtsEnabled, jitterMode, connectedCount, summary? }` |
| `student:pulse_start` | Server -> Students | `{ durationSec: 15 }` |
| `student:addressed` | Server -> Students | `{ message: string }` |

---

## 8. Visual Design System

* **Projector Host Theme:** High-contrast dark slate (`#0B1120` background, `#1E293B` cards, `#F8FAFC` text) with Emerald (`#10B981`), Amber (`#F59E0B`), and Rose (`#F43F5E`) status zones.
* **Stealth Student Mode:** Pure OLED black (`#000000`) with muted `#334155` outlines and oversized full-width tap zones (`min-height: 80px`) to prevent bright phone glare on desks.

---

## 9. Verification & Acceptance Criteria (For Antigravity Browser Testing)

Start the server and verify all 8 end-to-end flows before finishing:

1. **Room & QR Creation:** Creating a lecture on `/` generates a 4-digit room code, QR modal with Public URL override, and Printable Exit-Ticket QR view.
2. **Symmetrical 2-Tap Pulse Check:** Triggering "Run 15s Pulse Check" displays the identical 2-step overlay on `/join/:code`. Submitting `I'm Lost` -> `Missing basics` and `Following` -> `Crystal clear` from two student tabs updates both the Pulse Ratio and Diagnostic Breakdown Bar on `/host`.
3. **Privacy Jitter Verification:** With jitter active, submitting a signal shows `Privacy Queue` buffering briefly before updating the heatmap, and enforces the 60s per-device cooldown cleanly.
4. **Stealth Dark Mode:** Toggling Stealth Mode on `/join/:code` switches to pure black `#000000` with huge tactile tap targets.
5. **Symmetrical Doubt Classifier & Spam Drop:** Submitting `"What does *p mean in pointers?"` and `"Confused about pointer dereferencing"` merges into 1 card (`count: 2`). Submitting `"pointer syntax makes sense now"` increments the Confidence Meter without creating a doubt card. Submitting `"bro let's go to canteen"` is silently dropped and increments `Filtered spam: 1`.
6. **Tap Now, Type Later Bookmark:** Tapping `I'm Lost` -> `Missing basics` saves a timestamped bookmark on the student tab; submitting a specific explanation from the Bookmarks Drawer after clicking "End Lecture" appends it to the Post-Lecture Summary under Prerequisite Gaps.
7. **Pocket & Exit-Ticket Modes:** Opening `/pocket/:code` displays live confusion and controls on a mobile viewport; submitting on `/exit/:code` updates the session summary.
8. **Simulation & Zero Console Errors:** Clicking "Simulate Class" populates the heatmap, diagnostics, confidence bar, and clustered doubts smoothly with zero runtime or WebSocket errors.

## Appendix A. Submission and scoring rubric

1. Open Innovation Project (strict, 2 uploads)
Project · 100 marks

Build anything you like: your own idea that solves a real problem.

Upload your code as one zip file (up to 10 MB). Leave out node_modules, virtual environments, and build folders.

Your team can upload twice. Each upload is tested right away and your team sees its score; the better score counts. Press Submit round only when you have finished uploading.

Marking is strict: 20 checks, 5 marks each. Marks come off for every problem found. A project with fewer than 120 different lines of code gets 0, and full marks need about 1,000 lines in 10 files.

Security
1. No passwords, keys, or login strings anywhere
2. No secret or database files (such as .env, .pem, .db)
3. No eval, exec, or shell commands
4. No SQL built by joining strings
5. No raw HTML output (such as innerHTML)
6. No weak hashing (MD5, SHA-1) or random() tokens
7. No debug mode or wide-open settings (such as open CORS)
8. Input is validated throughout
9. Exact dependency versions, or a lockfile

Code quality
10. A substantial amount of code
11. 20 real tests that assert something
12. Errors handled across the code, none swallowed
13. Files under 300 lines, lines under 140 characters
14. No TODOs, console.log, or commented-out code
15. No copied blocks
16. Commented code (at least 1 comment for every 10 lines)

Delivery
17. README.md of 1,200+ characters, 4+ headings, and setup commands in a code block
18. README.md links: demo video (2 marks), live project (2), LinkedIn post tagging COPG Global and Zero Day Arena (1)
19. Code in 3+ folders, a .gitignore, no build output
20. Deployment file such as a Dockerfile or vercel.json (3 marks) and a GitHub Actions workflow (2)

## Appendix B. Presentation summary

**ClassPulse** is a zero-login, mobile-first web app that turns any classroom into a real-time comprehension radar built specifically for how real lectures work. Students scan a projector QR code to join anonymously and never expose themselves physically: during a teacher-triggered **15-second Symmetrical Pulse Check**, *every* student in the room does an identical two-tap interaction—tapping either **"Following"** or **"I'm Lost"** followed by a quick diagnostic chip like *"Need an example"* or *"Missing basics"*—so shy students blend seamlessly into the crowd while the professor sees both a live **rolling-decay confusion heatmap** (shifting green, amber, and red as taps naturally expire after 90 seconds) and a **root-cause diagnostic bar** showing *why* the class is stuck. To eliminate timing leaks and screen glare during live teaching, the backend buffers taps through a **randomized 5–12 second privacy jitter queue** with per-device anti-spam cooldowns, while students can keep phones flat on desks in pitch-black **Stealth Tap Mode** with haptic feedback. For deep, specific gaps like missing prerequisites that take a sentence to explain, tapping "I'm Lost" silently saves a **timestamped private bookmark** on the student's phone (*"Tap Now, Type Later"*) so they can type their exact doubt privately after class; and if a teacher does unlock mid-class typing, a **symmetrical prompt** (*"type one thing that clicked OR one thing that's fuzzy"*) keeps everyone typing together while an **AI Doubt Engine** (with an offline local fallback) clusters duplicate doubts into ranked topic cards, routes positive notes into a **Class Confidence Meter**, and silently drops troll or spam messages before they ever reach the projector. Finally, ClassPulse never forces chalk-and-talk professors to use laptops: it includes a face-down **Pocket Mode** that quietly vibrates if confusion spikes, a **Printable Door QR Exit-Ticket Mode** for completely phone-free blackboard lectures, **"Mark Addressed"** timeline checkpoints, and an exportable **Post-Lecture Summary** highlighting peak confusion moments, top concepts to revise, and prerequisite gaps for the next class.


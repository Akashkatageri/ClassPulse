# ClassPulse

ClassPulse is an anonymous classroom comprehension radar. Teachers get a live picture of confusion without interrupting the lecture or asking students to identify themselves. Students can flag a missed step in seconds, save a private bookmark, or answer the same two-tap pulse as the rest of the class.

## Run locally

Use Node.js 22.12 or later. Production serves the interface and real-time connection on the same port.

~~~sh
npm ci
npm test
npm run build
npm start
~~~

Open [ClassPulse on port 3000](http://localhost:3000). For frontend development, use `npm run dev` and open the Vite URL shown in the terminal. Vite proxies API and Socket.IO traffic to the local backend.

## Try it

1. Create a **Live Radar** lecture and open **Show QR / Door Poster**. Use separate devices or separate browser profiles to represent two students. Ordinary tabs share one anonymous device ID.
2. Enable **1–2s Demo Fast** under Privacy Jitter. Start a 15-second pulse and send **Following → Crystal clear** and **I’m Lost → Missing basics**. The ratio and diagnostics update after buffering.
3. Open the Doubt Box and try two related pointer questions, a note like “Pointer syntax makes sense now,” and “bro let’s go to canteen.” Use separate student sessions or allow the 30-second cooldown between notes from one device.
4. Send a live lost signal, then mark it addressed. End the lecture and submit a private bookmark detail from the student’s phone. The teacher’s open summary updates, and **Copy Markdown Report** exports the result.
5. Try **Pocket Mode Link** on the teacher’s phone or print the public exit QR for the classroom door. **Simulate Class** seeds a fresh live room with 12 virtual students and example feedback.

## Privacy and data

Room codes are public. A random room-scoped capability grants teacher controls, and the teacher’s pocket link should be shared privately. Student identifiers are generated on their devices. A randomized delay and scheduled publishing reduce timing cues. A red spike banner requires at least two lost devices and a score of at least 25%. Use **Projector view** to hide queue counts and raw note phrasings. On most mobile browsers, haptics require a supported device and an active browser page.

Bookmarks stay on the student device until the student chooses to send a detail. Room state stays in server memory. After the teacher ends a lecture, bookmark and exit-ticket feedback is accepted for two hours. Restarting the server clears all rooms. The local doubt classifier is enabled by default. Setting the optional Gemini API environment variable enables remote classification of note text and relevant topic names. Omit it to keep classification on the server.

## Deploy

Deploy the Dockerfile to a Node-compatible host with HTTPS and WebSocket forwarding. Use one running instance because rooms live in memory. The service listens on port 3000 by default and accepts a runtime `PORT` setting. Set `PUBLIC_ORIGIN` to the HTTPS origin if your reverse proxy rewrites the incoming host header. In the QR dialog, use **Public URL override** to generate QR codes for your HTTPS tunnel during a local demo.

~~~sh
docker build -t classpulse .
docker run --rm -p 3000:3000 classpulse
~~~

## Submission links

- Demo video — [ClassPulse teacher walkthrough (5:13)](https://github.com/Akashkatageri/ClassPulse/blob/main/demo/ClassPulse-Detailed-Walkthrough.mp4)
- Live project — add the HTTPS deployment URL after publication.
- LinkedIn post — add the post URL after publishing and tagging COPG Global and Zero Day Arena.

[Download the strict submission ZIP](https://raw.githubusercontent.com/Akashkatageri/ClassPulse/main/submission/ClassPulse-Strict-Submission.zip)

The ZIP uses exact dependency versions and includes the tests, Dockerfile, and GitHub Actions workflow. All text files are under 300 lines and all lines are under 140 characters.

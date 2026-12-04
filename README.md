# Learning Studio

A dashboard for the 12-week **Vibe Coding & AI Development Mastery** programme, used by the learner (Mohammad) and the tutor (Fariha). It runs online at **https://learningstudiomohammadandfariha.vercel.app/** (with a login), and on the learner's PC. It tracks what was taught, what was practised, what is still missing, and which competencies have been **verified as mastered** through practical tests. The curriculum has 6 domains, 24 competencies, 96 exercises and 24 lessons of 60 minutes each.

- **Frontend:** React (JavaScript) + Vite, in `client/`
- **Backend:** Node.js + Express, in `server/`
- **Database:** online, **Neon Postgres** (connected through Vercel). On the PC, a SQLite file using Node's built-in `node:sqlite` (no native build tools needed), with FTS5 full-text search over transcripts. The same code runs on both (see section 10).
- **AI (optional):** Claude via the Anthropic SDK, called **only from the server**. Everything else works without it. Without API credit, `/process-lesson` in Claude Code does the same work (see section 3).
- **Hosting:** Vercel serves the site and the API. Online, everyone must log in (see section 10).
- **Student and Tutor views:** a switch at the top of the menu. Fariha starts in Tutor view, Mohammad in Student view, and either can switch (see section 5).

> **Claude Code vs this app:** Claude Code is the assistant you use in VS Code to *build and change* this project. The running dashboard does **not** use Claude Code. Its optional AI features call the Claude API directly from `server/`, using your own `ANTHROPIC_API_KEY`. The one exception is `/process-lesson`, which you run in Claude Code and which hands its answers to the app.

---

## 1. Setup (Windows PowerShell, in the VS Code integrated terminal)

You need **Node.js 22.13 or newer** (24 or 26 recommended) and Git.

```powershell
node -v                       # must be v22.13+ (node:sqlite)
cd "$HOME\OneDrive\Desktop\Learning-Tool"
npm run setup                 # installs root, server and client dependencies
Copy-Item server\.env.example server\.env   # optional: only needed for AI, calendar or custom ports
npm run validate:curriculum   # checks 6/24/96/12/24, 2 lessons/week, 60 min, no bad ids
```

## 2. Start the app

**Development** (auto-reload; two processes):

```powershell
npm run dev
```

Open **http://127.0.0.1:5173**. The API runs on http://127.0.0.1:4000, and Vite forwards `/api` requests to it.

**Single-process production mode:**

```powershell
npm start        # builds the client, then serves UI + API together
```

Open **http://127.0.0.1:4000**.

`npm start` runs two steps: `npm run build` (packages the front end into `client/dist/`), and then, only if that worked (`&&`), `npm start --prefix server`.

Stop either mode with `Ctrl+C`. Both servers listen on `127.0.0.1` only, so private transcripts are not reachable from your network. Your data is in `data/db/learning.sqlite` and survives restarts and browser closes.

The database is seeded automatically on start. You can also run `npm run seed`. **Seeding is idempotent:** it refreshes the canonical curriculum from `data/vibe_coding_curriculum.json` but never resets your progress, transcripts, edits or assessments.

## 3. Claude: API credit and `/process-lesson`

The server can use Claude to translate lessons, analyse them and write the Tutor Intelligence results. That uses the **Claude API**, which is prepaid and billed separately from a Claude Pro plan.

1. Get an API key from https://console.anthropic.com/, buy some credit, and put the key in `server/.env`:
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   ```
2. Restart the app.
3. Go to **Settings & Data → AI**, tick **Enable Claude**, and save. The sidebar indicator changes to **AI on**.

**Defaults:** analysis and reviews use `claude-opus-5-5` (effort `medium`); translation uses `claude-sonnet-5-5`. Both can be changed in Settings.

**Key handling:** the key is only read on the server. It is never sent to the browser, logged or stored in the database, and `server/.env` is git-ignored.

**Cost:** a lesson usually costs about 10–30 US cents in total (translation, analysis, objective scoring, Review lesson and Possible format). Prices are $4 / $20 per million input / output tokens on Opus 5.5 and $2 / $10 on Sonnet 5.5. The app shows an estimate before translation or analysis, and **Settings → Automation** has an automatic spend limit per step.

**Credit tracking:** the API can't report your balance, so the app records the cost of every call and subtracts it from the credit you tell it you bought.
- In **Settings → Automation**, enter **Claude API credit bought in total** (add each top-up to it) and a warning level.
- The Overview and Settings show the estimated credit left. It's close to, but not exactly, Anthropic's figure; the exact balance is at console.anthropic.com → Settings → Billing.
- You get a Windows notification once when the estimate drops below the warning level, and again if Anthropic refuses a call because the credit has run out.

**When the credit runs out: `/process-lesson`.** In Claude Code, in this project, type `/process-lesson` after a lesson. It translates the newest transcript and analyses it itself (covered by your Claude Pro plan), then hands the answers to the app, which saves them through the normal pipeline: the same checks, the same auto-fill and the same Undo. It is defined in `.claude/skills/process-lesson/SKILL.md` and uses `server/src/cli/process-lesson.js`. It never calls the Claude API and uses no credit.

**Refusal fallback:** requests are sent with the server-side refusal fallback (`fallbacks: "default"`). If Claude declines a request, it is re-run on a fallback model.

**Without a key or credit:** transcript import, the rule-based matcher, manual mapping, assessments, briefings and the search-based Q&A keep working.

## 4. Automate after-lesson updates (Hearsay + Google Calendar)

Once this is set up, the app does the following around each lesson:

1. **Before the lesson.** It reads your Google Calendar and fills in lesson dates and times. Ten minutes before a lesson, you get a Windows notification to start recording in Hearsay.
2. **During the lesson.** It reads Hearsay's log. If Hearsay isn't recording after the start, or reports no audio for a long stretch, you get a notification.
3. **After the lesson.** Press **Stop** in Hearsay and wait for it to finish saving (it can take a while on a slow PC). The app never imports a file while Hearsay is still recording. When Hearsay saves `transcript_YYYYMMDD_HHMMSS.md`, the app:
   - imports it into the lesson whose calendar slot the recording started in;
   - translates Urdu to English;
   - runs the matcher and a Claude analysis;
   - **fills in the dashboard** (see below).
4. **Anything Claude is unsure about** waits under **Needs your check** in Tutor Intelligence. Verified mastery is never touched: it stays a live practical test.

**What gets filled in automatically** (when **Fill in the dashboard automatically** is on in Settings):
- the lesson is marked **Held**, with its date;
- each of the lesson's objectives is scored from the transcript, generously (see section 5);
- exercise status (discussed / demonstrated / done independently);
- the tutor's feedback: positives, concerns, questions she asked, and an interpretation of what she's thinking;
- homework agreed in the lesson, and homework the tutor approved out loud.

Every lesson's fill-in can be **undone in one click** on the Overview.

**Hearsay can't be started automatically.** It has no command-line or hotkey trigger, so you still press Record yourself. The reminders cover that step.

> **Don't change a lesson's status or Held date by hand around a lesson.** The recording sets it automatically. A lesson already marked Held makes the calendar give its slot to the next lesson.

### Setup

1. **Calendar:**
   - Open Google Calendar → ⚙ Settings → your calendar → **Integrate calendar**.
   - Copy the **Secret address in iCal format**.
   - In `server/.env`, set `CALENDAR_ICS_URL=<that address>`, then restart the app.
   - Treat the address like a password. It stays on the server and is never shown, logged or exported.
2. **Lesson events:**
   - Make sure your lesson events have a recognisable word in the title. The default keyword is **Vibe Coding**, and you can change it in Settings → Automation. Only events whose title contains the keyword are read.
   - To pin an event to a specific lesson, include "Lesson 7" (or "L07") in its title. Otherwise, upcoming events are matched in order to lessons not yet held.
   - Dates you type in yourself are never overwritten.
3. **Hearsay folder:**
   - Go to **Settings → Automation**.
   - Set the folder (Hearsay's default is `C:\Users\<you>\Documents\Hearsay`) and tick **Watch this folder**.
   - Files already in the folder at that moment are left alone.
   - A new recording that didn't start during a calendar lesson waits on the Overview, where you **Import** it (choosing the lesson) or **Ignore** it.
4. **Names:** set your name and the tutor's in Settings. Hearsay's `Local` (microphone) and `Remote` (call) speakers are shown under those names, and every Claude prompt uses them.
5. **Translation (Claude):** tick **Translate Urdu transcripts automatically** and set a spend limit per step.
   - The original file is stored unchanged. Each line keeps its Urdu text next to the English, and you can see both in Session History.
   - If AI is off, transcripts are still imported, and Session History shows a **Translate to English** button with a cost estimate.
6. **Hearsay settings:**
   - Set **Audio source: both** (microphone + system audio), so the tutor's voice is captured.
   - Keep **Language: Urdu**.
   - Hearsay's `small` model often mis-hears technical words, and a slow PC can't transcribe Urdu as fast as it is spoken. The translation step corrects common phonetic spellings, for example "گیٹ ہب" becomes GitHub.

Automation pauses while you're in demo mode.

## 5. Daily workflow

### Student and Tutor views

The switch at the top of the menu (on a phone, above the page list) changes which pages and buttons are shown. The data is the same in both. Each person starts in their own view (Settings → tutor name decides who that is), and the browser remembers the last choice.

| Student view | Tutor view |
|---|---|
| Overview, Curriculum Explorer, Weekly Schedule, Session History, Gaps & Briefing, Settings | Overview, Weekly Schedule, Tutor Intelligence, Session History, Practical Assessments, Tutor Feedback, Gaps & Briefing, Settings |
| Homework: **Submit Loom video** | Homework: **Fariha's decision** (approve, or ask for more work) |

On the PC there is no login, so the view starts as Student.

### The lesson page (Weekly Schedule → a lesson)

- **Objectives:** one section. The lesson's objectives are its curriculum exercises. Once the lesson is held, each is scored from the transcript, generously: partial coverage still earns credit, and a clear demonstration scores 70–90.
- **Homework:** a task counts as complete only when the **tutor approves** it, either after watching a **Loom video** you submit, by seeing it done **live**, or by approving it out loud in a recorded lesson (picked up from the transcript).
- **Loom videos:** when you **Submit Loom video**, you tick which objectives the video shows. Those become **Demonstrated** and **100%** done straight away, whatever the transcript showed. The tutor's approval is still what completes the homework itself.
- **Practical assessment:** unlocks only after all of the lesson's homework is approved.

Lessons don't always follow the curriculum. Homework can be added or edited on any lesson at any time, and you can tick any objectives when you upload, so work can be recorded afterwards.

### Tutor Intelligence

No tabs. Pick a recorded lesson, then:

- **Review lesson:** a short summary of what was covered against the objectives, what was missed, and next steps, plus how the tutor could run the lesson, what you should do during it, and how to stay organised.
- **Possible format:** a suggested plan for the next lesson (agenda with timings, what each person does, explanations, exercises, and what to prepare), built from what happened so far.
- **Needs your check:** only appears when Claude was unsure about something. Each proposal shows **suggestion → curriculum exercise → cited transcript line**. Choose **Approve**, **Adjust** or **Reject**.

Each button press costs about 5 US cents, and the last result is saved.

Transcripts normally arrive from Hearsay. There is no "add transcript" form in the interface; a file that didn't match a calendar slot is imported from the Overview, and the API (`POST /api/transcripts`) still accepts pasted text.

### Tutor feedback

The tutor's feedback comes from the transcript: her positives, concerns and the questions she asked, plus an interpretation of her thinking. You can also add your own entries in **Tutor Feedback**. Next priorities, weaknesses and open homework flow into **Gaps & Briefing**, which builds a 60-minute plan for the next lesson with citations.

### Assess a competency (mastery)

1. Open **Practical Assessments** and choose a competency. Its rubric has one mandatory criterion for each of its four exercises. Criteria can be edited or added without touching the curriculum file.
2. Open **Record a practical attempt**. For each criterion, set:
   - pass / fail / not observed
   - independent / assisted
   - evidence type and the evidence itself (what was observed, or a URL / commit / PR)
3. An attempt **fails** if any mandatory criterion is not passed *independently* with recorded evidence. "Transcript only" evidence never counts.
4. When an attempt passes, **Verify Pass** appears. Enter the verifier name, role and an evidence summary. Only then does the competency show **✓ Mastered (verified)**, i.e. 100%.
5. **Request reassessment** keeps the old verification as history. Retakes keep all earlier attempts.
6. Domain assessments are scheduled after lessons 4, 8, 12, 16, 20 and 24 (weeks 2, 4, …, 12). They are tracked separately from competency mastery.

### Five separate concepts

These are never mixed:

| Concept | Where it is set |
|---|---|
| Lesson held / missed | Weekly Schedule (set automatically from the recording) |
| Homework completed | Approved by the tutor (Loom, live, or in a lesson) |
| Transcript analysed → **coverage** (x/96); a Loom for an objective also counts as Demonstrated | Filled in automatically; unsure findings wait in Tutor Intelligence |
| Domain assessment result | Practical Assessments |
| Competency mastered → **verified mastery** (x/24) | Practical Assessments → Verify Pass |

## 6. Back up your data

Go to **Settings & Data → Backup, export & import**:

- **Download export (.json)** downloads every user-owned record: progress, transcripts, analyses, approvals, assessments, feedback, homework, chat, API usage and the audit log.
- **Write backup file** saves a snapshot to `data/backups/`.
- **Import / Restore** replaces all current records with a backup file.

> ⚠ Backups and the database contain **private tutoring conversations**. Keep backups out of Git (`data/backups/` is git-ignored) and out of shared folders.

You can also copy the database while the app is stopped:

```powershell
Copy-Item data\db\learning.sqlite "data\backups\learning-$(Get-Date -Format yyyyMMdd).sqlite"
```

Note: the project lives in a OneDrive folder. Avoid OneDrive syncing the live database while the app is running. To move it outside OneDrive, set `DB_PATH` in `server/.env`, for example `DB_PATH=C:\VibeData\learning.sqlite`.

**Privacy controls** (in Settings):

- Transcript retention in days. It is applied at server start and with **Apply now**.
- Deleting individual transcripts or sessions.
- **Delete all transcripts**, which requires typing a confirmation phrase.

**Demo mode** switches to a separate `demo.sqlite` file filled with clearly labelled synthetic data. A banner shows on every page, and real records are never touched.

## 7. Tests

```powershell
npm test
```

This runs both suites:

**Server** (`node:test` + supertest, 41 tests, including automatic backups). `npm run test:postgres --prefix server` runs the same tests against Postgres (PGlite, in-process) to check the online database code; it is slower (about 30 seconds per test).

- Curriculum counts, the Lesson 6 mapping and the domain assessment schedule
- Persistence across restarts, and seed idempotency
- Transcript import, duplicate detection and immutability
- The clone-proposed / fetch-gap flow
- Approval gating and no double counting
- The no-AI fallback, plus a fake Claude client used to test quote and hallucination filtering and citation validation
- Mastery gating, verification, reassessment and retakes
- Export / import, briefing updates and demo-mode isolation
- Automation: Hearsay parsing, Urdu detection, calendar recurrence and keyword filtering, folder-watch safety gates, translation (mocked Claude), cost caps, reminders, and the secret calendar URL never leaking
- Auto-fill and Undo, tutor feedback and homework approval
- Claude Code mode (`/process-lesson`) using no API call or credit, and credit tracking and warnings
- A Loom video making its objectives Demonstrated and 100% done, while only the tutor completes the homework
- Online: the login (wrong passwords and forged cookies refused, no login on the PC) and the SQLite-to-Postgres translation

**Client** (Vitest + Testing Library):

- The Overview shows coverage and mastery separately
- Student view hides the tutor pages, and switching to Tutor shows them
- The review UI posts an explicit approval
- The assessment pass/fail preview

The sample transcript `data/fixtures/SYNTHETIC_lesson06_transcript.txt` is synthetic and labelled as such. Tests never use your real `.env` keys, calendar link or database.

## 8. Project layout

```
.claude/skills/process-lesson/     the /process-lesson skill for Claude Code
api/index.js                       the online API on Vercel (the same Express app, with login)
vercel.json                        Vercel build settings (US East region, next to the database)
data/vibe_coding_curriculum.json   canonical seed (source of truth, version-controlled)
data/fixtures/                     synthetic test transcript
data/db/                           the database (see section 10 for sharing it)
server/src/db/                     migrations, validator, idempotent seeder; pgSync.js + pgWorker.js
                                   let the same code use Postgres (Neon) online
server/src/auth.js                 the online login (Mohammad and Fariha)
server/src/cli/                    make-logins, copy-to-online, process-lesson, seed
client/src/view.jsx, Login.jsx     the Student/Tutor switch and the login screen
server/src/services/               progress, transcripts, ruleAnalyzer, aiClient, analysis, autoApply,
                                   lessonReview, insights, translation, calendar, hearsayMonitor,
                                   automation, credit, assessments, briefing, chat, feedback,
                                   data (backup/demo)
server/src/routes/api.js           REST API (all input validated with zod)
server/test/                       API & logic tests
client/src/pages/                  Overview, Curriculum, Schedule, Intelligence, Sessions,
                                   Assessments, Feedback, Gaps, Settings
```

**Main API routes:**

| Method | Route |
|---|---|
| GET | `/api/curriculum`, `/api/schedule`, `/api/lessons/:id`, `/api/dashboard/stats`, `/api/gaps`, `/api/briefing`, `/api/export`, `/api/credit`, `/api/insights/:lessonId` |
| POST | `/api/transcripts`, `/api/transcripts/:id/analyse`, `/api/matches/:id/decision`, `/api/lessons/:id/review`, `/api/insights/:lessonId/review`, `/api/insights/:lessonId/format`, `/api/homework/:id/submit`, `/api/homework/:id/review`, `/api/assessments/attempts`, `/api/assessments/verify`, `/api/assistant/chat`, `/api/import` |
| CRUD | `/api/sessions`, `/api/feedback`, `/api/homework` |

## 9. Known limitations

- **Rule-based matcher:** it uses keyword heuristics, so expect some false positives, such as "origin" in a push command suggesting D2-C2-E4. That is why Claude's analysis fills in the dashboard, and why unsure findings wait for your check.
- **Slow transcription:** a slow PC can't transcribe Urdu live, so Hearsay may drop chunks and the transcript can be partial. Close other programs and wait for Hearsay to finish before stopping.
- **Credit tracking is an estimate** of what the app itself spent. Anything else billed to the same Anthropic account isn't counted.
- **Q&A retrieval:** it uses keyword search (FTS5 on the PC, word matching online), not semantic embeddings, so paraphrased questions may miss relevant lines.
- **Online speed from the PC:** the online database is in the US, so from the UK each query takes about 100 ms. The website itself is fast (its servers are next to the database). View lessons on the website rather than the local dashboard when the PC uses the online database.
- **Demo mode** only exists on the PC, not online.
- **Deleting a transcript:** this removes its evidence, but exercise statuses it raised are kept (the change is recorded in the audit log). Adjust them manually if needed.
- **Demo mode:** it resets to your real data whenever the server restarts.
- **Automation:**
  - It only runs while the app is running. Start `npm start` before lessons, or add it to Windows startup.
  - Language detection spots Urdu script, but not Roman Urdu (Urdu typed in Latin letters).
  - Hearsay transcripts have no per-line timestamps, so citations show line numbers.

## 10. Sharing with the tutor, and hosting

**Online (the main way to share):** https://learningstudiomohammadandfariha.vercel.app/. Mohammad and Fariha each log in with their name and password.

- **How it fits together:** Vercel builds the front end (`client/dist`) and runs the Express API as one function (`api/index.js`). The data is in a free **Neon Postgres** database, connected to the Vercel project under **Storage**. The code was written for SQLite, so `server/src/db/pgSync.js` runs each query in a worker thread (`pgWorker.js`) and translates the SQL on the way (placeholders, `INSERT OR IGNORE`, `LIKE`, `group_concat`). That way the rest of the server is unchanged.
- **Vercel environment variables:** `DATABASE_URL` (added by Neon), `AUTH_USERS` and `SESSION_SECRET` (the login).
- **Logins:** run `npm run make-logins --prefix server`. It prints a new password for Mohammad and for Fariha, plus the `AUTH_USERS` and `SESSION_SECRET` values. Paste the values into Vercel (Settings → Environment Variables → **Edit** the existing ones) and redeploy. Each run makes new passwords, so the passwords only work with the values from the **same** run. Passwords are never stored: Vercel only holds scrypt hashes. Online, nobody can see anything without logging in. On the PC there is no login.
- **The PC:** Hearsay, the calendar and Claude only run on the PC. By default the PC uses its own SQLite file. `USE_ONLINE_DB=true` in `server/.env` makes it use the online database instead, so new lessons go straight online.
- **Automatic backups to the PC:** while `npm start` runs, the PC saves a full backup of the data to `data/backups/backup-auto-….json` after every processed lesson and once a day. The newest 30 are kept; backups you make yourself are never deleted.
- **Working locally (for example if the website is down):** in `server/.env` set `USE_ONLINE_DB=false` and restart `npm start`. Then open Settings → Backups and **Restore** the newest `backup-auto-…` file into the PC's database. Don't restore while `USE_ONLINE_DB=true`, because that overwrites the online data.
- **Login on the PC:** if `AUTH_USERS` and `SESSION_SECRET` are also in `server/.env`, the PC's dashboard asks for the same login. Without them, the PC has no login.
- **Copying the PC's data online:** stop the app, then run `npm run copy-to-online --prefix server`. If the online database already has lessons, add `-- --replace` to overwrite it with the PC's data. This removes anything that was changed only online.

**Through GitHub (older way):** the repository is **private**, and `data/db/learning.sqlite` is committed to it, so the tutor can pull the data and run the app herself. Only the learner changes the data, because a database file can't be merged. Before each data push, stop the app so the file holds all changes. Never make this repository public while it holds the database.

# AL-AZIZ IELTS Mock Test Platform

A full IELTS Listening + Reading + Writing mock-test platform built with a Node.js (Express + PostgreSQL) backend and a React (Vite) frontend. Writing is graded automatically by ChatGPT (OpenAI API), and every completed attempt can generate a downloadable PDF certificate (admin-only, released once Speaking has been scored). Admins can review every student's results in a dashboard.

## Project structure

```
ielts-platform/
├── netlify.toml                # Netlify build config + SPA redirect rule
├── backend/                    # Node.js + Express + PostgreSQL API
│   ├── nixpacks.toml            # Railway build config
│   ├── db/
│   │   ├── database.js         # PostgreSQL pool, schema, and migration helper
│   │   ├── bandScore.js        # IELTS band score conversion tables + overall band calculation
│   │   ├── writingGrader.js    # Calls the OpenAI API (gpt-4o-mini) to grade Writing Task 1 & 2
│   │   ├── certificateGenerator.js  # Builds the PDF certificate (PDFKit)
│   │   └── seed.js             # Seeds Mock Test 1's Listening + Reading questions
│   ├── middleware/
│   │   └── auth.js             # Admin JWT verification
│   ├── routes/
│   │   ├── adminAuth.js        # Admin login
│   │   ├── tests.js            # List of mock tests + their questions
│   │   └── attempts.js         # Start attempt, submit sections, AI grading, certificate PDF, admin results
│   ├── uploads/                # Listening audio files live here
│   └── server.js                # Main server entrypoint
└── frontend/                   # React + Vite
    ├── public/_redirects        # Netlify SPA redirect (fallback for netlify.toml)
    └── src/
        ├── api/client.js        # Axios instance + mediaUrl() helper (both env-aware)
        ├── pages/               # Home (landing), StartAttempt, ListeningTest, ReadingTest,
        │                        # WritingTest, Result, AdminLogin, AdminDashboard
        ├── components/          # Part1-4 (Listening), reading/ (Passages + questions), shared widgets
        └── styles/
```

## Setup

### Step 1: Backend (PostgreSQL)

```bash
cd backend
npm install
cp .env.example .env
# Put your PostgreSQL connection string in DATABASE_URL.
# OPENAI_API_KEY is optional.
npm start                # creates schema + Mock 1/2, then runs on http://localhost:4000
```

On first run, the console prints the default admin login:
```
username: admin
password: admin123
```

**To enable AI Writing grading**, get an API key at https://platform.openai.com/api-keys and put it in `backend/.env` as `OPENAI_API_KEY`. Without it, Writing submissions are still saved, but the AI grading step is skipped (the student still gets their Listening/Reading bands and can retry Writing grading later from the admin panel).

For local development, PostgreSQL must be installed/running. Example `DATABASE_URL`:

```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/ielts_mock
PGSSL=false
```

### Step 2: Frontend

In a new terminal:

```bash
cd frontend
npm install
npm run dev                # runs on http://localhost:5173
```

Open `http://localhost:5173` in your browser.

## How it works

### For students
1. On the landing page, press **"Browse Mock Tests"** — the server randomly chooses one of the active Mock Tests and opens its enrollment form.
2. Enter your full name and date of birth (day/month/year, via a date picker)
3. **Listening** (60 min): audio loads and plays automatically — it cannot be paused. Navigate Parts 1-4 with the numbered buttons or "Next →"; only Part 4 shows "Finish Listening"
4. A 30-second countdown screen then **Reading** starts automatically (60 min): split-screen layout — passage text on the left (its own scroll), questions on the right (its own scroll). 3 passages, "Next →" between them
5. Another 30-second countdown then **Writing** starts automatically (60 min): same split-screen style — prompt/diagram on the left, answer box with a live word counter on the right. Task 1 (150 words min) then Task 2 (250 words min)
6. On finishing Writing, the student sees the **Result** page with their Listening/Reading scores, AI-graded Writing band and feedback, and a notice that their **Speaking score and certificate are pending** — an administrator needs to assess Speaking and release the certificate. Students never see a download button here.

### For admins
1. Go to `http://localhost:5173/admin/login`
2. Log in with `admin` / `admin123`
3. The sidebar has two sections: **Results** and **Statistics**
4. **Results**: every attempt with name, date of birth, Listening/Reading scores and bands, Writing band (or a "Grade with AI" button), a **Speaking** column where you pick a band (0-9 in 0.5 steps) and press Save, the resulting overall band, status, the exact date and time it was started, a **"View"** button, and a **"Download"** button for the certificate
5. Pressing **"View"** opens a full breakdown of that attempt: every Listening and Reading question with its number, the question text, the correct answer, the student's actual answer, and a ✓/✗ result (incorrect rows are highlighted), plus the complete Writing Task 1 and Task 2 texts with their individual AI-assigned bands and feedback
6. **Statistics**: total and completed attempt counts, a searchable/filterable full student list (search by name, filter by overall band range — name, date of birth, date/time submitted, overall band, status; read-only, no "View" button here), and a bar chart of attempts per month
7. The certificate **Download** button only becomes active once a Speaking band has been entered — this is intentional, since the platform is designed so students never receive the PDF directly. An admin downloads it and hands it to the student through whatever channel they choose.

## Deploying to production (Railway + Netlify)

The backend goes to **Railway**, the frontend goes to **Netlify**. They're deployed separately and talk to each other over HTTPS.

### Backend + database on Railway

1. In Railway: **New Project → Deploy from GitHub repo**, and set the service's **root directory to `backend`**.
2. **Add a PostgreSQL database**: in the same Railway project, click **New → Database → Add PostgreSQL**. Railway provisions it and gives you a `DATABASE_URL` variable automatically.
3. On your backend service, set `DATABASE_URL` to reference the Postgres plugin's variable rather than typing it in - in Railway's variable editor, type `${{Postgres.DATABASE_URL}}` (autocomplete will help you pick the right service name). This keeps the two in sync if Railway ever rotates credentials.
4. Set these other **environment variables** on the backend service:
   ```
   JWT_SECRET=<any long random string>
   ADMIN_USERNAME=admin
   ADMIN_PASSWORD=<a strong private password>
   OPENAI_API_KEY=<your OpenAI key, for Writing grading>
   FRONTEND_URL=https://your-site.netlify.app
   PGSSL=false
   ```
   (`FRONTEND_URL` can be added after your Netlify site exists. It also accepts comma-separated URLs if you use both a Netlify domain and a custom domain.)
5. Railway auto-detects Node.js (via `nixpacks.toml`) and runs `npm ci --omit=dev` then `npm start`. On the first start, the schema, admin account, Mock Test 1 and Mock Test 2 are seeded automatically. Do not run a separate seed command.
6. Railway assigns a public URL like `https://your-app.up.railway.app`. Open `https://your-app.up.railway.app/api/health`; it must return `status: ok`.
7. Both Listening audio files are committed under `backend/uploads/`, so they deploy automatically with the code.

### Frontend on Netlify

1. In Netlify: **Add new site → Import an existing project**, connect the same GitHub repo.
2. Netlify reads `netlify.toml` from the repo root, which sets the base directory to `frontend`, the build command to `npm run build`, and the publish directory to `dist`. The SPA redirect rule (so routes like `/admin/login` don't 404) is included in that file and also duplicated as `frontend/public/_redirects` as a fallback.
3. Add one **environment variable** in Netlify (Site settings → Environment variables):
   ```
   VITE_API_URL=https://your-app.up.railway.app
   ```
   (the Railway URL from step 5 above, no trailing slash). Vite bakes this into the build, so redeploy after setting it.
4. Deploy. Netlify gives you a URL like `https://your-site.netlify.app` - that's the one to put in Railway's `FRONTEND_URL`.
5. Go back to Railway and set `FRONTEND_URL` to your Netlify URL, then redeploy the backend so CORS locks down to just your frontend.

### Local development is unaffected

None of this changes how you run things locally: `VITE_API_URL` and `FRONTEND_URL` are simply left unset, and everything falls back to `localhost:4000` / open CORS exactly as before, against your local Postgres.

## Important: entering the correct answers

All 80 questions (40 Listening + 40 Reading) currently have `correct_answer` set to `"TBD"` in the database. This means Listening/Reading scores will show as 0 until the real answers are entered — but Writing (AI-graded), Speaking (admin-entered), and the overall flow work independently of this.

To enter the correct answers, edit `backend/db/seed.js`. Replace each `answer: 'TBD'` with the real answer:

**Note completion / True-False-Not Given / Yes-No-Not Given / single-choice MCQ** — plain text:
```js
rows.push({ section: 'listening', part: 1, num: 1, type: 'note', text: '...', answer: 'litter' });
rows.push({ section: 'reading', part: 1, num: 7, type: 'mcq_single', text: '...', options: {...}, answer: 'NOT GIVEN' });
```

**Multi-select (mcq_multi, "choose two")** — answer is a JSON array, written identically on both question-number rows:
```js
rows.push({ section: 'listening', part: 2, num: 15, ..., answer: JSON.stringify(['A', 'D']) });
rows.push({ section: 'listening', part: 2, num: 16, ..., answer: JSON.stringify(['A', 'D']) });
```

**Paragraph matching / summary-bank matching** — just the letter:
```js
rows.push({ section: 'reading', part: 2, num: 14, ..., answer: 'A' });
```

Then re-run:
```bash
cd backend
npm run seed
```

Remember this **overwrites the `questions` table** - fine before you've collected real attempts, but in production prefer editing answers directly in the database instead of re-seeding.

## Technical notes

- **Database**: PostgreSQL, accessed via the `pg` driver with a connection pool (`backend/db/database.js`). Schema is created automatically on first run (`ensureSchema()`, called both by `server.js` on boot and by `db/seed.js`), and new columns are added automatically via a lightweight migration helper - you don't need to run manual migrations when pulling updates.
- **Auth**: JWT tokens for the admin panel, valid for 8 hours. Passwords are hashed with bcrypt.
- **Band scores**: Listening/Reading use the standard Cambridge IELTS conversion table (correct answers out of 40 → band). The **overall band** is the average of whichever of Listening / Reading / Writing / Speaking are currently known, rounded to the nearest 0.5 - it updates automatically as soon as an admin enters the Speaking band.
- **Writing grading**: sent to ChatGPT (`gpt-4o-mini`) via the OpenAI API with the official IELTS criteria in the prompt; returns Task 1 band, Task 2 band, an overall Writing band, and short feedback for each task.
- **Speaking grading**: entered manually by an admin in the dashboard (0-9 in 0.5 steps) - there's no audio/video recording step in this platform yet, so Speaking has to be assessed separately by a real examiner and the band typed in.
- **Certificates**: modeled on the layout of a real IELTS Test Report Form (candidate details, date of birth, country/language fields, a Listening/Reading/Writing/Speaking/Overall/CEFR results row, and stamp placeholders), generated on-demand as a PDF via PDFKit. Clearly labeled as a mock/practice certificate with no official validity. **Only accessible by admins** (`GET /api/attempts/:id/certificate` requires an admin JWT) - students are never given a download link, by design.
- **Audio**: served statically from `backend/uploads/` via `/uploads/...`, and loads automatically in the Listening test (no manual file picker). The file is committed to the repo, so it's available immediately after any deploy.
- **Animations**: page transitions fade/slide in on every navigation (`App.jsx` wraps each route in `PageTransition`, keyed by pathname), landing-page hero elements stagger in on load, cards lift and tables/bars animate in on the admin pages, and form controls (MCQ options, note inputs, word counters) get small confirmation animations when answered. Everything respects `prefers-reduced-motion` — animations are effectively disabled for users who have that OS setting on.

## Next steps (not yet implemented)

- No recorded Speaking component yet - the band is entered manually by an admin
- No UI yet for adding new Mock Tests or editing questions through the admin panel — new tests are added by writing a new seed script

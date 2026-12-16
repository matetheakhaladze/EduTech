# EduTech

Job-readiness platform for TechSpark 2026 (team EduTech, Kutaisi).

Students do real work tasks written for small businesses. After handing in, an **AI Manager** (Claude) reads the work and interviews the student with 3 questions about their own work (pasting is blocked), then scores it on 5 criteria. 70% or more with real understanding gives a certificate with an ID anyone can verify. Employers watch submissions and interviews live, read the scores and notes, post their own tasks and invite students.

Live: https://edutech-aoi.pages.dev

## Files

| File | What it is |
| --- | --- |
| `index.html` | The page shell |
| `style.css` | All styles (light and dark) |
| `app.js` | The whole interface: pages, forms, interview chat, live refresh |
| `tasks.json` | The 4 built-in tasks, all text as `English\|Georgian` |
| `_worker.js` | The backend: accounts, submissions, the AI Manager, certificates |

No build step and no frameworks. The frontend is plain HTML/CSS/JS.

## How the backend runs

Cloudflare Pages runs `_worker.js` for every `/api/...` request ("advanced mode"). It needs:

1. A **D1 database** bound to the Pages project with the variable name `DB`
   (Settings > Bindings). Tables and demo data are created automatically on first use.
2. A **secret** `ANTHROPIC_API_KEY` (Settings > Variables and Secrets, type Secret).
   Without it everything works except the Manager, which says it is not connected.
3. Optional: `MANAGER_MODEL` to use another Claude model (default `claude-sonnet-5-5`).

Deploy: zip the 5 files and upload them on the project's "Create deployment" page, or `npx wrangler pages deploy .`.

## Demo accounts (password `demo1234`)

- `giorgi@edutech.ge`: new student, use this for a live demo
- `luka@edutech.ge`: student with an accepted task and a certificate
- `mariam@edutech.ge`: student with a certificate and an employer invite
- `nino@rioni.ge`: employer (Rioni Coffee)

To reset everything back to the demo data, send `POST /api/reset` with `{"code": "<reset code>"}`.
The code is not in this repo; ask Mate.

## Rules worth knowing

- One submission per task per student, up to 4 tries if the Manager asks for changes.
- The Manager asks 3 questions, then grades. Each criterion is 0 to 5. Accepted at 70% or more, unless the interview showed the student does not understand the work.
- Each student can trigger at most 40 Manager messages per day, so the API key cannot be drained.
- Employers never edit scores; they see the work, the work trace (time, typed vs pasted), the interview, and the Manager's notes.
- Attachments: images or PDF up to 700 KB. Images are shrunk in the browser first.
- Everything a person types is escaped before it is shown.

## Editing tasks

Change `tasks.json` (every text is `English|Georgian`). The secret grading notes for the built-in tasks are in `_worker.js` (`KEYS`), so students cannot read them.

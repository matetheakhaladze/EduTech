# EduTech

Job-readiness platform for TechSpark 2026 (team EduTech, Kutaisi). Think Duolingo English Test, but for job skills.

After logging in, a student picks a **subject** (Computer Science is open; the others are marked "coming soon") and a **topic** (HTML/CSS, JavaScript, Python, SQL, Data analysis). Every topic has three modes:

1. **Learn with the AI Teacher**: chat lessons in 5 units. The teacher explains one idea at a time, asks questions and checks answers. A unit is finished when the teacher sees the student can do it.
2. **Practise with the AI Employer** (private): a real task for a Kutaisi business, then a 3-question interview about the student's own work (pasting blocked), then a score on 5 criteria and feedback.
3. **Certified exam** (paid, 9 GEL per attempt, published): consent and payment (demo, no real charge), camera on, whole screen shared, fullscreen. The AI writes a brand-new task for every exam (25 minutes, pasting blocked), then asks 4 timed interview questions. Every 30 seconds one camera image and one screen image are sent; an AI proctor checks them every 2 minutes and warns the student. Tab switches, fullscreen exits, paste attempts and camera or screen being turned off are logged. The AI then gives a score from 0 to 100 (65% work, 35% interview), a level and an integrity verdict. A clean result of 50 or more becomes a public **badge** with an ID. Serious rule breaking withholds the result. All images are deleted after grading.

Employers see students with their badges, open the full exam reports (work, interview, proctoring notes) and send invites. Every invite opens a conversation in **Messages**, where the student can reply and both sides keep talking (unread counts in the menu, new messages appear live).

Live: https://edutech-aoi.pages.dev

## Files

| File | What it is |
| --- | --- |
| `index.html` | The page shell |
| `style.css` | All styles (light and dark) |
| `app.js` | Pages, lessons, practice, profiles, employer pages |
| `exam.js` | The certified exam: camera, screen, fullscreen, timers, proctoring, result |
| `tasks.json` | Subjects, topics with lesson units, practice tasks. All text is `English\|Georgian` |
| `_worker.js` | The backend: accounts, lessons, practice, exams, AI calls, badges |

No build step and no frameworks. The frontend is plain HTML/CSS/JS.

## How the backend runs

Cloudflare Pages runs `_worker.js` for every `/api/...` request ("advanced mode"). It needs:

1. A **D1 database** bound to the Pages project with the variable name `DB`
   (Settings > Bindings). Tables and demo data are created automatically on first use.
2. A **secret** `ANTHROPIC_API_KEY` (Settings > Variables and Secrets, type Secret).
   Without it everything works except the Manager, which says it is not connected.
3. Optional: `MANAGER_MODEL` (default `claude-sonnet-5-5`) for the Teacher, Employer and grading, and `PROCTOR_MODEL` (default `claude-haiku-5-5`) for the camera and screen checks.

Deploy: zip the 6 files and upload them on the project's "Create deployment" page, or `npx wrangler pages deploy .`.

## Demo accounts (password `demo1234`)

- `giorgi@edutech.ge`: new student, use this for a live demo
- `luka@edutech.ge`: student with a web badge (Strong, 83)
- `mariam@edutech.ge`: student with a data badge (Outstanding, 94) and an employer invite
- `nino@rioni.ge`: employer (Rioni Coffee)

To reset everything back to the demo data, send `POST /api/reset` with `{"code": "<reset code>"}`.
The code is not in this repo; ask Mate.

## Rules worth knowing

- Daily limits per student: 40 practice interview messages, 150 teacher messages. Exams have no daily limit.
- One exam payment covers 3 attempts. After a finished attempt the student can retake for free until all 3 are used, then pays again for 3 more.
- Test mode (for the team, remove before a real launch): typing `test` in both exam boxes skips the AI and gives a random score from 85 to 100 with a badge. Reports from test mode are marked "Test mode".
- Practice: one submission per task, up to 4 tries if the AI asks for changes. Passed at 70%.
- Exam levels: 90+ Outstanding, 80+ Strong, 65+ Job-ready, 50+ Foundation, below 50 no badge.
- Integrity is "serious" (no badge) if the proctor sees an AI tool or messaging on screen, another person twice, no face three times, a phone twice, another app twice, or if the page was left for more than 90 s, or the camera or screen was off for more than 60 s.
- Payment is a demo. Real payments need a payment provider (for example a Georgian bank gateway or Stripe). The price per exam is set in `tasks.json` (`exam.price`).
- Everything a person types is escaped before it is shown.

## Editing tasks

Change `tasks.json` (every text is `English|Georgian`). The secret grading notes for the practice tasks are in `_worker.js` (`KEYS`), so students cannot read them. Exam tasks are written by the AI for each exam, with their own grading notes kept on the server.

/* EduTech app (runs in the browser, talks to the backend in _worker.js)
   1. Settings, language, helpers
   2. Talking to the server
   3. Shared pieces
   4. Pages for everyone: home, subjects, topics, log in, sign up, verify, public profile, reports
   5. Learn: lessons with the AI Teacher
   6. Practice: tasks and the AI Employer interview (private)
   7. My profile and editing
   8. Employers: students with badges, invites
   9. Header, routing, live refresh and events
   The certified exam (camera, screen, AI proctor) is in exam.js.
   All interface text is written as English|Georgian. Text typed by people is shown as typed.
*/

/* ---------- 1. Settings, language, helpers ---------- */
let lang = "ka", theme = "light", tok = "";
try { lang = localStorage.getItem("et-lang") || "ka"; theme = localStorage.getItem("et-theme") || "light"; tok = localStorage.getItem("et-token") || ""; } catch (e) {}
const tr = s => { const p = String(s ?? "").split("|"); return lang === "ka" && p[1] !== undefined ? p[1] : p[0]; };
const L = (en, ka) => lang === "ka" ? ka : en;
const $ = s => document.querySelector(s), app = $("#app");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const store = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); } catch (e) {} };
const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const MON = ["Jan|იან", "Feb|თებ", "Mar|მარ", "Apr|აპრ", "May|მაი", "Jun|ივნ", "Jul|ივლ", "Aug|აგვ", "Sep|სექ", "Oct|ოქტ", "Nov|ნოე", "Dec|დეკ"];
const day = iso => { const d = new Date(iso); return d.getDate() + " " + tr(MON[d.getMonth()]) + " " + d.getFullYear(); };
const when = iso => { const s = (Date.now() - new Date(iso)) / 1000; if (s < 60) return L("just now", "ახლახან"); if (s < 3600) return Math.floor(s / 60) + L(" min ago", " წთ წინ"); if (s < 86400) return Math.floor(s / 3600) + L(" h ago", " სთ წინ"); return day(iso); };
const init = s => esc(String(s || "?").trim().charAt(0).toUpperCase());
const safeUrl = u => /^https?:\/\/[^\s]+$/i.test(String(u || "").trim()) ? String(u).trim() : "";
const say = (t, id = "msg") => { const m = document.getElementById(id); if (m) m.textContent = t; };
const mmss = s => { s = Math.max(0, Math.round(s)); return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
const hours = m => m >= 60 ? (m % 60 ? `${Math.floor(m / 60)} ${L("h", "სთ")} ${m % 60} ${L("min", "წთ")}` : `${m / 60} ${L("h", "სთ")}`) : `${m} ${L("min", "წთ")}`;
/* Simple, safe formatting for the AI Teacher: code blocks, `code`, **bold**, lists */
function md(s) {
  const parts = String(s || "").split(/```[a-zA-Z]*\n?/);
  return parts.map((p, i) => i % 2 ? `<pre class="pre res code">${esc(p.replace(/\n$/, ""))}</pre>` :
    esc(p).replace(/`([^`\n]+)`/g, "<code>$1</code>").replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
      .split("\n").map(l => /^\s*[-*] /.test(l) ? "<span class='li'>" + l.replace(/^\s*[-*] /, "") + "</span>" : l).join("<br>")).join("")
    .replace(/(<br>){3,}/g, "<br><br>");
}

/* ---------- 2. Talking to the server ---------- */
let me = null, extra = {}, DATA = { fields: [], levels: {}, tasks: [], topics: [], subjects: [] }, prog = null;
const ERR = {
  login: ["Wrong email or password.", "ელფოსტა ან პაროლი არასწორია."], taken: ["An account with this email already exists.", "ამ ელფოსტით ანგარიში უკვე არსებობს."],
  email: ["Please enter a real email address.", "შეიყვანე სწორი ელფოსტა."], password: ["The password needs at least 6 characters.", "პაროლი მინიმუმ 6 სიმბოლო უნდა იყოს."],
  name: ["Please enter your name.", "შეიყვანე სახელი."], company: ["Please enter the company name.", "შეიყვანე კომპანიის სახელი."],
  manager_offline: ["The AI is not connected yet (the API key is missing on the server).", "AI ჯერ არ არის დაკავშირებული (სერვერზე API გასაღები აკლია)."],
  manager_error: ["The AI could not answer just now. Try again.", "AI-მ ახლა ვერ უპასუხა. სცადე თავიდან."],
  daily_limit: ["You reached today's limit. Come back tomorrow.", "დღევანდელი ლიმიტი ამოიწურა. ხვალ დაბრუნდი."],
  file_size: ["The file is too big. The limit is 700 KB.", "ფაილი ძალიან დიდია. ლიმიტია 700 KB."], file_type: ["Only images (PNG, JPG) or PDF.", "მხოლოდ სურათი (PNG, JPG) ან PDF."],
  max_tries: ["You used all 4 tries for this task.", "ამ დავალებისთვის 4-ვე ცდა გამოიყენე."], message: ["Write a short message.", "დაწერე მოკლე შეტყობინება."],
  empty: ["Write an answer first.", "ჯერ პასუხი დაწერე."], no_attempts: ["All 3 attempts are used. Pay again for 3 new attempts.", "3-ვე ცდა გამოყენებულია. ახალი 3 ცდისთვის თავიდან გადაიხადე."], payment: ["Please accept both rules first.", "ჯერ ორივე წესს დაეთანხმე."],
  auth: ["Please log in again.", "გთხოვ, თავიდან შედი."], network: ["No connection to the server. Check the internet and try again.", "სერვერთან კავშირი ვერ დამყარდა. შეამოწმე ინტერნეტი და სცადე თავიდან."]
};
const errText = e => { const k = e && (e.code || e.message); return ERR[k] ? L(ERR[k][0], ERR[k][1]) : L("Something went wrong: ", "რაღაც შეცდომა მოხდა: ") + esc(k || ""); };

async function api(path, opt = {}) {
  const o = { method: opt.method || "GET", headers: {} };
  if (tok) o.headers.authorization = "Bearer " + tok;
  if (opt.body !== undefined) { o.headers["content-type"] = "application/json"; o.body = JSON.stringify(opt.body); }
  let r;
  try { r = await fetch("/api/" + path, o); } catch (e) { const x = new Error("network"); x.code = "network"; throw x; }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const x = new Error(d.error || "http_" + r.status); x.code = d.error; x.data = d; x.status = r.status;
    if (r.status === 401 && d.error === "auth") { tok = ""; me = null; store("et-token", null); }
    throw x;
  }
  return d;
}
async function loadMe() {
  if (!tok) { me = null; extra = {}; return; }
  try { const d = await api("me"); me = d.user; extra = d; } catch (e) { if (e.status === 401) { me = null; extra = {}; } }
}
async function loadProgress() { prog = me && me.role === "student" ? await api("progress") : { lessons: [], subs: [], exams: [], badges: [] }; return prog; }
const T = id => DATA.tasks.find(t => t.id === id);
const TOP = id => DATA.topics.find(t => t.id === id);
const level = k => tr((DATA.levels || {})[k] || "");

/* ---------- 3. Shared pieces ---------- */
const ST = { interview: ["In interview", "ინტერვიუშია", "s-live"], accepted: ["Passed", "გავლილია", "s-ok"], changes: ["Needs work", "გასაუმჯობესებელია", "s-fix"],
  paid: ["Paid, not started", "გადახდილია, არ დაწყებულა", "s-live"], task: ["In progress", "მიმდინარეობს", "s-live"], done: ["Finished", "დასრულებულია", "s-ok"], invalid: ["Withheld", "შეჩერებულია", "s-bad"] };
const chip = s => `<span class="chip ${ST[s] ? ST[s][2] : ""}">${ST[s] ? L(ST[s][0], ST[s][1]) : esc(s)}</span>`;
const UND = { high: ["Understands the work well", "ნამუშევარი კარგად ესმის"], medium: ["Partly understands", "ნაწილობრივ ესმის"], low: ["Did not show understanding", "გაგება ვერ აჩვენა"] };
const und = u => u && UND[u] ? `<span class="chip u-${esc(u)}">${L(UND[u][0], UND[u][1])}</span>` : "";
const INTEG = { clean: ["Proctoring: clean", "ზედამხედველობა: სუფთა", "s-ok"], minor: ["Proctoring: minor notes", "ზედამხედველობა: მცირე შენიშვნები", "s-fix"], serious: ["Proctoring: serious issues", "ზედამხედველობა: სერიოზული დარღვევები", "s-bad"] };
const integ = i => i && INTEG[i] ? `<span class="chip ${INTEG[i][2]}">${L(INTEG[i][0], INTEG[i][1])}</span>` : "";
const clock = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`;
const sun = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`;
const moon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>`;
const seal = `<svg class="seal" width="54" height="54" viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="24" fill="#ffd23f"/><circle cx="27" cy="27" r="18" fill="none" stroke="#15171c" stroke-width="1.5" stroke-dasharray="3 3"/><path d="M18 27l6 6 12-13" fill="none" stroke="#15171c" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ai = (t = "AI") => `<div class="av s mgr" aria-hidden="true">${t}</div>`;
const lock = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
const topicName = id => { const t = TOP(id); return t ? tr(t.title) : id; };
const badgeCard = b => `<a class="cert badge-card" href="#r-${esc(b.exam_id)}">${seal}<div class="small muted">${L("EduTech certified", "EduTech სერტიფიცირებული")}</div>
  <h3>${esc(topicName(b.topic))}</h3><div class="lvl">${esc(tr(b.level))}</div><div class="score" style="font-size:40px">${b.score}</div>
  ${b.summary ? `<p class="small" style="margin:6px 0 0">${esc(b.summary)}</p>` : ""}<div class="id">ID ${esc(b.id)} · ${day(b.created)}</div></a>`;
function bars(items) {
  return `<div class="list" style="gap:2px">${items.map(([n, v, max]) => `<div class="skill"><span>${esc(n)}</span><div class="meter"><i style="width:${Math.round((v || 0) / max * 100)}%"></i></div><b>${v ?? "-"}/${max}</b></div>`).join("")}</div>`;
}

/* ---------- 4. Pages for everyone ---------- */
function landing() {
  return `<section class="wrap band hero"><div>
    <span class="chip">TechSpark 2026 · EduTech</span>
    <h1 style="margin-top:14px">${L("Learn it. Practise it like a job. Prove it.", "ისწავლე. ივარჯიშე როგორც სამსახურში. დაამტკიცე.")}</h1>
    <p class="lead">${L("An AI Teacher explains each topic from zero. An AI Employer gives you real work and interviews you about it. When you are ready, a proctored exam turns your skill into a badge employers trust.", "AI მასწავლებელი ყველა თემას ნულიდან გიხსნის. AI დამსაქმებელი ნამდვილ სამუშაოს გაძლევს და ინტერვიუს გიტარებს. როცა მზად იქნები, ზედამხედველობით ჩატარებული გამოცდა შენს უნარს დამსაქმებლისთვის სანდო ბეჯად აქცევს.")}</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn hib" href="#signup">${L("Start for free", "დაიწყე უფასოდ")}</a><a class="btn ghost" href="#login">${L("Log in", "შესვლა")}</a></div></div>
    <div class="ticket"><div class="row"><span>${L("Certified exam · JavaScript", "სერტიფიცირებული გამოცდა · JavaScript")}</span><span>● REC</span></div>
    <h3>${L("Job-ready · 78", "მზადაა სამსახურისთვის · 78")}</h3>
    <ul><li>${L("25 minutes of real work, a new task every time", "25 წუთი ნამდვილი სამუშაო, ყოველ ჯერზე ახალი დავალება")}</li><li>${L("4 interview questions about your own work", "4 კითხვა შენსავე ნამუშევარზე")}</li><li>${L("Camera and screen checked by an AI proctor", "კამერას და ეკრანს AI ზედამხედველი ამოწმებს")}</li></ul>
    <p class="small" style="margin:0">${L("Every badge has an ID anyone can verify", "ყოველ ბეჯს აქვს ID, რომელსაც ნებისმიერი გადაამოწმებს")}</p></div></section>
  <section class="wrap band"><h2>${L("Three ways to grow in every topic", "ზრდის სამი გზა ყველა თემაში")}</h2><div class="steps">
    <div class="step"><b>1. ${L("Learn", "ისწავლე")}</b>${L("New to a topic? The AI Teacher explains one idea at a time, asks you questions and checks your answers, like a private tutor.", "თემა ახალია შენთვის? AI მასწავლებელი თითო იდეას გიხსნის, კითხვებს გისვამს და პასუხებს გისწორებს, როგორც კერძო რეპეტიტორი.")}</div>
    <div class="step"><b>2. ${L("Practise", "ივარჯიშე")}</b>${L("Do a real task for a Kutaisi business. The AI Employer interviews you about your work and gives honest feedback. Only you see it.", "შეასრულე ნამდვილი დავალება ქუთაისური ბიზნესისთვის. AI დამსაქმებელი ინტერვიუს გიტარებს და გულწრფელ უკუკავშირს გაძლევს. ამას მხოლოდ შენ ხედავ.")}</div>
    <div class="step"><b>3. ${L("Get certified", "მიიღე სერტიფიკატი")}</b>${L("A timed, proctored exam with a new task and an interview. Your score and level go on your profile as a badge.", "დროში შეზღუდული გამოცდა ზედამხედველობით, ახალი დავალებით და ინტერვიუთი. შენი ქულა და დონე პროფილზე ბეჯად ჩნდება.")}</div>
  </div></section>
  <section class="wrap band"><h2>${L("Subjects", "საგნები")}</h2>${subjectGrid()}</section>`;
}
function subjectGrid() {
  return `<div class="grid">${DATA.subjects.map(s => s.open
    ? `<a class="card subj open" href="#s-${esc(s.id)}"><div class="meta"><span class="chip s-ok">${s.topics.length} ${L("topics", "თემა")}</span></div><h3>${esc(tr(s.title))}</h3><p class="small muted" style="margin:0">${esc(tr(s.sum))}</p><div class="foot"><span></span><span class="btn">${L("Open", "გახსნა")}</span></div></a>`
    : `<div class="card subj soon" aria-disabled="true"><div class="meta"><span class="chip">${L("Coming soon", "მალე")}</span></div><h3>${esc(tr(s.title))}</h3><p class="small muted" style="margin:0">${esc(tr(s.sum))}</p><div class="foot"><span class="small muted">${lock} ${L("Not open yet", "ჯერ არ არის გახსნილი")}</span></div></div>`).join("")}</div>`;
}
async function home() {
  if (!me) return landing();
  if (me.role === "employer") { location.hash = "#talent"; return ""; }
  return `<section class="wrap band"><h1>${L("Hi", "გამარჯობა")}, ${esc(me.name.split(" ")[0])}!</h1>
    <p class="lead">${L("Pick a subject. Each topic has lessons with the AI Teacher, practice with the AI Employer and a certified exam.", "აირჩიე საგანი. ყველა თემას აქვს გაკვეთილები AI მასწავლებელთან, ვარჯიში AI დამსაქმებელთან და სერტიფიცირებული გამოცდა.")}</p>
    ${subjectGrid()}</section>`;
}
function topicStats(t) {
  const p = prog || { lessons: [], subs: [], exams: [], badges: [] };
  return { done: p.lessons.filter(l => l.topic === t.id && l.status === "done").length, subs: p.subs.filter(s => t.practice.includes(s.task_id)),
    badge: p.badges.filter(b => b.topic === t.id).sort((a, b) => b.score - a.score)[0], exams: p.exams.filter(x => x.topic === t.id) };
}
async function subject(id) {
  const s = DATA.subjects.find(x => x.id === id);
  if (!s || !s.open) return `<section class="wrap band"><p class="muted">${L("This subject opens soon.", "ეს საგანი მალე გაიხსნება.")}</p><a href="#home">← ${L("Subjects", "საგნები")}</a></section>`;
  await loadProgress();
  return `<section class="wrap band"><a href="#home" class="small">← ${L("Subjects", "საგნები")}</a><h1 style="margin-top:10px">${esc(tr(s.title))}</h1>
    <p class="lead">${L("Choose a topic. Start with the lessons if it is new to you, or go straight to practice if you already know it.", "აირჩიე თემა. თუ ახალია შენთვის, გაკვეთილებით დაიწყე, თუ უკვე იცი, პირდაპირ ვარჯიშზე გადადი.")}</p>
    <div class="grid">${s.topics.map(TOP).map(t => { const st = topicStats(t);
      return `<a class="card topic" href="#t-${esc(t.id)}"><div class="ticon">${esc(t.icon)}</div><h3>${esc(tr(t.title))}</h3><p class="small muted" style="margin:0">${esc(tr(t.sum))}</p>
      <div class="skill" style="margin:6px 0 0;grid-template-columns:auto minmax(0,1fr) 3em"><span class="small">${L("Lessons", "გაკვეთილები")}</span><div class="meter"><i style="width:${st.done / t.units.length * 100}%"></i></div><b>${st.done}/${t.units.length}</b></div>
      <div class="meta">${st.subs.some(x => x.status === "accepted") ? `<span class="chip s-ok">${L("Practice passed", "ვარჯიში გავლილია")}</span>` : ""}${st.badge ? `<span class="chip lvlchip">${esc(tr(st.badge.level))} · ${st.badge.score}</span>` : ""}</div></a>`; }).join("")}</div></section>`;
}
/* Attempts left on the newest finished exam of a topic (one payment covers 3) */
const retakeLeft = st => { const x = st.exams[0]; return x && ["done", "invalid"].includes(x.status) && x.pay && x.pay.of ? Math.max(0, x.pay.of - (x.pay.attempt || 1)) : 0; };
async function topicPage(id) {
  const t = TOP(id);
  if (!t) return `<section class="wrap band"><p class="warn">${L("This topic does not exist.", "ეს თემა არ არსებობს.")}</p></section>`;
  if (!me) return `<section class="wrap band"><h1>${esc(tr(t.title))}</h1><p>${L("Log in to start learning.", "სწავლის დასაწყებად შედი.")}</p><a class="btn" href="#login">${L("Log in", "შესვლა")}</a></section>`;
  if (me.role !== "student") return `<section class="wrap band"><h1>${esc(tr(t.title))}</h1><p>${L("Lessons, practice and exams are for student accounts. Employers see the results on the Students page.", "გაკვეთილები, ვარჯიში და გამოცდები მოსწავლის ანგარიშებისთვისაა. დამსაქმებლები შედეგებს მოსწავლეების გვერდზე ხედავენ.")}</p><a class="btn" href="#talent">${L("Students", "მოსწავლეები")}</a></section>`;
  await loadProgress();
  const st = topicStats(t), isDone = i => prog.lessons.some(l => l.topic === t.id && l.unit === i && l.status === "done"), next = t.units.findIndex((u, i) => !isDone(i));
  const open = st.exams.filter(x => ["paid", "task", "interview"].includes(x.status));
  return `<section class="wrap band"><a href="#s-cs" class="small">← ${L("Computer Science", "კომპიუტერული მეცნიერება")}</a>
    <div class="from" style="margin-top:12px"><div class="ticon">${esc(t.icon)}</div><div><h1 style="margin:0">${esc(tr(t.title))}</h1><div class="muted">${esc(tr(t.sum))}</div></div></div>
    <div class="modes">
      <div class="mode"><div class="small muted">1 · ${L("For beginners", "დამწყებთათვის")}</div><h2>${L("Learn with the AI Teacher", "ისწავლე AI მასწავლებელთან")}</h2>
        <p>${L("A one-to-one lesson in chat. The teacher explains one idea at a time, asks you questions and corrects your answers.", "ინდივიდუალური გაკვეთილი ჩატში. მასწავლებელი თითო იდეას გიხსნის, კითხვებს გისვამს და პასუხებს გისწორებს.")}</p>
        <ol class="units">${t.units.map((u, i) => { const l = prog.lessons.find(x => x.topic === t.id && x.unit === i); return `<li class="${isDone(i) ? "ok" : ""}"><a href="#learn-${esc(t.id)}-${i}">${esc(tr(u.t))}</a>${isDone(i) ? " ✓" : l ? ` <span class="small muted">${L("started", "დაწყებული")}</span>` : ""}</li>`; }).join("")}</ol>
        <a class="btn" href="#learn-${esc(t.id)}-${next < 0 ? 0 : next}">${st.done ? (next < 0 ? L("Review the lessons", "გაკვეთილების გამეორება") : L("Continue learning", "სწავლის გაგრძელება")) : L("Start the first lesson", "პირველი გაკვეთილის დაწყება")}</a></div>
      <div class="mode"><div class="small muted">2 · ${L("Private practice", "პირადი ვარჯიში")}</div><h2>${L("Practise with the AI Employer", "ივარჯიშე AI დამსაქმებელთან")}</h2>
        <p>${L("A real task for a real kind of business. After you hand it in, the AI Employer interviews you and gives a score and feedback. Only you see the result.", "ნამდვილი დავალება ნამდვილი ბიზნესისთვის. ჩაბარების შემდეგ AI დამსაქმებელი ინტერვიუს გიტარებს და ქულას და უკუკავშირს გაძლევს. შედეგს მხოლოდ შენ ხედავ.")}</p>
        ${t.practice.map(T).filter(Boolean).map(x => { const s = st.subs.find(y => y.task_id === x.id); return `<a class="entry row" href="#task-${esc(x.id)}" style="margin-bottom:10px"><div><b>${esc(tr(x.title))}</b><div class="small muted">${esc(tr(x.co))} · ${clock} ${hours(x.min)}</div></div><div class="meta">${s ? chip(s.status) + (s.score != null ? `<b>${s.score}%</b>` : "") : `<span class="btn ghost">${L("Open", "გახსნა")}</span>`}</div></a>`; }).join("")}</div>
      <div class="mode exam"><div class="small">3 · ${L("Published on your profile", "ქვეყნდება შენს პროფილზე")}</div><h2>${L("Certified exam", "სერტიფიცირებული გამოცდა")}</h2>
        <p>${L(`${t.exam.min} minutes of work on a brand-new task, then ${t.exam.questions} timed interview questions. Camera and screen are recorded and checked by an AI proctor. You get a score from 0 to 100, a level and a badge.`, `${t.exam.min} წუთი მუშაობა სრულიად ახალ დავალებაზე, შემდეგ ${t.exam.questions} დროში შეზღუდული კითხვა. კამერა და ეკრანი იწერება და AI ზედამხედველი ამოწმებს. მიიღებ ქულას 0-დან 100-მდე, დონეს და ბეჯს.`)}</p>
        ${st.badge ? `<p><b>${L("Your badge:", "შენი ბეჯი:")}</b> <a href="#r-${esc(st.badge.exam_id)}">${esc(tr(st.badge.level))} · ${st.badge.score}</a></p>` : ""}
        ${open.length ? `<p><a class="btn hib" href="#x-${esc(open[0].id)}">${L("Continue your exam", "გამოცდის გაგრძელება")}</a></p>` : `${retakeLeft(st) ? `<p><button class="btn hib" data-act="x-retake" data-id="${esc(st.exams[0].id)}" data-topic="${esc(t.id)}">${L(`Retake for free (${retakeLeft(st)} left)`, `თავიდან ჩაბარება უფასოდ (დარჩა ${retakeLeft(st)})`)}</button></p>` : ""}<div class="price"><b>${t.exam.price} ₾</b><span class="small">${L("3 attempts", "3 ცდა")}</span></div><a class="btn ${retakeLeft(st) ? "ghost" : "hib"}" href="#exam-${esc(t.id)}">${L("About the exam", "გამოცდის შესახებ")}</a>`}</div>
    </div></section>`;
}
function login() {
  const demo = [["giorgi@edutech.ge", L("New student, for a live demo", "ახალი მოსწავლე, ცოცხალი დემოსთვის")], ["luka@edutech.ge", L("Student with a web badge", "მოსწავლე ვებ ბეჯით")], ["nino@rioni.ge", L("Employer, Rioni Coffee", "დამსაქმებელი, რიონი ქოფი")]];
  return `<section class="wrap band narrow"><form class="form" data-form="login"><h2>${L("Log in", "შესვლა")}</h2>
    <label>${L("Email", "ელფოსტა")}<input name="email" type="email" autocomplete="email" required></label>
    <label>${L("Password", "პაროლი")}<input name="password" type="password" autocomplete="current-password" required></label>
    <p class="warn" id="msg"></p><div><button class="btn">${L("Log in", "შესვლა")}</button> <a href="#signup" style="margin-left:10px">${L("Create an account", "ანგარიშის შექმნა")}</a></div></form>
    <div class="brief" style="margin-top:28px"><h3>${L("Demo accounts", "სადემონსტრაციო ანგარიშები")}</h3><p class="small muted" style="margin-top:0">${L("Password for all: demo1234", "ყველას პაროლი: demo1234")}</p>
    ${demo.map(d => `<div class="feed"><div style="flex:1"><b>${d[0]}</b><div class="small muted">${d[1]}</div></div><button class="btn ghost" type="button" data-act="demo" data-email="${d[0]}">${L("Use", "გამოყენება")}</button></div>`).join("")}</div></section>`;
}
function signup(role) {
  const st = role !== "employer";
  return `<section class="wrap band narrow"><form class="form" data-form="signup"><input type="hidden" name="role" value="${st ? "student" : "employer"}">
    <div class="filters" style="margin:0"><a class="tg ${st ? "on" : ""}" href="#signup">${L("Student", "მოსწავლე")}</a><a class="tg ${st ? "" : "on"}" href="#signup-e">${L("Employer", "დამსაქმებელი")}</a></div>
    <h2>${st ? L("Create a student account", "მოსწავლის ანგარიშის შექმნა") : L("Create an employer account", "დამსაქმებლის ანგარიშის შექმნა")}</h2>
    <label>${L("Full name", "სახელი და გვარი")}<input name="name" required maxlength="80" autocomplete="name"></label>
    ${st ? `<label>${L("School or university", "სკოლა ან უნივერსიტეტი")}<input name="school" maxlength="120"></label>
    <label>${L("Grade or year", "კლასი ან კურსი")}<select name="grade">${["8", "9", "10", "11", "12"].map(g => `<option value="${g}">${g} ${L("grade", "კლასი")}</option>`).join("")}<option value="uni">${L("University", "უნივერსიტეტი")}</option></select></label>`
    : `<label>${L("Company", "კომპანია")}<input name="company" required maxlength="80"></label><label>${L("Your role", "შენი პოზიცია")}<input name="title" maxlength="80"></label>`}
    <label>${L("City", "ქალაქი")}<input name="city" maxlength="60" value="${L("Kutaisi", "ქუთაისი")}"></label>
    <label>${L("Email", "ელფოსტა")}<input name="email" type="email" required autocomplete="email"></label>
    <label>${L("Password (at least 6 characters)", "პაროლი (მინიმუმ 6 სიმბოლო)")}<input name="password" type="password" minlength="6" required autocomplete="new-password"></label>
    <p class="warn" id="msg"></p><div><button class="btn">${L("Create account", "ანგარიშის შექმნა")}</button> <a href="#login" style="margin-left:10px">${L("I already have one", "უკვე მაქვს ანგარიში")}</a></div></form></section>`;
}
async function verify(id) {
  let res = "";
  if (id) {
    try { const d = await api("verify/" + encodeURIComponent(id));
      if (d.badge) { const b = d.badge;
        res = `<div class="cert" style="max-width:560px">${seal}<div class="small muted">${L("Valid EduTech badge", "მოქმედი EduTech ბეჯი")}</div><h3>${esc(topicName(b.topic))}</h3>
          <p style="margin:6px 0">${L("Earned by", "მოიპოვა")} <a href="#p-${esc(b.student_id)}"><b>${esc(b.student)}</b></a></p>
          <div class="small">${L("Score", "ქულა")} ${b.score} · ${esc(tr(b.level))} · ${L("proctored exam", "ზედამხედველობით ჩატარებული გამოცდა")}</div><div class="id">ID ${esc(b.id)} · ${day(b.created)} · <a href="#r-${esc(b.exam_id)}">${L("Full report", "სრული ანგარიში")}</a></div></div>`; }
      else { const c = d.cert; res = `<div class="cert" style="max-width:560px">${seal}<div class="small muted">${L("Valid practice certificate (old format)", "მოქმედი სავარჯიშო სერტიფიკატი (ძველი ფორმატი)")}</div><h3>${esc(tr(c.title))}</h3><p>${esc(c.student)} · ${c.score}%</p><div class="id">ID ${esc(c.id)}</div></div>`; }
    } catch (e) { res = `<p class="warn">${e.status === 404 ? L("There is no badge with this ID.", "ამ ID-ით ბეჯი არ არსებობს.") : errText(e)}</p>`; }
  }
  return `<section class="wrap band narrow"><h1>${L("Verify a badge", "ბეჯის გადამოწმება")}</h1>
    <p class="muted">${L("Type the ID shown on the badge, for example ET-W3B8LK.", "შეიყვანე ბეჯზე მითითებული ID, მაგალითად ET-W3B8LK.")}</p>
    <form class="form" data-form="verify" style="margin-bottom:22px"><label>ID<input name="id" required value="${esc(id || "")}" placeholder="ET-XXXXXX"></label><div><button class="btn">${L("Check", "შემოწმება")}</button></div></form>${res}</section>`;
}
const gradeTxt = g => g === "uni" ? L("University", "უნივერსიტეტი") : esc(g) + " " + L("grade", "კლასი");
function proHead(u, right) {
  return `<div class="pro"><div class="av big">${init(u.name)}</div><div><h1>${esc(u.name)}</h1><div class="meta">${u.school ? `<span class="chip">${esc(u.school)}</span>` : ""}${u.grade ? `<span class="chip">${gradeTxt(u.grade)}</span>` : ""}${u.city ? `<span class="chip">${esc(u.city)}</span>` : ""}</div>${u.bio ? `<p style="margin:10px 0 0">${esc(u.bio)}</p>` : ""}</div><div class="noprint" style="display:grid;gap:8px">${right || ""}</div></div>`;
}
async function publicProfile(id) {
  let d;
  try { d = await api("public/" + encodeURIComponent(id)); } catch (e) { return `<section class="wrap band"><p class="warn">${L("This profile does not exist.", "ეს პროფილი არ არსებობს.")}</p></section>`; }
  const mine = me && me.id === d.user.id;
  return `<section class="wrap band">${proHead(d.user, mine ? `<a class="btn open" href="#me">${L("My profile", "ჩემი პროფილი")}</a>` : me && me.role === "employer" ? `<a class="btn open" href="#talent">${L("Students", "მოსწავლეები")}</a>` : "")}
    <div class="sec" style="margin-top:26px"><h2>${L("Certified badges", "სერტიფიცირებული ბეჯები")} <span>${d.badges.length}</span></h2>
    <p class="small muted">${L("Each badge comes from a timed EduTech exam with a new task, an AI interview and AI proctoring of camera and screen. Click a badge for the report.", "თითოეული ბეჯი EduTech-ის დროში შეზღუდული გამოცდიდანაა: ახალი დავალება, AI ინტერვიუ და კამერისა და ეკრანის AI ზედამხედველობა. დააჭირე ბეჯს ანგარიშის სანახავად.")}</p>
    <div class="certs">${d.badges.map(badgeCard).join("") || `<p class="muted">${L("No badges yet.", "ბეჯები ჯერ არ არის.")}</p>`}</div></div></section>`;
}
async function reportPage(id) {
  let x;
  try { x = (await api("report/" + encodeURIComponent(id))).exam; } catch (e) { return `<section class="wrap band"><p class="warn">${L("This report is not public.", "ეს ანგარიში საჯარო არ არის.")}</p></section>`; }
  const r = x.result || {}, task = x.task || { crit: [] };
  return `<section class="wrap band"><div class="from"><div class="av">${init(x.student)}</div><div><div class="small muted">${L("Certified exam report", "სერტიფიცირებული გამოცდის ანგარიში")}</div><h1 style="margin:0">${esc(x.student)}</h1><div class="small muted">${esc(x.school)} · <a href="#p-${esc(x.student_id)}">${L("Profile", "პროფილი")}</a></div></div></div>
    <div class="two" style="margin-top:18px"><div>
      <h2>${esc(topicName(x.topic))}</h2><div class="meta">${r.test ? `<span class="chip s-fix">${L("Test mode", "სატესტო რეჟიმი")}</span>` : ""}${integ(r.integrity)}${x.badge ? `<span class="chip">ID ${esc(x.badge)}</span>` : ""}<span class="chip">${day(x.created)}</span></div>
      ${r.summary ? `<p class="lead" style="margin-top:14px">${esc(r.summary)}</p>` : ""}
      <h3>${L("Exam task", "გამოცდის დავალება")}</h3><p><b>${esc(task.title)}</b> · ${esc(task.company)}</p>${(task.context || []).map(p => `<p class="small">${esc(p)}</p>`).join("")}
      ${x.ans ? `<h3>${L("The candidate's work", "კანდიდატის ნამუშევარი")}</h3><pre class="pre res ${task.code ? "code" : ""}">${esc(x.ans.work)}</pre><p class="pre small">${esc(x.ans.notes)}</p>` : ""}
      ${x.chat ? `<h3>${L("Interview", "ინტერვიუ")}</h3>${chatHtml(x.chat, x.chat.length)}` : ""}
      ${r.flags && r.flags.length ? `<h3>${L("Proctoring notes", "ზედამხედველობის შენიშვნები")}</h3><ul class="small">${r.flags.map(f => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
      ${!x.ans ? `<p class="small muted">${L("Employers who log in see the full work, the interview and the proctoring notes.", "შესულ დამსაქმებლებს სრული ნამუშევარი, ინტერვიუ და ზედამხედველობის შენიშვნები უჩანთ.")}</p>` : ""}
    </div><aside class="side"><div class="brief"><div class="lvl">${esc(tr(r.level || x.level || ""))}</div><div class="score">${x.score ?? "-"}</div><p class="small muted" style="margin-top:0">${L("out of 100", "100-დან")}</p>
      ${r.scores ? bars(task.crit.map((c, i) => [c[0], r.scores[i], 5]).concat([[L("Interview", "ინტერვიუ"), r.interview, 10]])) : ""}
      ${r.strengths && r.strengths.length ? `<h3>${L("Strengths", "ძლიერი მხარეები")}</h3><ul class="small">${r.strengths.map(s => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
      ${r.improve && r.improve.length ? `<h3>${L("To improve", "გასაუმჯობესებელი")}</h3><ul class="small">${r.improve.map(s => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
      ${me && me.role === "employer" ? `<div style="margin-top:14px">${inviteForm(x.student_id, x.student)}</div>` : ""}</div></aside></div></section>`;
}

/* ---------- 5. Learn: lessons with the AI Teacher ---------- */
let teachErr = "";
async function learn(topicId, unit) {
  const t = TOP(topicId);
  if (!t || !me || me.role !== "student") return topicPage(topicId);
  unit = Math.max(0, Math.min(t.units.length - 1, +unit || 0));
  const list = (await api("learn?topic=" + encodeURIComponent(t.id))).lessons;
  let lesson = null, err = teachErr;
  try { lesson = (await api("learn", { method: "POST", body: { topic: t.id, unit, lang } })).lesson; } catch (e) { lesson = e.data && e.data.lesson; err = errText(e); }
  const done = i => (list.find(l => l.unit === i) || {}).status === "done" || (i === unit && lesson && lesson.status === "done");
  const waiting = lesson && lesson.msgs.length && lesson.msgs[lesson.msgs.length - 1].r === "s";
  return `<section class="wrap band"><a href="#t-${esc(t.id)}" class="small">← ${esc(tr(t.title))}</a>
    <div class="learn"><aside><h3 style="margin-top:12px">${L("Units", "ნაწილები")}</h3><ol class="units">${t.units.map((u, i) => `<li class="${done(i) ? "ok" : ""} ${i === unit ? "cur" : ""}"><a href="#learn-${esc(t.id)}-${i}">${esc(tr(u.t))}</a>${done(i) ? " ✓" : ""}</li>`).join("")}</ol>
      <p class="small muted">${L("Ready for real work?", "მზად ხარ ნამდვილი სამუშაოსთვის?")} <a href="#task-${esc(t.practice[0])}">${L("Practise", "ივარჯიშე")}</a></p></aside>
    <div><div class="small muted">${esc(tr(t.title))} · ${L("Unit", "ნაწილი")} ${unit + 1}/${t.units.length}</div><h1 style="margin:0 0 6px">${esc(tr(t.units[unit].t))}</h1>
      <div class="chat lesson" id="lchat">${lessonHtml(lesson)}</div>
      ${lesson && lesson.status === "done" ? `<div class="brief done-box"><b>${L("Unit complete!", "ნაწილი დასრულებულია!")}</b> ${unit + 1 < t.units.length ? `<a class="btn hib" href="#learn-${esc(t.id)}-${unit + 1}">${L("Next unit", "შემდეგი ნაწილი")} →</a>` : `<a class="btn hib" href="#task-${esc(t.practice[0])}">${L("Try a real task", "სცადე ნამდვილი დავალება")} →</a>`}</div>` : ""}
      <p class="warn" id="msg">${err}</p>
      ${lesson ? `<form class="form talk" data-form="teach" data-id="${esc(lesson.id)}"><textarea name="text" rows="3" maxlength="4000" placeholder="${L("Type your answer or a question… (Enter sends, Shift+Enter for a new line)", "დაწერე პასუხი ან კითხვა… (Enter აგზავნის, Shift+Enter ახალი ხაზია)")}"></textarea>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn">${L("Send", "გაგზავნა")}</button>${err && waiting ? `<button type="button" class="btn ghost" data-act="reteach" data-id="${esc(lesson.id)}">${L("Ask the teacher again", "მასწავლებელს თავიდან ჰკითხე")}</button>` : ""}</div></form>`
        : `<button class="btn" data-act="reload">${L("Try again", "თავიდან ცდა")}</button>`}
    </div></div></section>`;
}
function lessonHtml(l) {
  if (!l) return "";
  return l.msgs.map(m => m.r === "t" ? `<div class="msg m">${ai()}<div><div class="small muted">${L("AI Teacher", "AI მასწავლებელი")}</div><div class="md">${md(m.c)}</div></div></div>`
    : `<div class="msg s"><div><p class="pre">${esc(m.c)}</p></div></div>`).join("");
}

/* ---------- 6. Practice (private) ---------- */
let mgrErr = "";
const dKey = t => `et-d-${me ? me.id : "x"}-${t}`;
async function task(id) {
  const t = T(id);
  if (!t) return `<section class="wrap band"><p class="warn">${L("This task does not exist.", "ეს დავალება არ არსებობს.")}</p></section>`;
  const topic = DATA.topics.find(x => x.practice.includes(t.id));
  let sub = null;
  if (me && me.role === "student") { const s = (await api("subs")).subs.find(x => x.task_id === id); if (s) sub = (await api("subs/" + s.id)).sub; }
  const res = t.res ? `<div class="brief" style="margin-top:18px"><h3>${esc(tr(t.res.title))}</h3>
    ${t.res.kind === "file" ? `<button class="btn" data-act="download" data-id="${esc(t.id)}">${L("Download", "ჩამოტვირთვა")} ${esc(t.res.name)}</button><pre class="pre res code">${esc(t.res.body.split("\n").slice(0, 6).join("\n"))}\n…</pre>` : `<pre class="pre res ${t.code ? "code" : ""}">${esc(tr(t.res.body))}</pre>`}</div>` : "";
  return `<section class="wrap band">${topic ? `<a href="#t-${esc(topic.id)}" class="small">← ${esc(tr(topic.title))}</a>` : ""}
    <div class="two" style="margin-top:12px"><div>
      <div class="from"><div class="av">${init(tr(t.co))}</div><div><b>${esc(tr(t.co))}</b><div class="small muted">${L("Practice task", "სავარჯიშო დავალება")} · ${level(t.lvl)} · ${clock} ${hours(t.min)}</div></div></div>
      <h1>${esc(tr(t.title))}</h1>${t.ctx.map(p => `<p>${esc(tr(p))}</p>`).join("")}
      <h3>${L("What to hand in", "რა უნდა ჩააბარო")}</h3><ul>${t.deliver.map(x => `<li>${esc(tr(x))}</li>`).join("")}</ul>
      <h3>${L("Steps", "ნაბიჯები")}</h3><ol>${t.steps.map(x => `<li>${esc(tr(x))}</li>`).join("")}</ol>${res}
      <div id="work" style="margin-top:30px">${workArea(t, sub)}</div></div>
    <aside class="side"><div class="brief"><h3>${L("How the AI Employer scores it", "როგორ აფასებს AI დამსაქმებელი")}</h3>
      ${t.crit.map(c => `<div class="check"><span class="box">✓</span><div><b>${esc(tr(c[0]))}</b><div class="small muted">${esc(tr(c[1]))}</div></div></div>`).join("")}
      <p class="small muted" style="margin-bottom:0">${L("Practice is private. Only a certified exam is published on your profile.", "ვარჯიში პირადია. პროფილზე მხოლოდ სერტიფიცირებული გამოცდა ქვეყნდება.")}</p></div></aside></div></section>`;
}
function workArea(t, sub) {
  if (!me) return `<div class="brief"><p>${L("Log in as a student to hand in your work.", "ნამუშევრის ჩასაბარებლად შედი როგორც მოსწავლე.")}</p><a class="btn" href="#login">${L("Log in", "შესვლა")}</a></div>`;
  if (me.role !== "student") return `<div class="brief"><p>${L("Practice is private to each student.", "ვარჯიში თითოეული მოსწავლისთვის პირადია.")}</p></div>`;
  if (!sub) return form(t, null);
  const v = sub.data.versions[sub.data.versions.length - 1], tries = sub.data.versions.length;
  if (sub.status === "interview") {
    const open = v.chat.length && !v.chat[v.chat.length - 1].a;
    return `<div class="brief"><h2>${L("Interview with the AI Employer", "ინტერვიუ AI დამსაქმებელთან")}</h2>
      <p class="small muted">${L("Answer in your own words. Pasting is turned off here.", "უპასუხე საკუთარი სიტყვებით. ჩასმა აქ გამორთულია.")}</p>
      ${chatHtml(v.chat, 3, !open && !mgrErr)}
      ${open ? `<form class="form" data-form="answer" data-sub="${esc(sub.id)}"><label>${L("Your answer", "შენი პასუხი")}<textarea name="a" rows="4" required maxlength="3000" data-nopaste></textarea></label><p class="warn" id="msg"></p><div><button class="btn">${L("Send answer", "პასუხის გაგზავნა")}</button></div></form>`
      : mgrErr ? `<p class="warn">${mgrErr}</p><button class="btn" data-act="next">${L("Try again", "თავიდან ცდა")}</button>` : `<p class="wait">${v.chat.length >= 3 ? L("The AI Employer is scoring your work…", "AI დამსაქმებელი აფასებს შენს ნამუშევარს…") : L("The AI Employer is reading your work…", "AI დამსაქმებელი კითხულობს შენს ნამუშევარს…")}</p>`}</div>`;
  }
  const r = v.review, topic = DATA.topics.find(x => x.practice.includes(t.id));
  const out = `<div class="brief result ${sub.status}"><div style="display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;align-items:flex-start">
    <div><div class="meta">${chip(sub.status)}${und(r.understanding)}</div><h2 style="margin-top:10px">${sub.status === "accepted" ? L("Passed. Well done!", "გავლილია. ყოჩაღ!") : L("Not there yet", "ჯერ არა")}</h2></div><div class="score">${r.score}%</div></div>
    ${bars(t.crit.map((c, i) => [tr(c[0]), r.scores[i], 5]))}<h3 style="margin-top:14px">${L("Feedback from the AI Employer", "AI დამსაქმებლის უკუკავშირი")}</h3><p class="q">${esc(r.fb)}</p>
    ${sub.status === "accepted" && topic ? `<p class="small">${L("Ready to make it official?", "მზად ხარ ოფიციალურად დაადასტურო?")} <a href="#exam-${esc(topic.id)}">${L("Take the certified exam", "ჩააბარე სერტიფიცირებული გამოცდა")}</a></p>` : ""}
    <details><summary>${L("Show the interview and your work", "ინტერვიუს და ნამუშევრის ნახვა")}</summary>${chatHtml(v.chat, 3)}${answersHtml(t, v)}</details></div>`;
  if (sub.status === "changes") return out + (tries < 4 ? `<div style="margin-top:22px">${form(t, v)}</div>` : `<p class="warn">${L(ERR.max_tries[0], ERR.max_tries[1])}</p>`);
  return out;
}
function chatHtml(chat, total, live) {
  return `<div class="chat">${chat.map((c, i) => `<div class="msg m">${ai()}<div><div class="small muted">${L("Question", "კითხვა")} ${i + 1}/${total}</div><p>${esc(c.q)}</p></div></div>
  ${c.a ? `<div class="msg s"><div><p>${esc(c.a)}</p><div class="small muted">${c.sec ? c.sec + L(" s to answer", " წმ პასუხზე") : ""}${c.pastes ? " · " + c.pastes + L(" paste attempts blocked", " ჩასმის მცდელობა დაიბლოკა") : ""}</div></div></div>` : ""}`).join("")}
  ${live ? `<div class="msg m">${ai()}<div><p class="typing"><i></i><i></i><i></i></p></div></div>` : ""}</div>`;
}
function answersHtml(t, v) {
  return t.q.map(q => { const a = v.ans[q.k] || "", u = q.t === "url" ? safeUrl(a) : "";
    return `<div class="ans"><div class="small muted">${esc(tr(q.label))}</div>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>` : `<pre class="pre ${q.t === "code" ? "res code" : ""}" style="margin:2px 0 0">${esc(a) || "-"}</pre>`}</div>`; }).join("")
    + (v.file ? `<div class="ans"><div class="small muted">${L("Attached file", "მიმაგრებული ფაილი")}</div><button class="link" data-act="file" data-id="${esc(v.file.id)}">${esc(v.file.name)}</button></div>` : "");
}
function form(t, prev) {
  const d = load(dKey(t.id), null) || { ans: prev ? Object.assign({}, prev.ans) : {} };
  const inp = q => { const v = esc(d.ans[q.k] || ""), n = `name="${esc(q.k)}" ${q.req ? "required" : ""} data-q`;
    if (q.t === "code") return `<textarea ${n} rows="12" class="code" spellcheck="false" maxlength="12000">${v}</textarea>`;
    if (q.t === "long") return `<textarea ${n} rows="6" maxlength="8000">${v}</textarea>`;
    if (q.t === "url") return `<input ${n} type="url" placeholder="https://" value="${v}">`;
    if (q.t === "num") return `<input ${n} inputmode="decimal" value="${v}">`;
    return `<input ${n} value="${v}" maxlength="300">`; };
  return `<form class="form brief" data-form="submit" data-task="${esc(t.id)}"><h2>${prev ? L("Improve and hand in again", "გააუმჯობესე და ხელახლა ჩააბარე") : L("Your work", "შენი ნამუშევარი")}</h2>
    <p class="small muted" style="margin:0">${L("Your draft saves itself on this computer. Time and typing are recorded and shown to the AI Employer.", "მონახაზი ამ კომპიუტერზე თავისით ინახება. დრო და კრეფა ფიქსირდება და AI დამსაქმებელს ეჩვენება.")}</p>
    ${t.q.map(q => `<label>${esc(tr(q.label))}${q.req ? "" : ` <span class="muted small">(${L("optional", "არასავალდებულო")})</span>`}${inp(q)}</label>`).join("")}
    <label>${L("Screenshot or PDF", "სქრინშოტი ან PDF")} <span class="muted small">(${L("optional, up to 700 KB", "არასავალდებულო, 700 KB-მდე")})</span><input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" data-act="attach"></label>
    <p class="small" id="filemsg">${d.file ? `${L("Attached:", "მიმაგრებულია:")} ${esc(d.file.name)} <button type="button" class="link" data-act="unattach">${L("Remove", "წაშლა")}</button>` : ""}</p>
    <p class="warn" id="msg"></p><div><button class="btn hib">${L("Hand in and start the interview", "ჩაბარება და ინტერვიუს დაწყება")}</button></div></form>`;
}

/* ---------- 7. My profile ---------- */
async function mine() {
  await loadMe();
  if (!me) return login();
  if (me.role === "employer") return company();
  await loadProgress();
  const inv = extra.invites || [], link = location.origin + location.pathname + "#p-" + me.id;
  return `<section class="wrap band">${proHead(me, `<a class="btn open" href="#p-${esc(me.id)}">${L("Public profile", "საჯარო პროფილი")}</a><a class="btn ghost" style="color:inherit;border-color:currentColor" href="#edit">${L("Edit profile", "პროფილის რედაქტირება")}</a>`)}
    <div class="stats" style="grid-template-columns:repeat(4,minmax(0,1fr))"><div class="stat"><b>${prog.badges.length}</b>${L("badges", "ბეჯი")}</div><div class="stat"><b>${prog.lessons.filter(l => l.status === "done").length}</b>${L("lessons finished", "დასრულებული გაკვეთილი")}</div>
      <div class="stat"><b>${prog.subs.filter(s => s.status === "accepted").length}</b>${L("practice tasks passed", "გავლილი ვარჯიში")}</div><div class="stat"><b>${inv.length}</b>${L("employer invites", "მოწვევა")}</div></div>
    <div class="brief share"><b>${L("Share your profile with an employer", "გაუზიარე პროფილი დამსაქმებელს")}</b><div class="small muted">${L("It shows only your certified badges.", "ის მხოლოდ შენს სერტიფიცირებულ ბეჯებს აჩვენებს.")}</div>
      <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><input readonly value="${esc(link)}" id="sharelink" style="flex:1;min-width:220px"><button class="btn" data-act="copy">${L("Copy link", "ბმულის კოპირება")}</button></div><p class="small" id="copymsg"></p></div>
    <div class="sec" style="margin-top:26px"><h2>${L("Certified badges", "სერტიფიცირებული ბეჯები")} <span>${L("public", "საჯარო")}</span></h2><div class="certs">${prog.badges.map(badgeCard).join("") || `<p class="muted">${L("Pass a certified exam to earn your first badge.", "გაიარე სერტიფიცირებული გამოცდა და მიიღე პირველი ბეჯი.")}</p>`}</div></div>
    <div class="cols"><div>
      <div class="sec"><h2>${L("Exams", "გამოცდები")}</h2>${prog.exams.length ? `<div class="list">${prog.exams.map(x => `<a class="entry row" href="#x-${esc(x.id)}"><div><b>${esc(topicName(x.topic))}</b><div class="small muted">${day(x.created)}</div></div><div class="meta">${chip(x.status)}${x.score != null ? `<b>${x.score}</b>` : ""}</div></a>`).join("")}</div>` : `<p class="muted small">${L("No exams yet.", "გამოცდები ჯერ არ არის.")}</p>`}</div>
      <div class="sec"><h2>${L("Practice", "ვარჯიში")} <span>${L("private", "პირადი")}</span></h2>${prog.subs.filter(s => T(s.task_id)).length ? `<div class="list">${prog.subs.filter(s => T(s.task_id)).map(s => { const t = T(s.task_id);
        return `<a class="entry row" href="#task-${esc(s.task_id)}"><div><b>${esc(tr(t.title))}</b><div class="small muted">${when(s.updated)}</div></div><div class="meta">${chip(s.status)}${s.score != null ? `<b>${s.score}%</b>` : ""}</div></a>`; }).join("")}</div>` : `<p class="muted small">${L("No practice yet.", "ვარჯიში ჯერ არ არის.")}</p>`}</div></div>
    <div class="sec"><h2>${L("Employer invites", "დამსაქმებლის მოწვევები")}</h2>${inv.length ? inv.map(i => `<a class="feed" href="#m-${esc(i.id)}" style="text-decoration:none;color:inherit"><div class="av s">${init(i.co || i.by)}</div><div><b>${esc(i.co || i.by)}</b> <span class="small muted">${esc(i.by)} · ${when(i.at)}</span><p style="margin:4px 0 0">${esc(i.msg)}</p><span class="small">${L("Open the conversation and reply →", "გახსენი მიმოწერა და უპასუხე →")}</span></div></a>`).join("") : `<p class="muted small">${L("No invites yet. Employers see your badges and can invite you.", "მოწვევები ჯერ არ არის. დამსაქმებლები შენს ბეჯებს ხედავენ და შეუძლიათ მოგიწვიონ.")}</p>`}
      <div style="margin-top:20px"><button class="link" data-act="logout">${L("Log out", "გასვლა")}</button></div></div></div></section>`;
}
function edit() {
  if (!me) return login();
  const s = me.role === "student";
  return `<section class="wrap band narrow"><form class="form" data-form="edit"><h2>${L("Edit profile", "პროფილის რედაქტირება")}</h2>
    <label>${L("Full name", "სახელი და გვარი")}<input name="name" required maxlength="80" value="${esc(me.name)}"></label>
    ${s ? `<label>${L("School or university", "სკოლა ან უნივერსიტეტი")}<input name="school" maxlength="120" value="${esc(me.school)}"></label>
    <label>${L("Grade or year", "კლასი ან კურსი")}<select name="grade">${["8", "9", "10", "11", "12", "uni"].map(g => `<option value="${g}" ${me.grade === g ? "selected" : ""}>${gradeTxt(g)}</option>`).join("")}</select></label>`
    : `<label>${L("Company", "კომპანია")}<input name="company" required maxlength="80" value="${esc(me.company)}"></label><label>${L("Your role", "შენი პოზიცია")}<input name="title" maxlength="80" value="${esc(me.title)}"></label>`}
    <label>${L("City", "ქალაქი")}<input name="city" maxlength="60" value="${esc(me.city)}"></label>
    <label>${s ? L("About you", "შენ შესახებ") : L("About the company", "კომპანიის შესახებ")}<textarea name="bio" rows="3" maxlength="600">${esc(me.bio)}</textarea></label>
    <p class="warn" id="msg"></p><div><button class="btn">${L("Save", "შენახვა")}</button> <a href="#me" style="margin-left:10px">${L("Cancel", "გაუქმება")}</a></div></form></section>`;
}

/* ---------- 8. Employers ---------- */
const inviteForm = (id, name) => `<form class="form" data-form="invite" data-student="${esc(id)}"><h3>${L("Invite", "მოწვევა")} ${esc(name)}</h3>
  <textarea name="msg" rows="3" maxlength="1000" required>${esc(L(`Hi! We saw your EduTech badge. Could you come to ${me.company} next week for a 30-minute chat?`, `გამარჯობა! EduTech-ზე შენი ბეჯი ვნახეთ. შეგიძლია მომავალ კვირას 30 წუთით მოხვიდე ${me.company}-ში გასაუბრებაზე?`))}</textarea>
  <p class="warn" id="msg-${esc(id)}"></p><div><button class="btn">${L("Send invite", "მოწვევის გაგზავნა")}</button></div></form>`;
async function talent() {
  if (!me || me.role !== "employer") return login();
  const st = (await api("students")).students;
  return `<section class="wrap band"><h1>${L("Verified talent", "დადასტურებული ტალანტი")}</h1><p class="lead">${L("Every badge comes from a proctored exam: a new task, an AI interview and camera and screen checks. Open a badge to read the full report.", "ყველა ბეჯი ზედამხედველობით ჩატარებული გამოცდიდანაა: ახალი დავალება, AI ინტერვიუ და კამერისა და ეკრანის შემოწმება. გახსენი ბეჯი სრული ანგარიშის სანახავად.")}</p>
    <div class="grid">${st.map(s => `<article class="card"><div class="from" style="margin:0"><div class="av">${init(s.name)}</div><div><h3 style="margin:0">${esc(s.name)}</h3><div class="small muted">${esc(s.school)}${s.city ? " · " + esc(s.city) : ""}</div></div></div>
      ${s.bio ? `<p class="small" style="margin:0">${esc(s.bio)}</p>` : ""}
      <div class="meta">${s.badges.map(b => `<a class="chip lvlchip" href="#r-${esc(b.exam_id)}">${esc(topicName(b.topic).split(":")[0])} · ${esc(tr(b.level))} ${b.score}</a>`).join("") || `<span class="chip">${L("No badges yet", "ბეჯი ჯერ არ აქვს")}</span>`}${s.invited ? `<span class="chip s-ok">${L("Invited", "მოწვეულია")}</span>` : ""}</div>
      <div class="foot"><a href="#p-${esc(s.id)}">${L("Profile", "პროფილი")}</a>${s.invited ? "" : `<button class="btn ghost" data-act="invite" data-id="${esc(s.id)}" data-name="${esc(s.name)}">${L("Invite", "მოწვევა")}</button>`}</div><div id="inv-${esc(s.id)}"></div></article>`).join("")}</div></section>`;
}
function company() {
  return `<section class="wrap band"><div class="pro"><div class="av big">${init(me.company)}</div><div><h1>${esc(me.company)}</h1><div class="meta"><span class="chip">${esc(me.name)}${me.title ? ", " + esc(me.title) : ""}</span>${me.city ? `<span class="chip">${esc(me.city)}</span>` : ""}</div></div>
    <div class="noprint" style="display:grid;gap:8px"><a class="btn open" href="#talent">${L("Students", "მოსწავლეები")}</a><a class="btn ghost" style="color:inherit;border-color:currentColor" href="#edit">${L("Edit", "რედაქტირება")}</a></div></div>
    <div class="stats" style="grid-template-columns:repeat(2,minmax(0,1fr));max-width:520px"><div class="stat"><b>${extra.invited || 0}</b>${L("invites sent", "გაგზავნილი მოწვევა")}</div></div>
    <button class="link" data-act="logout">${L("Log out", "გასვლა")}</button></section>`;
}

/* Messages: each employer invite is a conversation the student can answer */
async function inbox() {
  if (!me) return login();
  const ts = (await api("threads")).threads, emp = me.role === "employer";
  return `<section class="wrap band narrow"><h1>${L("Messages", "შეტყობინებები")}</h1>
    <p class="muted">${emp ? L("Conversations with students you invited.", "მიმოწერა მოსწავლეებთან, რომლებიც მოიწვიე.") : L("Messages from employers who saw your badges. Reply to agree on an interview.", "შეტყობინებები დამსაქმებლებისგან, რომლებმაც შენი ბეჯები ნახეს. უპასუხე და შეთანხმდით გასაუბრებაზე.")}</p>
    ${ts.length ? `<div class="list">${ts.map(t => { const who = emp ? t.student.name : (t.employer.company || t.employer.name);
      return `<a class="entry row" href="#m-${esc(t.id)}"><div class="from" style="margin:0"><div class="av s">${init(who)}</div><div><b>${esc(who)}</b>${emp ? "" : ` <span class="small muted">${esc(t.employer.name)}</span>`}<div class="small muted">${t.last.mine ? L("You: ", "შენ: ") : ""}${esc(t.last.body)}</div></div></div>
      <div class="meta"><span class="small muted">${when(t.last.at)}</span>${t.unread ? `<span class="count">${t.unread}</span>` : ""}</div></a>`; }).join("")}</div>`
      : `<p class="muted">${emp ? L("No conversations yet. Invite a student from the Students page.", "მიმოწერა ჯერ არ არის. მოიწვიე მოსწავლე მოსწავლეების გვერდიდან.") : L("No messages yet. Earn a badge so employers can find you.", "შეტყობინებები ჯერ არ არის. მოიპოვე ბეჯი, რომ დამსაქმებლებმა გიპოვონ.")}</p>`}</section>`;
}
function threadMsgs(t) {
  return t.messages.map(m => `<div class="msg ${m.sender_id === me.id ? "s" : "m"}">${m.sender_id === me.id ? "" : `<div class="av s">${init(m.sender_id === t.employer.id ? (t.employer.company || t.employer.name) : t.student.name)}</div>`}<div><p class="pre">${esc(m.body)}</p><div class="small muted">${when(m.created)}</div></div></div>`).join("");
}
async function thread(id) {
  if (!me) return login();
  let t;
  try { t = (await api("threads/" + encodeURIComponent(id))).thread; } catch (e) { return `<section class="wrap band"><p class="warn">${L("This conversation does not exist.", "ეს მიმოწერა არ არსებობს.")}</p></section>`; }
  const emp = me.role === "employer", other = emp ? t.student.name : (t.employer.company || t.employer.name);
  setTimeout(() => poll(true), 300);
  return `<section class="wrap band narrow"><a href="#inbox" class="small">← ${L("Messages", "შეტყობინებები")}</a>
    <div class="from" style="margin-top:12px"><div class="av">${init(other)}</div><div><h1 style="margin:0">${esc(other)}</h1><div class="small muted">${emp ? `<a href="#p-${esc(t.student.id)}">${L("Profile and badges", "პროფილი და ბეჯები")}</a>` : esc(t.employer.name)}</div></div></div>
    <div class="chat" id="tmsgs">${threadMsgs(t)}</div>
    <form class="form talk" data-form="msg" data-id="${esc(t.id)}"><textarea name="body" rows="3" maxlength="2000" placeholder="${L("Write a message… (Enter sends, Shift+Enter for a new line)", "დაწერე შეტყობინება… (Enter აგზავნის, Shift+Enter ახალი ხაზია)")}"></textarea>
      <p class="warn" id="msg"></p><div><button class="btn">${L("Send", "გაგზავნა")}</button></div></form>
    ${emp ? "" : `<p class="small muted">${L("Keep the conversation on EduTech. Never share passwords, and tell a parent or teacher before meeting anyone.", "მიმოწერა EduTech-ზე გააგრძელე. პაროლი არასდროს გაუზიარო და ვინმესთან შეხვედრამდე მშობელს ან მასწავლებელს უთხარი.")}</p>`}</section>`;
}
async function refreshThread(id) {
  const box = document.getElementById("tmsgs"); if (!box) return;
  try { const t = (await api("threads/" + encodeURIComponent(id))).thread; box.innerHTML = threadMsgs(t); if (box.lastElementChild) box.lastElementChild.scrollIntoView({ block: "nearest" }); } catch (e) {}
}

/* ---------- 9. Header, routing, live refresh, events ---------- */
let rseq = 0, sig = "", unread = 0;
const msgLabel = () => L("Messages", "შეტყობინებები") + (unread ? ` <span class="count">${unread}</span>` : "");
function header() {
  document.documentElement.lang = lang; document.documentElement.dataset.theme = theme;
  const h = location.hash.slice(1) || "home", on = (...ks) => ks.some(k => h === k || h.startsWith(k + "-")) ? "on" : "";
  const links = !me ? [["home", L("Subjects", "საგნები"), on("home", "s", "t")], ["verify", L("Verify", "გადამოწმება"), on("verify")]]
    : me.role === "student" ? [["home", L("Learn", "სწავლა"), on("home", "s", "t", "learn", "task", "exam")], ["inbox", msgLabel(), on("inbox", "m")], ["me", L("My profile", "ჩემი პროფილი"), on("me")], ["verify", L("Verify", "გადამოწმება"), on("verify")]]
    : [["talent", L("Students", "მოსწავლეები"), on("talent", "r", "p")], ["inbox", msgLabel(), on("inbox", "m")], ["verify", L("Verify", "გადამოწმება"), on("verify")]];
  $("#nav").innerHTML = links.map(([k, n, c]) => `<a href="#${k}" class="${c}">${n}</a>`).join("");
  $("#lang").textContent = lang === "ka" ? "EN" : "ქარ";
  $("#lang").setAttribute("aria-label", L("Switch to Georgian", "ინგლისურზე გადართვა"));
  $("#theme").innerHTML = theme === "dark" ? sun : moon;
  $("#theme").setAttribute("aria-label", L("Switch theme", "თემის შეცვლა"));
  $("#me").innerHTML = me ? `<span class="av s">${init(me.role === "employer" ? me.company : me.name)}</span><span>${esc(me.name.split(" ")[0])}</span>` : `<span>${L("Log in", "შესვლა")}</span>`;
  $("#me").href = me ? "#me" : "#login";
  $("#foot").innerHTML = `EduTech · TechSpark 2026 · ${L("Team EduTech, Kutaisi", "გუნდი EduTech, ქუთაისი")}`;
}
async function view(h) {
  if (h === "home") return home();
  if (h === "login") return me ? (location.hash = "#home", "") : login();
  if (h === "signup" || h === "signup-e") return signup(h === "signup-e" ? "employer" : "student");
  if (h.startsWith("s-")) return subject(h.slice(2));
  if (h.startsWith("t-")) return topicPage(h.slice(2));
  if (h.startsWith("learn-")) { const m = h.match(/^learn-([a-z]+)-?(\d*)$/) || []; return learn(m[1], m[2]); }
  if (h.startsWith("task-")) return task(h.slice(5));
  if (h.startsWith("exam-")) return examIntro(h.slice(5));
  if (h.startsWith("x-")) return examPage(h.slice(2));
  if (h.startsWith("r-")) return reportPage(h.slice(2));
  if (h === "me") return mine();
  if (h === "edit") return edit();
  if (h === "verify") return verify("");
  if (h.startsWith("verify-")) return verify(h.slice(7));
  if (h.startsWith("p-")) return publicProfile(h.slice(2));
  if (h === "talent") return talent();
  if (h === "inbox") return inbox();
  if (h.startsWith("m-")) return thread(h.slice(2));
  return home();
}
async function paint(keepScroll) {
  const h = location.hash.slice(1) || "home", seq = ++rseq, y = window.scrollY;
  let html;
  try { html = await view(h); } catch (e) { html = `<section class="wrap band"><p class="warn">${errText(e)}</p><button class="btn" data-act="reload">${L("Try again", "თავიდან ცდა")}</button></section>`; }
  if (seq !== rseq) return;
  app.innerHTML = html; header();
  window.scrollTo(0, keepScroll ? y : 0);
  wire(h);
}
function wire(h) {
  if (h.startsWith("task-") && !document.querySelector('[data-act="next"]') && document.querySelector(".typing") && me && me.role === "student") practiceNext();
  const f = document.querySelector('[data-form="submit"]'); if (f) trackForm(f);
  const a = document.querySelector("[data-nopaste]"); if (a) { a.dataset.start = Date.now(); a.dataset.pastes = 0; a.focus({ preventScroll: true }); }
  const lc = document.getElementById("lchat"); if (lc) { if (lc.lastElementChild) lc.lastElementChild.scrollIntoView({ block: "nearest" }); const ta = document.querySelector('[data-form="teach"] textarea'); if (ta) ta.focus({ preventScroll: true }); }
  if (h.startsWith("x-") && typeof examWire === "function") examWire();
  const tm = document.getElementById("tmsgs"); if (tm && tm.lastElementChild) { tm.lastElementChild.scrollIntoView({ block: "nearest" }); const ta = document.querySelector('[data-form="msg"] textarea'); if (ta) ta.focus({ preventScroll: true }); }
}
let pBusy = false;
async function practiceNext() {
  const h = location.hash.slice(1), t = h.slice(5);
  if (pBusy) return;
  const s = (await api("subs")).subs.find(x => x.task_id === t);
  if (!s || s.status !== "interview") return;
  pBusy = true; mgrErr = "";
  try { await api("subs/" + s.id + "/next", { method: "POST", body: {} }); } catch (e) { mgrErr = errText(e); }
  pBusy = false;
  if (location.hash.slice(1) === h) paint(true);
}
/* Work trace for practice: start time, typed and pasted characters, time away */
let tracking = null;
function trackForm(f) {
  const id = f.dataset.task, key = dKey(id), d = load(key, null) || { ans: {} };
  d.typed = d.typed || 0; d.pasted = d.pasted || 0; d.pastes = d.pastes || 0; d.away = d.away || 0;
  const save = () => store(key, d);
  tracking = { id, d, save };
  f.addEventListener("beforeinput", e => { if (!e.target.matches("[data-q]")) return; if (!d.start) d.start = Date.now(); if (e.inputType === "insertText" || e.inputType === "insertLineBreak") d.typed += (e.data || "\n").length; });
  f.addEventListener("paste", e => { if (!e.target.matches("[data-q]")) return; if (!d.start) d.start = Date.now(); d.pastes++; d.pasted += ((e.clipboardData && e.clipboardData.getData("text")) || "").length; save(); });
  f.addEventListener("input", e => { if (e.target.matches("[data-q]")) { d.ans[e.target.name] = e.target.value; save(); } });
}
document.addEventListener("visibilitychange", () => {
  if (!tracking || !document.querySelector('[data-form="submit"]')) return;
  const d = tracking.d;
  if (document.hidden) d.hid = Date.now(); else if (d.hid && d.start) { d.away += (Date.now() - d.hid) / 60000; d.hid = 0; tracking.save(); }
});
async function shrink(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return file;
  const img = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const b = await new Promise(r => c.toBlob(r, "image/jpeg", 0.82));
  return new File([b], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}
const b64 = file => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = no; r.readAsDataURL(file); });
const goHome = () => { location.hash = me.role === "employer" ? "#talent" : "#home"; };

const forms = {
  async login(d) { const r = await api("login", { method: "POST", body: d }); tok = r.token; store("et-token", tok); await loadMe(); goHome(); },
  async signup(d) { const r = await api("signup", { method: "POST", body: d }); tok = r.token; store("et-token", tok); await loadMe(); goHome(); },
  async edit(d) { await api("me", { method: "PUT", body: d }); await loadMe(); location.hash = "#me"; },
  async verify(d) { location.hash = "#verify-" + d.id.trim().toUpperCase(); },
  async teach(d, f) {
    const text = (d.text || "").trim(); if (!text) return;
    const chat = document.getElementById("lchat");
    chat.insertAdjacentHTML("beforeend", `<div class="msg s"><div><p class="pre">${esc(text)}</p></div></div><div class="msg m" id="tdots">${ai()}<div><p class="typing"><i></i><i></i><i></i></p></div></div>`);
    f.querySelector("textarea").value = ""; document.getElementById("tdots").scrollIntoView({ block: "nearest" });
    try { await api("learn/" + f.dataset.id + "/msg", { method: "POST", body: { text, lang } }); teachErr = ""; } catch (e) { teachErr = errText(e); }
    await paint(true); teachErr = "";
    const lc = document.getElementById("lchat"); if (lc && lc.lastElementChild) lc.lastElementChild.scrollIntoView({ block: "center" });
  },
  async submit(d, f) {
    const t = T(f.dataset.task), dr = (tracking && tracking.id === t.id) ? tracking.d : load(dKey(t.id), { ans: {} });
    for (const q of t.q) { const v = (d[q.k] || "").trim();
      if (q.req && !v) throw Object.assign(new Error(), { msg: L("Please fill in: ", "შეავსე: ") + tr(q.label) });
      if (q.t === "url" && v && !safeUrl(v)) throw Object.assign(new Error(), { msg: L("This link must start with https:// : ", "ბმული https://-ით უნდა იწყებოდეს: ") + tr(q.label) }); }
    const ans = {}; t.q.forEach(q => ans[q.k] = (d[q.k] || "").trim());
    const trace = { min: dr.start ? Math.max(1, Math.round((Date.now() - dr.start) / 60000)) : 1, typed: dr.typed || 0, pasted: dr.pasted || 0, pastes: dr.pastes || 0, away: Math.round(dr.away || 0) };
    await api("subs", { method: "POST", body: { task: t.id, ans, trace, file: dr.file || null, lang } });
    store(dKey(t.id), null); tracking = null; mgrErr = "";
    await paint(false); const w = document.getElementById("work"); if (w) w.scrollIntoView({ behavior: "smooth" });
  },
  async answer(d, f) {
    const a = f.querySelector("textarea"), sec = Math.round((Date.now() - +a.dataset.start) / 1000);
    f.querySelector("button").disabled = true; a.readOnly = true;
    say(L("The AI Employer is reading your answer…", "AI დამსაქმებელი კითხულობს შენს პასუხს…"));
    try { await api("subs/" + f.dataset.sub + "/answer", { method: "POST", body: { a: d.a, sec, pastes: +a.dataset.pastes || 0 } }); mgrErr = ""; }
    catch (e) { if (e.data && e.data.sub) mgrErr = errText(e); else { f.querySelector("button").disabled = false; a.readOnly = false; throw e; } }
    await paint(true);
  },
  async invite(d, f) { const r = await api("invites", { method: "POST", body: { student: f.dataset.student, msg: d.msg } }); f.outerHTML = `<p class="done">${L("Invite sent. The student can reply in Messages.", "მოწვევა გაიგზავნა. მოსწავლეს შეტყობინებებში შეუძლია უპასუხოს.")} <a href="#m-${esc(r.thread)}">${L("Open the conversation", "მიმოწერის გახსნა")} →</a></p>`; },
  async msg(d, f) {
    const body = (d.body || "").trim(); if (!body) return;
    await api("threads/" + f.dataset.id, { method: "POST", body: { body } });
    f.querySelector("textarea").value = ""; await refreshThread(f.dataset.id); f.querySelector("textarea").focus();
  }
};
document.addEventListener("submit", async e => {
  const f = e.target.closest("form[data-form]"); if (!f) return;
  e.preventDefault();
  const name = f.dataset.form, handler = forms[name] || (window.examForms || {})[name];
  if (!handler) return;
  const d = Object.fromEntries(new FormData(f).entries());
  const b = f.querySelector("button:not([type=button])"); if (b) b.disabled = true;
  try { await handler(d, f); } catch (err) { say(err.msg || errText(err), name === "invite" ? "msg-" + f.dataset.student : "msg"); }
  if (b && b.isConnected) b.disabled = false;
});
document.addEventListener("keydown", e => {
  const ta = e.target.closest && e.target.closest('[data-form="teach"] textarea, [data-form="msg"] textarea');
  if (ta && e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); ta.form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }
  if (e.key === "Tab" && e.target.matches && e.target.matches("textarea.code")) { e.preventDefault(); const t = e.target, s = t.selectionStart; t.setRangeText("  ", s, t.selectionEnd, "end"); t.dispatchEvent(new Event("input", { bubbles: true })); }
});
document.addEventListener("paste", e => {
  if (e.target.matches && e.target.matches("[data-nopaste]")) { e.preventDefault(); e.target.dataset.pastes = (+e.target.dataset.pastes || 0) + 1; if (typeof examPaste === "function") examPaste(); say(L("Pasting is turned off here. Type your answer.", "ჩასმა აქ გამორთულია. პასუხი აკრიფე.")); }
});
document.addEventListener("drop", e => { if (e.target.matches && e.target.matches("[data-nopaste]")) e.preventDefault(); });
document.addEventListener("change", async e => {
  if (!e.target.matches('[data-act="attach"]')) return;
  const f = e.target.files[0]; if (!f || !tracking) return;
  say(L("Uploading…", "იტვირთება…"), "filemsg");
  try {
    const small = await shrink(f);
    if (small.size > 700000) throw Object.assign(new Error(), { code: "file_size" });
    const r = await api("files", { method: "POST", body: { name: small.name, type: small.type, data: await b64(small) } });
    tracking.d.file = r.file; tracking.save();
    document.getElementById("filemsg").innerHTML = `${L("Attached:", "მიმაგრებულია:")} ${esc(r.file.name)} <button type="button" class="link" data-act="unattach">${L("Remove", "წაშლა")}</button>`;
  } catch (err) { say(errText(err), "filemsg"); e.target.value = ""; }
});
document.addEventListener("click", async e => {
  const b = e.target.closest("button,[data-act]"); if (!b) return;
  if (b.id === "lang") { lang = lang === "ka" ? "en" : "ka"; store("et-lang", lang); if (typeof examActive === "function" && examActive()) { header(); return examRender(); } return paint(true); }
  if (b.id === "theme") { theme = theme === "dark" ? "light" : "dark"; store("et-theme", theme); return header(); }
  const act = b.dataset.act; if (!act || act === "attach") return;
  if (act === "demo") { const f = document.querySelector('[data-form="login"]'); f.elements.namedItem("email").value = b.dataset.email; f.elements.namedItem("password").value = "demo1234"; f.elements.namedItem("password").focus(); }
  if (act === "logout") { try { await api("logout", { method: "POST", body: {} }); } catch (err) {} tok = ""; me = null; extra = {}; prog = null; store("et-token", null); location.hash = "#home"; paint(false); }
  if (act === "reload") paint(true);
  if (act === "next") { mgrErr = ""; paint(true); }
  if (act === "reteach") { b.disabled = true; teachErr = ""; try { await api("learn/" + b.dataset.id + "/msg", { method: "POST", body: { lang } }); } catch (err) { teachErr = errText(err); } await paint(true); teachErr = ""; }
  if (act === "unattach" && tracking) { delete tracking.d.file; tracking.save(); document.getElementById("filemsg").textContent = ""; }
  if (act === "copy") { const i = $("#sharelink"); i.select(); try { await navigator.clipboard.writeText(i.value); } catch (err) { document.execCommand("copy"); } say(L("Copied. Paste it into a message to an employer.", "დაკოპირდა. ჩასვი დამსაქმებლისთვის გაგზავნილ შეტყობინებაში."), "copymsg"); }
  if (act === "download") { const t = T(b.dataset.id), url = URL.createObjectURL(new Blob([t.res.body], { type: t.res.mime || "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = t.res.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  if (act === "file") { try { const f = await api("files/" + b.dataset.id); const bin = atob(f.data), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      window.open(URL.createObjectURL(new Blob([u8], { type: f.type })), "_blank", "noopener"); } catch (err) {} }
  if (act === "invite") { const box = document.getElementById("inv-" + b.dataset.id); box.innerHTML = inviteForm(b.dataset.id, b.dataset.name); b.remove(); }
});

/* Live refresh: every 5 seconds the profile and the students page check for news (new badges, invites) */
const LIVE = h => h === "me" || h === "talent" || h === "inbox";
async function poll(quiet) {
  if (!me || document.hidden) return;
  try {
    const s = await api("summary"), changed = s.sig !== sig && !quiet; sig = s.sig;
    if ((s.unread || 0) !== unread) { unread = s.unread || 0; if (!(typeof examActive === "function" && examActive())) header(); }
    const h = location.hash.slice(1), typing = document.activeElement && app.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (changed && h.startsWith("m-")) return refreshThread(h.slice(2));
    if (changed && LIVE(h) && !typing) paint(true);
  } catch (e) {}
}
window.addEventListener("hashchange", () => { mgrErr = ""; if (typeof examLeave === "function" && examLeave()) return; paint(false); });
window.addEventListener("DOMContentLoaded", async () => {
  header();
  app.innerHTML = `<section class="wrap band"><p class="wait">${L("Loading…", "იტვირთება…")}</p></section>`;
  try { DATA = await (await fetch("tasks.json")).json(); } catch (e) {}
  await loadMe();
  await paint(false);
  await poll(true);
  setInterval(poll, 5000);
});

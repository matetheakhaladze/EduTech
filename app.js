/* EduTech app (runs in the browser, talks to the backend in _worker.js)
   1. Settings, language, helpers
   2. Talking to the server
   3. Shared pieces: task cards, status chips, scores, chat
   4. Pages for everyone: home, log in, sign up, tasks, verify, public profile
   5. Student pages: task (work form, interview with the AI Manager, result), my work, edit profile
   6. Employer pages: results, report, students, post a task
   7. Header, routing, live refresh and events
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
const field = i => tr((DATA.fields || [])[i] || "");
const level = k => tr((DATA.levels || {})[k] || "");

/* ---------- 2. Talking to the server ---------- */
let me = null, extra = {}, DATA = { fields: [], levels: {}, tasks: [] }, posted = [];
const ERR = {
  login: ["Wrong email or password.", "ელფოსტა ან პაროლი არასწორია."], taken: ["An account with this email already exists.", "ამ ელფოსტით ანგარიში უკვე არსებობს."],
  email: ["Please enter a real email address.", "შეიყვანე სწორი ელფოსტა."], password: ["The password needs at least 6 characters.", "პაროლი მინიმუმ 6 სიმბოლო უნდა იყოს."],
  name: ["Please enter your name.", "შეიყვანე სახელი."], company: ["Please enter the company name.", "შეიყვანე კომპანიის სახელი."],
  manager_offline: ["The AI Manager is not connected yet (the API key is missing on the server).", "AI მენეჯერი ჯერ არ არის დაკავშირებული (სერვერზე API გასაღები აკლია)."],
  manager_error: ["The AI Manager could not answer just now. Try again.", "AI მენეჯერმა ახლა ვერ უპასუხა. სცადე თავიდან."],
  daily_limit: ["You reached today's limit of Manager messages. Come back tomorrow.", "დღევანდელი ლიმიტი ამოიწურა. ხვალ დაბრუნდი."],
  file_size: ["The file is too big. The limit is 700 KB.", "ფაილი ძალიან დიდია. ლიმიტია 700 KB."], file_type: ["Only images (PNG, JPG) or PDF.", "მხოლოდ სურათი (PNG, JPG) ან PDF."],
  max_tries: ["You used all 4 tries for this task.", "ამ დავალებისთვის 4-ვე ცდა გამოიყენე."], task_text: ["Add a title and a description of at least 20 characters.", "დაამატე სათაური და მინიმუმ 20 სიმბოლოიანი აღწერა."],
  criteria: ["Add at least 2 criteria, one per line.", "დაამატე მინიმუმ 2 კრიტერიუმი, თითო ხაზზე."], has_work: ["Students already handed in work for this task.", "ამ დავალებაზე სტუდენტებს უკვე აქვთ ნამუშევარი."],
  message: ["Write a short message.", "დაწერე მოკლე შეტყობინება."], empty: ["Write an answer first.", "ჯერ პასუხი დაწერე."],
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
async function loadTasks() {
  try { posted = (await api("tasks")).tasks; } catch (e) { posted = []; }
}
const allTasks = () => DATA.tasks.concat(posted);
const T = id => allTasks().find(t => t.id === id);
const isPosted = t => !!t.owner;
/* Built-in text is bilingual; text typed by employers is shown as typed */
const tt = (t, s) => isPosted(t) ? esc(s) : esc(tr(s));

/* ---------- 3. Shared pieces ---------- */
const ST = {
  interview: ["In interview", "ინტერვიუშია", "s-live"], accepted: ["Accepted", "მიღებულია", "s-ok"], changes: ["Needs changes", "საჭიროებს შესწორებას", "s-fix"]
};
const chip = s => `<span class="chip ${ST[s] ? ST[s][2] : ""}">${ST[s] ? L(ST[s][0], ST[s][1]) : esc(s)}</span>`;
const UND = { high: ["Understands the work well", "ნამუშევარი კარგად ესმის"], medium: ["Partly understands", "ნაწილობრივ ესმის"], low: ["Did not show understanding", "გაგება ვერ აჩვენა"] };
const und = u => u ? `<span class="chip u-${esc(u)}">${L(UND[u][0], UND[u][1])}</span>` : "";
const clock = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`;
const sun = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`;
const moon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>`;
const seal = `<svg class="seal" width="54" height="54" viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="24" fill="#ffd23f"/><circle cx="27" cy="27" r="18" fill="none" stroke="#15171c" stroke-width="1.5" stroke-dasharray="3 3"/><path d="M18 27l6 6 12-13" fill="none" stroke="#15171c" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const mgrAv = `<div class="av s mgr" aria-hidden="true">AI</div>`;
const hours = m => m >= 60 ? (m % 60 ? `${Math.floor(m / 60)} ${L("h", "სთ")} ${m % 60} ${L("min", "წთ")}` : `${m / 60} ${L("h", "სთ")}`) : `${m} ${L("min", "წთ")}`;

function card(t, sub) {
  return `<article class="card"><div class="meta"><span class="chip">${field(t.f)}</span><span class="chip">${level(t.lvl)}</span>${sub ? chip(sub.status) : ""}</div>
  <h3>${tt(t, t.title)}</h3><div class="small muted">${tt(t, t.co)}</div><p class="small" style="margin:0">${tt(t, t.sum || "")}</p>
  <div class="foot"><span class="small muted">${clock} ${hours(t.min)}</span><a class="btn ${sub ? "ghost" : ""}" href="#task-${esc(t.id)}">${sub ? L("Open", "გახსნა") : L("View task", "ნახვა")}</a></div></article>`;
}
function scores(t, r) {
  return `<div class="list" style="gap:2px">${t.crit.map((c, i) => `<div class="skill"><span>${tt(t, c[0])}</span><div class="meter"><i style="width:${r.scores[i] * 20}%"></i></div><b>${r.scores[i]}/5</b></div>`).join("")}</div>`;
}
function chatHtml(v, live) {
  return `<div class="chat">${v.chat.map((c, i) => `<div class="msg m">${mgrAv}<div><div class="small muted">${L("AI Manager, question", "AI მენეჯერი, კითხვა")} ${i + 1}/3</div><p>${esc(c.q)}</p></div></div>
  ${c.a ? `<div class="msg s"><div><p>${esc(c.a)}</p><div class="small muted">${c.sec ? c.sec + L(" s to answer", " წმ პასუხზე") : ""}${c.pastes ? " · " + c.pastes + L(" paste attempts blocked", " ჩასმის მცდელობა დაიბლოკა") : ""}</div></div></div>` : ""}`).join("")}
  ${live ? `<div class="msg m">${mgrAv}<div><p class="typing"><i></i><i></i><i></i></p></div></div>` : ""}</div>`;
}
function traceLine(t) {
  if (!t) return "";
  const all = (t.typed || 0) + (t.pasted || 0), pct = all ? Math.round(t.typed / all * 100) : 100;
  return `<div class="trace small"><span>${clock} ${t.min || 0} ${L("min of work", "წთ მუშაობა")}</span><span>${pct}% ${L("typed", "აკრეფილი")}</span><span>${t.pastes || 0} ${L("pastes", "ჩასმა")}</span><span>${t.away || 0} ${L("min away from the page", "წთ გვერდს გარეთ")}</span></div>`;
}
function answersHtml(t, v, own) {
  const qs = t.q || [];
  return qs.map(q => { const a = v.ans[q.k] || "", u = q.t === "url" ? safeUrl(a) : "";
    return `<div class="ans"><div class="small muted">${tt(t, q.label)}</div>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>` : `<p class="pre">${esc(a) || "<span class='muted'>-</span>"}</p>`}</div>`; }).join("")
    + (v.file ? `<div class="ans"><div class="small muted">${L("Attached file", "მიმაგრებული ფაილი")}</div><button class="link" data-act="file" data-id="${esc(v.file.id)}">${esc(v.file.name)}</button> <span class="small muted">${Math.round(v.file.size / 1024)} KB</span></div>` : "");
}
const certCard = c => `<div class="cert">${seal}<div class="small muted">${L("Verified work certificate", "დადასტურებული ნამუშევრის სერტიფიკატი")}</div><h3>${esc(tr(c.title))}</h3>
  <div class="small">${esc(tr(c.company))} · ${c.score}%</div><div class="id"><a href="#verify-${esc(c.id)}">ID ${esc(c.id)}</a> · ${day(c.created)}</div></div>`;

/* ---------- 4. Pages for everyone ---------- */
function home() {
  const s = me && me.role === "student", e = me && me.role === "employer";
  const cta = !me ? `<a class="btn hib" href="#signup">${L("Start as a student", "დაიწყე როგორც მოსწავლე")}</a><a class="btn ghost" href="#signup-e">${L("I am an employer", "დამსაქმებელი ვარ")}</a>`
    : s ? `<a class="btn hib" href="#tasks">${L("Open tasks", "დავალებები")}</a><a class="btn ghost" href="#me">${L("My work", "ჩემი ნამუშევარი")}</a>`
    : `<a class="btn hib" href="#results">${L("Open results", "შედეგები")}</a><a class="btn ghost" href="#talent">${L("Students", "მოსწავლეები")}</a>`;
  return `<section class="wrap band hero"><div>
    <span class="chip">TechSpark 2026 · EduTech</span>
    <h1 style="margin-top:14px">${L("Do real work before your first job.", "შეასრულე ნამდვილი სამუშაო, სანამ პირველ სამსახურს მიიღებ.")}</h1>
    <p class="lead">${L("Pick a task written for a real kind of business. Hand it in, then answer three questions from the AI Manager about your own work. Pass, and you get a certificate any employer can check.", "აირჩიე დავალება, რომელიც ნამდვილი ბიზნესის საჭიროებებზეა დაწერილი. ჩააბარე და უპასუხე AI მენეჯერის სამ კითხვას შენივე ნამუშევარზე. თუ გაიარე, მიიღებ სერტიფიკატს, რომელსაც ნებისმიერი დამსაქმებელი გადაამოწმებს.")}</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap">${cta}</div></div>
    <div class="ticket"><div class="row"><span>${L("AI Manager", "AI მენეჯერი")} · ${L("Rioni Coffee", "რიონი ქოფი")}</span><span>2/3</span></div>
    <h3>${L("Why did you suggest the promotion on Wednesday and not on Tuesday?", "რატომ ურჩიე აქცია ოთხშაბათს და არა სამშაბათს?")}</h3>
    <p style="margin:0 0 6px;font-weight:500">${L("“Wednesday is the weakest day, 76.5 GEL. Tuesday had 113, so Wednesday has the most room to grow.”", "„ოთხშაბათი ყველაზე სუსტი დღეა, 76.5 ლარი. სამშაბათს 113 იყო, ანუ ოთხშაბათს ზრდისთვის ყველაზე მეტი ადგილია.“")}</p>
    <p class="small" style="margin:0">${L("Pasting is turned off. Only the person who did the work can answer.", "ჩასმა გამორთულია. პასუხს მხოლოდ ის გასცემს, ვინც ნამდვილად იმუშავა.")}</p></div></section>
  <section class="wrap band"><h2>${L("How it works", "როგორ მუშაობს")}</h2><div class="steps">
    <div class="step"><b>1. ${L("Pick a task", "აირჩიე დავალება")}</b>${L("A real brief with real files: support replies, sales data, a launch plan, a web page. 45 minutes to 3 hours.", "ნამდვილი ბრიფი ნამდვილი ფაილებით: მომხმარებლის პასუხები, გაყიდვების მონაცემები, სარეკლამო გეგმა, ვებგვერდი. 45 წუთიდან 3 საათამდე.")}</div>
    <div class="step"><b>2. ${L("Get interviewed", "გაიარე ინტერვიუ")}</b>${L("The AI Manager reads your work and asks 3 questions about it, one at a time, like a real first manager.", "AI მენეჯერი კითხულობს შენს ნამუშევარს და გისვამს 3 კითხვას, სათითაოდ, როგორც ნამდვილი პირველი მენეჯერი.")}</div>
    <div class="step"><b>3. ${L("Get scored and certified", "მიიღე შეფასება და სერტიფიკატი")}</b>${L("A score on 5 criteria, honest feedback, and a certificate with an ID. Employers see your work and invite you.", "ქულა 5 კრიტერიუმით, გულწრფელი უკუკავშირი და სერტიფიკატი ID-ით. დამსაქმებლები ხედავენ შენს ნამუშევარს და გიწვევენ.")}</div>
  </div></section>
  <section class="wrap band"><h2>${L("Tasks right now", "ახლანდელი დავალებები")}</h2><div class="grid">${allTasks().slice(0, 4).map(t => card(t)).join("")}</div></section>
  ${!s ? `<section class="wrap band"><div class="brief"><h2>${L("For employers", "დამსაქმებლებისთვის")}</h2><p style="max-width:52em">${L("See how a student really thinks, not just a CV. Watch interviews as they happen, read the Manager's scores and notes, post your own task, and invite the students you like.", "ნახე, როგორ ფიქრობს მოსწავლე სინამდვილეში და არა მხოლოდ CV. უყურე ინტერვიუებს პირდაპირ, წაიკითხე მენეჯერის ქულები და შენიშვნები, გამოაქვეყნე საკუთარი დავალება და მოიწვიე მოსწავლეები, ვინც მოგეწონება.")}</p>${e ? "" : `<a class="btn" href="#signup-e">${L("Create an employer account", "შექმენი დამსაქმებლის ანგარიში")}</a>`}</div></section>` : ""}`;
}

function login() {
  const demo = [["luka@edutech.ge", L("Student with a certificate", "მოსწავლე სერტიფიკატით")], ["giorgi@edutech.ge", L("New student, for a live demo", "ახალი მოსწავლე, ცოცხალი დემოსთვის")], ["nino@rioni.ge", L("Employer, Rioni Coffee", "დამსაქმებელი, რიონი ქოფი")]];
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

let filter = -1;
async function tasks() {
  const subs = me && me.role === "student" ? (await api("subs")).subs : [];
  const fs = [...new Set(allTasks().map(t => t.f))].sort();
  const list = allTasks().filter(t => filter < 0 || t.f === filter);
  return `<section class="wrap band"><h1>${L("Tasks", "დავალებები")}</h1>
    <p class="lead">${L("Each task is a real piece of work a small business needs. Read the brief, do the work, then the AI Manager interviews you about it.", "თითოეული დავალება ნამდვილი სამუშაოა, რაც პატარა ბიზნესს სჭირდება. წაიკითხე ბრიფი, შეასრულე და შემდეგ AI მენეჯერი ინტერვიუს ჩაგიტარებს.")}</p>
    <div class="filters"><button class="${filter < 0 ? "on" : ""}" data-f="-1">${L("All", "ყველა")}</button>${fs.map(f => `<button class="${filter === f ? "on" : ""}" data-f="${f}">${field(f)}</button>`).join("")}</div>
    <div class="grid">${list.map(t => card(t, subs.find(s => s.task_id === t.id))).join("")}</div></section>`;
}

async function verify(id) {
  let res = "";
  if (id) {
    try { const c = (await api("verify/" + encodeURIComponent(id))).cert;
      res = `<div class="cert" style="max-width:560px">${seal}<div class="small muted">${L("Valid certificate", "მოქმედი სერტიფიკატი")}</div><h3>${esc(tr(c.title))}</h3>
        <p style="margin:6px 0">${L("Issued to", "გაცემულია")} <a href="#p-${esc(c.student_id)}"><b>${esc(c.student)}</b></a></p>
        <div class="small">${L("Score", "ქულა")} ${c.score}% · ${L("Checked by", "შეამოწმა")} ${esc(tr(c.reviewer))} · ${esc(tr(c.company))}</div><div class="id">ID ${esc(c.id)} · ${day(c.created)}</div></div>`;
    } catch (e) { res = `<p class="warn">${e.status === 404 ? L("There is no certificate with this ID.", "ამ ID-ით სერტიფიკატი არ არსებობს.") : errText(e)}</p>`; }
  }
  return `<section class="wrap band narrow"><h1>${L("Verify a certificate", "სერტიფიკატის გადამოწმება")}</h1>
    <p class="muted">${L("Type the ID printed on the certificate, for example ET-K7Q2MD.", "შეიყვანე სერტიფიკატზე დაწერილი ID, მაგალითად ET-K7Q2MD.")}</p>
    <form class="form" data-form="verify" style="margin-bottom:22px"><label>ID<input name="id" required value="${esc(id || "")}" placeholder="ET-XXXXXX"></label><div><button class="btn">${L("Check", "შემოწმება")}</button></div></form>${res}</section>`;
}

async function publicProfile(id) {
  let d;
  try { d = await api("public/" + encodeURIComponent(id)); } catch (e) { return `<section class="wrap band"><p class="warn">${L("This profile does not exist.", "ეს პროფილი არ არსებობს.")}</p></section>`; }
  const u = d.user, mine = me && me.id === u.id;
  return `<section class="wrap band">
    <div class="pro"><div class="av big">${init(u.name)}</div><div><h1>${esc(u.name)}</h1><div class="meta">${u.school ? `<span class="chip">${esc(u.school)}</span>` : ""}${u.grade ? `<span class="chip">${u.grade === "uni" ? L("University", "უნივერსიტეტი") : esc(u.grade) + " " + L("grade", "კლასი")}</span>` : ""}${u.city ? `<span class="chip">${esc(u.city)}</span>` : ""}</div>${u.bio ? `<p style="margin:10px 0 0">${esc(u.bio)}</p>` : ""}</div>
    <div class="noprint">${mine ? `<a class="btn open" href="#me">${L("My work", "ჩემი ნამუშევარი")}</a>` : me && me.role === "employer" ? `<a class="btn open" href="#talent">${L("Invite", "მოწვევა")}</a>` : ""}</div></div>
    <p class="small muted" style="margin-top:12px">${L("Every item below was submitted on EduTech, discussed with the AI Manager in an interview, and scored. Certificates can be checked by ID.", "ქვემოთ ყველა ნამუშევარი EduTech-ზე ჩაბარდა, AI მენეჯერთან ინტერვიუში განიხილეს და შეფასდა. სერტიფიკატები ID-ით მოწმდება.")}</p>
    <div class="cols"><div class="sec"><h2>${L("Accepted work", "მიღებული ნამუშევარი")} <span>${d.work.length}</span></h2>
      ${d.work.length ? `<div class="list">${d.work.map(w => { const t = T(w.task_id) || { title: w.task_id, co: "", crit: [] };
        return `<div class="entry"><div class="top"><div><h3 style="margin:0">${tt(t, t.title)}</h3><div class="small muted">${tt(t, t.co)} · ${day(w.at)}${w.min ? " · " + w.min + L(" min of work", " წთ მუშაობა") : ""}</div></div><div class="score" style="font-size:38px">${w.score}%</div></div>
        <div class="meta" style="margin-top:6px">${und(w.understanding)}</div>${w.fb ? `<p class="q">${esc(w.fb)}</p>` : ""}</div>`; }).join("")}</div>` : `<p class="muted">${L("No accepted work yet.", "მიღებული ნამუშევარი ჯერ არ არის.")}</p>`}
    </div><div class="sec"><h2>${L("Certificates", "სერტიფიკატები")} <span>${d.certs.length}</span></h2><div class="certs">${d.certs.map(certCard).join("") || `<p class="muted">${L("None yet.", "ჯერ არ არის.")}</p>`}</div></div></div></section>`;
}

/* ---------- 5. Student pages ---------- */
let busy = false, mgrErr = "", autoNext = {};
const dKey = t => `et-d-${me ? me.id : "x"}-${t}`;

async function task(id) {
  const t = T(id);
  if (!t) return `<section class="wrap band"><p class="warn">${L("This task does not exist.", "ეს დავალება არ არსებობს.")}</p><a href="#tasks">${L("Back to tasks", "დავალებებზე დაბრუნება")}</a></section>`;
  let sub = null;
  if (me && me.role === "student") {
    const s = (await api("subs")).subs.find(x => x.task_id === id);
    if (s) sub = (await api("subs/" + s.id)).sub;
  }
  const res = t.res ? `<div class="brief" style="margin-top:18px"><h3>${tt(t, t.res.title || L("Material", "მასალა"))}</h3>
    ${t.res.kind === "file" ? `<p class="small muted">${L("Download the file and open it in Google Sheets or Excel.", "ჩამოტვირთე ფაილი და გახსენი Google Sheets-ში ან Excel-ში.")}</p><button class="btn" data-act="download" data-id="${esc(t.id)}">${L("Download", "ჩამოტვირთვა")} ${esc(t.res.name)}</button>
    <pre class="pre res">${esc(t.res.body.split("\n").slice(0, 6).join("\n"))}\n…</pre>` : `<pre class="pre res">${tt(t, t.res.body)}</pre>`}</div>` : "";
  const side = `<aside class="side"><div class="brief"><h3>${L("How the AI Manager scores it", "როგორ აფასებს AI მენეჯერი")}</h3>
    ${t.crit.map(c => `<div class="check"><span class="box">✓</span><div><b>${tt(t, c[0])}</b>${c[1] ? `<div class="small muted">${tt(t, c[1])}</div>` : ""}</div></div>`).join("")}
    <p class="small muted" style="margin-bottom:0">${L("Each criterion gets 0 to 5 points. 70% or more, with good interview answers, earns a certificate.", "თითოეული კრიტერიუმი 0-დან 5 ქულამდე ფასდება. 70% ან მეტი და კარგი პასუხები ინტერვიუში სერტიფიკატს გაძლევს.")}</p></div></aside>`;
  return `<section class="wrap band"><a href="#tasks" class="small">← ${L("All tasks", "ყველა დავალება")}</a>
    <div class="two" style="margin-top:12px"><div>
      <div class="from"><div class="av">${init(tr(t.co))}</div><div><b>${tt(t, t.co)}</b><div class="small muted">${field(t.f)} · ${level(t.lvl)} · ${clock} ${hours(t.min)}</div></div></div>
      <h1>${tt(t, t.title)}</h1>${[].concat(t.ctx || []).map(p => `<p>${tt(t, p)}</p>`).join("")}
      ${(t.deliver || []).length ? `<h3>${L("What to hand in", "რა უნდა ჩააბარო")}</h3><ul>${t.deliver.map(x => `<li>${tt(t, x)}</li>`).join("")}</ul>` : ""}
      ${(t.steps || []).length ? `<h3>${L("Steps", "ნაბიჯები")}</h3><ol>${t.steps.map(x => `<li>${tt(t, x)}</li>`).join("")}</ol>` : ""}
      ${res}
      <div id="work" style="margin-top:30px">${workArea(t, sub)}</div>
    </div>${side}</div></section>`;
}

function workArea(t, sub) {
  if (!me) return `<div class="brief"><h3>${L("Ready to try it?", "მზად ხარ?")}</h3><p>${L("Log in as a student to hand in your work and talk to the AI Manager.", "შედი როგორც მოსწავლე, რომ ჩააბარო ნამუშევარი და ესაუბრო AI მენეჯერს.")}</p><a class="btn" href="#login">${L("Log in", "შესვლა")}</a> <a href="#signup" style="margin-left:10px">${L("Create an account", "ანგარიშის შექმნა")}</a></div>`;
  if (me.role !== "student") return `<div class="brief"><h3>${L("You are signed in as an employer", "შესული ხარ როგორც დამსაქმებელი")}</h3><p>${L("Students hand in their work here. You see every submission, the interview and the scores on the Results page.", "მოსწავლეები ნამუშევარს აქ აბარებენ. ყველა ნამუშევარს, ინტერვიუს და ქულებს შედეგების გვერდზე ნახავ.")}</p><a class="btn" href="#results">${L("Open results", "შედეგები")}</a></div>`;
  if (!sub) return form(t, null);
  const v = sub.data.versions[sub.data.versions.length - 1], tries = sub.data.versions.length;
  if (sub.status === "interview") {
    const open = v.chat.length && !v.chat[v.chat.length - 1].a;
    return `<div class="brief"><h2>${L("Interview with the AI Manager", "ინტერვიუ AI მენეჯერთან")}</h2>
      <p class="small muted">${L("Answer in your own words. Pasting is turned off here. There are no trick questions: just explain what you did and why.", "უპასუხე საკუთარი სიტყვებით. ჩასმა აქ გამორთულია. ხრიკიანი კითხვები არ არის: უბრალოდ ახსენი, რა გააკეთე და რატომ.")}</p>
      ${chatHtml(v, !open && !mgrErr)}
      ${open ? `<form class="form" data-form="answer" data-sub="${esc(sub.id)}"><label>${L("Your answer", "შენი პასუხი")}<textarea name="a" rows="4" required maxlength="3000" data-nopaste></textarea></label><p class="warn" id="msg"></p><div><button class="btn">${L("Send answer", "პასუხის გაგზავნა")}</button></div></form>`
      : mgrErr ? `<p class="warn">${mgrErr}</p><button class="btn" data-act="next" data-sub="${esc(sub.id)}">${L("Try again", "თავიდან ცდა")}</button>` : `<p class="wait">${v.chat.length >= 3 ? L("The Manager is scoring your work…", "მენეჯერი აფასებს შენს ნამუშევარს…") : L("The Manager is reading your work…", "მენეჯერი კითხულობს შენს ნამუშევარს…")}</p>`}
      </div>`;
  }
  const r = v.review;
  const result = `<div class="brief result ${sub.status}"><div class="top" style="display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;align-items:flex-start">
    <div><div class="meta">${chip(sub.status)}${und(r.understanding)}</div><h2 style="margin-top:10px">${sub.status === "accepted" ? L("Accepted. Well done!", "მიღებულია. ყოჩაღ!") : L("Not accepted yet", "ჯერ არ მიიღეს")}</h2></div><div class="score">${r.score}%</div></div>
    ${scores(t, r)}<h3 style="margin-top:14px">${L("Feedback from the AI Manager", "AI მენეჯერის უკუკავშირი")}</h3><p class="q">${esc(r.fb)}</p>
    ${sub.cert ? `<p><a class="btn hib" href="#verify-${esc(sub.cert)}">${L("Your certificate", "შენი სერტიფიკატი")} ${esc(sub.cert)}</a></p>` : ""}
    <details><summary>${L("Show the interview and your work", "ინტერვიუს და ნამუშევრის ნახვა")}</summary>${chatHtml(v)}${answersHtml(t, v)}</details></div>`;
  if (sub.status === "changes") return result + (tries < 4 ? `<div style="margin-top:22px">${form(t, v)}</div>` : `<p class="warn">${ERR.max_tries[lang === "ka" ? 1 : 0]}</p>`);
  return result;
}

function form(t, prev) {
  const d = load(dKey(t.id), null) || { ans: prev ? Object.assign({}, prev.ans) : {} };
  const inp = q => { const v = esc(d.ans[q.k] || ""), req = q.req ? "required" : "", n = `name="${esc(q.k)}" ${req} data-q`;
    if (q.t === "long") return `<textarea ${n} rows="7" maxlength="8000">${v}</textarea>`;
    if (q.t === "url") return `<input ${n} type="url" placeholder="https://" value="${v}">`;
    if (q.t === "num") return `<input ${n} inputmode="decimal" value="${v}">`;
    return `<input ${n} value="${v}" maxlength="300">`; };
  return `<form class="form brief" data-form="submit" data-task="${esc(t.id)}"><h2>${prev ? L("Improve and hand in again", "გააუმჯობესე და ხელახლა ჩააბარე") : L("Your work", "შენი ნამუშევარი")}</h2>
    <p class="small muted" style="margin:0">${L("Your draft saves itself on this computer. The time you work and how much you type or paste is recorded and shown to the Manager.", "შენი მონახაზი ამ კომპიუტერზე თავისით ინახება. მუშაობის დრო და რამდენს კრეფ ან სვამ, ფიქსირდება და მენეჯერს ეჩვენება.")}</p>
    ${t.q.map(q => `<label>${tt(t, q.label)}${q.req ? "" : ` <span class="muted small">(${L("optional", "არასავალდებულო")})</span>`}${inp(q)}</label>`).join("")}
    <label>${L("Screenshot or PDF", "სქრინშოტი ან PDF")} <span class="muted small">(${L("optional, up to 700 KB", "არასავალდებულო, 700 KB-მდე")})</span><input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" data-act="attach"></label>
    <p class="small" id="filemsg">${d.file ? `${L("Attached:", "მიმაგრებულია:")} ${esc(d.file.name)} <button type="button" class="link" data-act="unattach">${L("Remove", "წაშლა")}</button>` : ""}</p>
    <p class="warn" id="msg"></p><div><button class="btn hib">${L("Hand in and start the interview", "ჩაბარება და ინტერვიუს დაწყება")}</button></div></form>`;
}

async function mine() {
  if (!me) return login();
  await loadMe();
  if (!me) return login();
  if (me.role === "employer") return company();
  const subs = (await api("subs")).subs, certs = extra.certs || [], inv = extra.invites || [];
  const acc = subs.filter(s => s.status === "accepted"), avg = acc.length ? Math.round(acc.reduce((a, s) => a + s.score, 0) / acc.length) : 0;
  const link = location.origin + location.pathname + "#p-" + me.id;
  return `<section class="wrap band">
    <div class="pro"><div class="av big">${init(me.name)}</div><div><h1>${esc(me.name)}</h1><div class="meta">${me.school ? `<span class="chip">${esc(me.school)}</span>` : ""}${me.grade ? `<span class="chip">${me.grade === "uni" ? L("University", "უნივერსიტეტი") : esc(me.grade) + " " + L("grade", "კლასი")}</span>` : ""}${me.city ? `<span class="chip">${esc(me.city)}</span>` : ""}</div>${me.bio ? `<p style="margin:10px 0 0">${esc(me.bio)}</p>` : ""}</div>
    <div class="noprint" style="display:grid;gap:8px"><a class="btn open" href="#p-${esc(me.id)}">${L("Public profile", "საჯარო პროფილი")}</a><a class="btn ghost" style="color:inherit;border-color:currentColor" href="#edit">${L("Edit profile", "პროფილის რედაქტირება")}</a></div></div>
    <div class="stats"><div class="stat"><b>${acc.length}</b>${L("tasks accepted", "მიღებული დავალება")}</div><div class="stat"><b>${avg || "-"}${avg ? "%" : ""}</b>${L("average score", "საშუალო ქულა")}</div>
      <div class="stat"><b>${subs.filter(s => s.status !== "accepted").length}</b>${L("in progress", "მიმდინარე")}</div><div class="stat"><b>${certs.length}</b>${L("certificates", "სერტიფიკატი")}</div><div class="stat"><b>${inv.length}</b>${L("employer invites", "მოწვევა")}</div></div>
    <div class="brief share"><b>${L("Share your profile with an employer", "გაუზიარე პროფილი დამსაქმებელს")}</b><div class="small muted">${L("Send this link by email, LinkedIn or Telegram. It shows only your accepted work and certificates.", "გაგზავნე ეს ბმული ელფოსტით, LinkedIn-ით ან ტელეგრამით. ის მხოლოდ მიღებულ ნამუშევარს და სერტიფიკატებს აჩვენებს.")}</div>
      <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><input readonly value="${esc(link)}" id="sharelink" style="flex:1;min-width:220px"><button class="btn" data-act="copy">${L("Copy link", "ბმულის კოპირება")}</button></div><p class="small" id="copymsg"></p></div>
    <div class="cols"><div><div class="sec"><h2>${L("My work", "ჩემი ნამუშევარი")} <span>${subs.length}</span></h2>
      ${subs.length ? `<div class="list">${subs.map(s => { const t = T(s.task_id) || { title: s.task_id, co: "" };
        return `<a class="entry row" href="#task-${esc(s.task_id)}"><div><b>${tt(t, t.title)}</b><div class="small muted">${tt(t, t.co)} · ${when(s.updated)}${s.tries > 1 ? " · " + L("try", "ცდა") + " " + s.tries : ""}</div></div><div class="meta">${chip(s.status)}${s.score != null ? `<b>${s.score}%</b>` : ""}</div></a>`; }).join("")}</div>`
        : `<p class="muted">${L("Nothing yet.", "ჯერ არაფერია.")} <a href="#tasks">${L("Pick your first task", "აირჩიე პირველი დავალება")}</a></p>`}</div>
      <div class="sec"><h2>${L("Certificates", "სერტიფიკატები")}</h2><div class="certs">${certs.map(certCard).join("") || `<p class="muted">${L("Pass a task to earn your first certificate.", "გაიარე დავალება და მიიღე პირველი სერტიფიკატი.")}</p>`}</div></div></div>
    <div class="sec"><h2>${L("Employer invites", "დამსაქმებლის მოწვევები")}</h2>${inv.length ? inv.map(i => `<div class="feed"><div class="av s">${init(i.co || i.by)}</div><div><b>${esc(i.co || i.by)}</b> <span class="small muted">${esc(i.by)} · ${when(i.at)}</span><p style="margin:4px 0 0">${esc(i.msg)}</p></div></div>`).join("") : `<p class="muted small">${L("No invites yet. Employers see your accepted work and can invite you.", "მოწვევები ჯერ არ არის. დამსაქმებლები ხედავენ შენს მიღებულ ნამუშევარს და შეუძლიათ მოგიწვიონ.")}</p>`}
      <div style="margin-top:20px"><button class="link" data-act="logout">${L("Log out", "გასვლა")}</button></div></div></div></section>`;
}

function edit() {
  if (!me) return login();
  const s = me.role === "student";
  return `<section class="wrap band narrow"><form class="form" data-form="edit"><h2>${L("Edit profile", "პროფილის რედაქტირება")}</h2>
    <label>${L("Full name", "სახელი და გვარი")}<input name="name" required maxlength="80" value="${esc(me.name)}"></label>
    ${s ? `<label>${L("School or university", "სკოლა ან უნივერსიტეტი")}<input name="school" maxlength="120" value="${esc(me.school)}"></label>
    <label>${L("Grade or year", "კლასი ან კურსი")}<select name="grade">${["8", "9", "10", "11", "12", "uni"].map(g => `<option value="${g}" ${me.grade === g ? "selected" : ""}>${g === "uni" ? L("University", "უნივერსიტეტი") : g + " " + L("grade", "კლასი")}</option>`).join("")}</select></label>`
    : `<label>${L("Company", "კომპანია")}<input name="company" required maxlength="80" value="${esc(me.company)}"></label><label>${L("Your role", "შენი პოზიცია")}<input name="title" maxlength="80" value="${esc(me.title)}"></label>`}
    <label>${L("City", "ქალაქი")}<input name="city" maxlength="60" value="${esc(me.city)}"></label>
    <label>${s ? L("About you (what you like, what work you want)", "შენ შესახებ (რა გიყვარს, რა სამუშაო გინდა)") : L("About the company", "კომპანიის შესახებ")}<textarea name="bio" rows="3" maxlength="600">${esc(me.bio)}</textarea></label>
    <p class="warn" id="msg"></p><div><button class="btn">${L("Save", "შენახვა")}</button> <a href="#me" style="margin-left:10px">${L("Cancel", "გაუქმება")}</a></div></form></section>`;
}

/* ---------- 6. Employer pages ---------- */
let rTab = "all";
async function results() {
  if (!me || me.role !== "employer") return login();
  const subs = (await api("subs")).subs;
  const tabs = [["all", L("All", "ყველა")], ["interview", L("Live interviews", "მიმდინარე ინტერვიუები")], ["accepted", L("Accepted", "მიღებული")], ["changes", L("Needs changes", "შესასწორებელი")]];
  const list = subs.filter(s => rTab === "all" || s.status === rTab);
  return `<section class="wrap band"><h1>${L("Results", "შედეგები")}</h1>
    <p class="lead">${L("Every submission appears here the moment a student hands it in. Open one to follow the interview live and read the Manager's scores.", "ყოველი ნამუშევარი აქ ჩანს, როგორც კი მოსწავლე ჩააბარებს. გახსენი, რომ ინტერვიუს პირდაპირ უყურო და მენეჯერის ქულები წაიკითხო.")}</p>
    <div class="filters">${tabs.map(([k, n]) => `<button class="${rTab === k ? "on" : ""}" data-tab="${k}">${n} (${k === "all" ? subs.length : subs.filter(s => s.status === k).length})</button>`).join("")}</div>
    ${list.length ? `<div class="list">${list.map(s => { const t = T(s.task_id) || { title: s.task_id, co: "" };
      return `<a class="entry row" href="#sub-${esc(s.id)}"><div class="from" style="margin:0"><div class="av s">${init(s.student)}</div><div><b>${esc(s.student)}</b><div class="small muted">${tt(t, t.title)} · ${when(s.updated)}${s.tries > 1 ? " · " + L("try", "ცდა") + " " + s.tries : ""}</div></div></div>
      <div class="meta">${chip(s.status)}${s.status === "interview" ? `<span class="small muted">${s.answered}/3 ${L("answered", "პასუხი")}</span>` : ""}${s.score != null ? `<b>${s.score}%</b>` : ""}</div></a>`; }).join("")}</div>`
      : `<p class="muted">${L("Nothing here yet.", "აქ ჯერ არაფერია.")}</p>`}</section>`;
}

async function report(id) {
  if (!me) return login();
  let sub;
  try { sub = (await api("subs/" + encodeURIComponent(id))).sub; } catch (e) { return `<section class="wrap band"><p class="warn">${errText(e)}</p></section>`; }
  const t = T(sub.task_id) || { title: sub.task_id, co: "", crit: [], q: [] };
  const vs = sub.data.versions, v = vs[vs.length - 1], r = v.review;
  const verdict = r ? `<div class="score">${r.score}%</div><div class="meta" style="margin:8px 0">${chip(sub.status)}${und(r.understanding)}</div>${scores(t, r)}
      <h3 style="margin-top:14px">${L("Feedback to the student", "უკუკავშირი მოსწავლეს")}</h3><p class="q">${esc(r.fb)}</p>
      ${r.notes ? `<h3>${L("Notes for employers", "შენიშვნები დამსაქმებლისთვის")}</h3><p class="q">${esc(r.notes)}</p>` : ""}${sub.cert ? `<p class="small">${L("Certificate", "სერტიფიკატი")} <a href="#verify-${esc(sub.cert)}">${esc(sub.cert)}</a></p>` : ""}`
    : `<p class="wait">${L("The interview is still going. This page updates by itself.", "ინტერვიუ ჯერ მიმდინარეობს. გვერდი თავისით განახლდება.")}</p>`;
  return `<section class="wrap band"><a href="#results" class="small">← ${L("All results", "ყველა შედეგი")}</a>
    <div class="from" style="margin-top:14px"><div class="av">${init(sub.student)}</div><div><h1 style="margin:0">${esc(sub.student)}</h1><div class="small muted">${esc(sub.school)}${sub.grade ? " · " + (sub.grade === "uni" ? L("University", "უნივერსიტეტი") : esc(sub.grade) + " " + L("grade", "კლასი")) : ""} · <a href="#p-${esc(sub.student_id)}">${L("Public profile", "საჯარო პროფილი")}</a></div></div></div>
    <h2 style="margin-top:8px">${tt(t, t.title)}</h2><div class="small muted">${L("Handed in", "ჩაბარდა")} ${when(v.at)}${vs.length > 1 ? " · " + L("try", "ცდა") + " " + vs.length : ""}</div>
    <div class="two" style="margin-top:20px"><div>
      <h3>${L("Work trace", "მუშაობის კვალი")}</h3>${traceLine(v.trace)}
      <h3 style="margin-top:22px">${L("Interview", "ინტერვიუ")}</h3>${chatHtml(v, sub.status === "interview" && (!v.chat.length || !!v.chat[v.chat.length - 1].a))}
      ${sub.status === "interview" && v.chat.length && !v.chat[v.chat.length - 1].a ? `<p class="wait">${L("Waiting for the student's answer…", "ველოდებით მოსწავლის პასუხს…")}</p>` : ""}
      <h3 style="margin-top:22px">${L("The work", "ნამუშევარი")}</h3>${answersHtml(t, v)}
      ${vs.length > 1 ? `<details style="margin-top:18px"><summary>${L("Earlier tries", "წინა ცდები")} (${vs.length - 1})</summary>${vs.slice(0, -1).map((x, i) => `<div class="entry" style="margin-top:10px"><b>${L("Try", "ცდა")} ${i + 1}</b> · ${x.review ? x.review.score + "%" : ""}${x.review ? `<p class="q">${esc(x.review.fb)}</p>` : ""}</div>`).join("")}</details>` : ""}
    </div><aside class="side"><div class="brief"><h3>${L("AI Manager's verdict", "AI მენეჯერის დასკვნა")}</h3>${verdict}</div>
      <div class="brief" style="margin-top:14px">${inviteForm(sub.student_id, sub.student)}</div></aside></div></section>`;
}
const inviteForm = (id, name) => `<form class="form" data-form="invite" data-student="${esc(id)}"><h3>${L("Invite", "მოწვევა")} ${esc(name)}</h3>
  <textarea name="msg" rows="3" maxlength="1000" required>${esc(L(`Hi! We liked your work on EduTech. Could you come to ${me.company} next week for a 30-minute chat?`, `გამარჯობა! EduTech-ზე შენი ნამუშევარი მოგვეწონა. შეგიძლია მომავალ კვირას 30 წუთით მოხვიდე ${me.company}-ში გასაუბრებაზე?`))}</textarea>
  <p class="warn" id="msg-${esc(id)}"></p><div><button class="btn">${L("Send invite", "მოწვევის გაგზავნა")}</button></div></form>`;

async function talent() {
  if (!me || me.role !== "employer") return login();
  const st = (await api("students")).students;
  return `<section class="wrap band"><h1>${L("Students", "მოსწავლეები")}</h1><p class="lead">${L("Students with accepted work come first. Open a profile to see their work, or invite them.", "პირველ რიგში ჩანან მოსწავლეები მიღებული ნამუშევრით. გახსენი პროფილი ან მოიწვიე.")}</p>
    <div class="grid">${st.map(s => `<article class="card"><div class="from" style="margin:0"><div class="av">${init(s.name)}</div><div><h3 style="margin:0">${esc(s.name)}</h3><div class="small muted">${esc(s.school)}${s.city ? " · " + esc(s.city) : ""}</div></div></div>
      ${s.bio ? `<p class="small" style="margin:0">${esc(s.bio)}</p>` : ""}<div class="meta"><span class="chip">${s.done} ${L("accepted", "მიღებული")}</span>${s.avg != null ? `<span class="chip">${L("avg", "საშ.")} ${s.avg}%</span>` : ""}${s.invited ? `<span class="chip s-ok">${L("Invited", "მოწვეულია")}</span>` : ""}</div>
      <div class="foot"><a href="#p-${esc(s.id)}">${L("Profile", "პროფილი")}</a>${s.invited ? "" : `<button class="btn ghost" data-act="invite" data-id="${esc(s.id)}" data-name="${esc(s.name)}">${L("Invite", "მოწვევა")}</button>`}</div><div id="inv-${esc(s.id)}"></div></article>`).join("")}</div></section>`;
}

async function post() {
  if (!me || me.role !== "employer") return login();
  const own = posted.filter(t => t.owner === me.id);
  return `<section class="wrap band"><div class="two"><form class="form" data-form="post"><h1>${L("Post a task", "დავალების გამოქვეყნება")}</h1>
    <p class="muted" style="margin:0">${L("Describe a small real piece of work. The AI Manager will interview students and score them with your criteria.", "აღწერე პატარა ნამდვილი სამუშაო. AI მენეჯერი მოსწავლეებს ინტერვიუს ჩაუტარებს და შენი კრიტერიუმებით შეაფასებს.")}</p>
    <label>${L("Title", "სათაური")}<input name="title" required maxlength="120"></label>
    <label>${L("One-line summary", "ერთხაზიანი აღწერა")}<input name="sum" maxlength="300"></label>
    <label>${L("Field", "სფერო")}<select name="f">${DATA.fields.map((f, i) => `<option value="${i}">${tr(f)}</option>`).join("")}</select></label>
    <label class="inline">${L("Level", "დონე")} <select name="lvl"><option value="beg">${level("beg")}</option><option value="mid">${level("mid")}</option></select> ${L("Minutes", "წუთი")} <input name="min" type="number" min="10" max="600" value="60" style="width:100px"></label>
    <label>${L("The brief: the situation and what you need", "ბრიფი: სიტუაცია და რა გჭირდება")}<textarea name="ctx" rows="5" required maxlength="3000"></textarea></label>
    <label>${L("What to hand in (one per line)", "რა უნდა ჩააბარონ (თითო ხაზზე)")}<textarea name="deliver" rows="3"></textarea></label>
    <label>${L("Criteria, one per line, as Name: description (2 to 8)", "კრიტერიუმები, თითო ხაზზე, ასე: სახელი: აღწერა (2-დან 8-მდე)")}<textarea name="crit" rows="4" required placeholder="${L("Correct numbers: the totals are right", "სწორი რიცხვები: ჯამები სწორია")}"></textarea></label>
    <label>${L("Notes only the Manager sees: correct answers, what to check", "შენიშვნები მხოლოდ მენეჯერისთვის: სწორი პასუხები, რა შეამოწმოს")}<textarea name="key" rows="3" maxlength="2000"></textarea></label>
    <label class="inline"><input type="checkbox" name="link"> ${L("Students must add a link to their work", "მოსწავლემ ნამუშევრის ბმული უნდა დაამატოს")}</label>
    <p class="warn" id="msg"></p><div><button class="btn hib">${L("Publish task", "გამოქვეყნება")}</button></div></form>
    <aside><h2>${L("Your tasks", "შენი დავალებები")}</h2>${own.length ? own.map(t => `<div class="entry" style="margin-bottom:10px"><b>${esc(t.title)}</b><div class="small muted">${field(t.f)} · ${day(t.created)}</div><div class="foot"><a href="#task-${esc(t.id)}">${L("View", "ნახვა")}</a><button class="link" data-act="deltask" data-id="${esc(t.id)}">${L("Delete", "წაშლა")}</button></div></div>`).join("") : `<p class="muted">${L("None yet.", "ჯერ არ არის.")}</p>`}<p class="warn" id="delmsg"></p></aside></div></section>`;
}

function company() {
  return `<section class="wrap band"><div class="pro"><div class="av big">${init(me.company)}</div><div><h1>${esc(me.company)}</h1><div class="meta"><span class="chip">${esc(me.name)}${me.title ? ", " + esc(me.title) : ""}</span>${me.city ? `<span class="chip">${esc(me.city)}</span>` : ""}</div>${me.bio ? `<p style="margin:10px 0 0">${esc(me.bio)}</p>` : ""}</div>
    <div class="noprint" style="display:grid;gap:8px"><a class="btn open" href="#results">${L("Results", "შედეგები")}</a><a class="btn ghost" style="color:inherit;border-color:currentColor" href="#edit">${L("Edit", "რედაქტირება")}</a></div></div>
    <div class="stats" style="grid-template-columns:repeat(2,minmax(0,1fr));max-width:520px"><div class="stat"><b>${extra.invited || 0}</b>${L("invites sent", "გაგზავნილი მოწვევა")}</div><div class="stat"><b>${extra.posted || 0}</b>${L("tasks posted", "გამოქვეყნებული დავალება")}</div></div>
    <p><a class="btn" href="#post">${L("Post a task", "დავალების გამოქვეყნება")}</a> <a class="btn ghost" href="#talent">${L("Students", "მოსწავლეები")}</a></p><button class="link" data-act="logout">${L("Log out", "გასვლა")}</button></section>`;
}

/* ---------- 7. Header, routing, live refresh, events ---------- */
let rseq = 0, sig = "", live = 0;
function header() {
  document.documentElement.lang = lang; document.documentElement.dataset.theme = theme;
  const h = location.hash.slice(1) || "home", on = k => h === k || h.startsWith(k + "-") ? "on" : "";
  const links = !me ? [["tasks", L("Tasks", "დავალებები")], ["verify", L("Verify", "გადამოწმება")]]
    : me.role === "student" ? [["tasks", L("Tasks", "დავალებები")], ["me", L("My work", "ჩემი ნამუშევარი")], ["verify", L("Verify", "გადამოწმება")]]
    : [["results", L("Results", "შედეგები") + (live ? ` <span class="count">${live}</span>` : "")], ["talent", L("Students", "მოსწავლეები")], ["post", L("Post a task", "დავალება")], ["tasks", L("Tasks", "დავალებები")], ["verify", L("Verify", "გადამოწმება")]];
  $("#nav").innerHTML = links.map(([k, n]) => `<a href="#${k}" class="${on(k) || (k === "results" && h.startsWith("sub-") ? "on" : "")}">${n}</a>`).join("");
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
  if (h === "login") return me ? (location.hash = me.role === "employer" ? "#results" : "#tasks", "") : login();
  if (h === "signup" || h === "signup-e") return signup(h === "signup-e" ? "employer" : "student");
  if (h === "tasks") return tasks();
  if (h.startsWith("task-")) return task(h.slice(5));
  if (h === "me") return mine();
  if (h === "edit") return edit();
  if (h === "verify") return verify("");
  if (h.startsWith("verify-")) return verify(h.slice(7));
  if (h.startsWith("p-")) return publicProfile(h.slice(2));
  if (h === "results") return results();
  if (h.startsWith("sub-")) return report(h.slice(4));
  if (h === "talent") return talent();
  if (h === "post") return post();
  return home();
}
async function paint(keepScroll) {
  const h = location.hash.slice(1) || "home", seq = ++rseq, y = window.scrollY;
  let html;
  try { html = await view(h); } catch (e) { html = `<section class="wrap band"><p class="warn">${errText(e)}</p><button class="btn" data-act="reload">${L("Try again", "თავიდან ცდა")}</button></section>`; }
  if (seq !== rseq) return;
  app.innerHTML = html; header();
  if (keepScroll) window.scrollTo(0, y); else window.scrollTo(0, 0);
  wire();
}
/* After a page is drawn: start the interview step if one is due, and watch typing in the work form */
function wire() {
  const h = location.hash.slice(1);
  const nb = document.querySelector('[data-act="next"]');
  if (h.startsWith("task-") && !nb && document.querySelector(".typing") && me && me.role === "student") nextStep();
  const f = document.querySelector('[data-form="submit"]');
  if (f) trackForm(f);
  const a = document.querySelector("[data-nopaste]");
  if (a) { a.dataset.start = Date.now(); a.dataset.pastes = 0; a.focus({ preventScroll: true }); }
}
/* Ask the server to move the interview one step (first question, next question or final score) */
async function nextStep() {
  const h = location.hash.slice(1), t = h.slice(5);
  if (busy) return;
  const s = (await api("subs")).subs.find(x => x.task_id === t);
  if (!s || s.status !== "interview") return;
  busy = true; mgrErr = "";
  try { await api("subs/" + s.id + "/next", { method: "POST", body: {} }); }
  catch (e) { mgrErr = errText(e); }
  busy = false;
  if (location.hash.slice(1) === h) paint(true);
}

/* The work trace: start time, typed and pasted characters, time away from the page */
let tracking = null;
function trackForm(f) {
  const id = f.dataset.task, key = dKey(id);
  const d = load(key, null) || { ans: {} };
  d.typed = d.typed || 0; d.pasted = d.pasted || 0; d.pastes = d.pastes || 0; d.away = d.away || 0;
  const save = () => store(key, d);
  tracking = { id, d, save };
  f.addEventListener("beforeinput", e => {
    if (!e.target.matches("[data-q]")) return;
    if (!d.start) d.start = Date.now();
    if (e.inputType === "insertText" || e.inputType === "insertLineBreak") d.typed += (e.data || "\n").length;
  });
  f.addEventListener("paste", e => {
    if (!e.target.matches("[data-q]")) return;
    if (!d.start) d.start = Date.now();
    d.pastes++; d.pasted += ((e.clipboardData && e.clipboardData.getData("text")) || "").length; save();
  });
  f.addEventListener("input", e => { if (e.target.matches("[data-q]")) { d.ans[e.target.name] = e.target.value; save(); } });
}
document.addEventListener("visibilitychange", () => {
  if (!tracking || !document.querySelector('[data-form="submit"]')) return;
  const d = tracking.d;
  if (document.hidden) d.hid = Date.now();
  else if (d.hid && d.start) { d.away += (Date.now() - d.hid) / 60000; d.hid = 0; tracking.save(); }
});

/* Images are made smaller before upload so they fit the limit */
async function shrink(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return file;
  const img = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const b = await new Promise(r => c.toBlob(r, "image/jpeg", 0.82));
  return new File([b], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}
const b64 = file => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = no; r.readAsDataURL(file); });

const forms = {
  async login(d) { const r = await api("login", { method: "POST", body: d }); tok = r.token; store("et-token", tok); await loadMe(); await poll(true); location.hash = me.role === "employer" ? "#results" : "#tasks"; },
  async signup(d) { const r = await api("signup", { method: "POST", body: d }); tok = r.token; store("et-token", tok); await loadMe(); location.hash = me.role === "employer" ? "#results" : "#tasks"; },
  async edit(d) { await api("me", { method: "PUT", body: d }); await loadMe(); location.hash = "#me"; },
  async verify(d) { location.hash = "#verify-" + d.id.trim().toUpperCase(); },
  async submit(d, f) {
    const t = T(f.dataset.task), dr = (tracking && tracking.id === t.id) ? tracking.d : load(dKey(t.id), { ans: {} });
    for (const q of t.q) { const v = (d[q.k] || "").trim();
      if (q.req && !v) throw Object.assign(new Error(), { code: "x", msg: L("Please fill in: ", "შეავსე: ") + tr(q.label) });
      if (q.t === "url" && v && !safeUrl(v)) throw Object.assign(new Error(), { code: "x", msg: L("This link must start with https:// : ", "ბმული https://-ით უნდა იწყებოდეს: ") + tr(q.label) }); }
    const ans = {}; t.q.forEach(q => ans[q.k] = (d[q.k] || "").trim());
    const trace = { min: dr.start ? Math.max(1, Math.round((Date.now() - dr.start) / 60000)) : 1, typed: dr.typed || 0, pasted: dr.pasted || 0, pastes: dr.pastes || 0, away: Math.round(dr.away || 0) };
    await api("subs", { method: "POST", body: { task: t.id, ans, trace, file: dr.file || null, lang } });
    store(dKey(t.id), null); tracking = null; mgrErr = "";
    await paint(false); document.getElementById("work").scrollIntoView({ behavior: "smooth" });
  },
  async answer(d, f) {
    const a = f.querySelector("textarea"), sec = Math.round((Date.now() - +a.dataset.start) / 1000);
    f.querySelector("button").disabled = true; a.readOnly = true;
    say(L("The Manager is reading your answer…", "მენეჯერი კითხულობს შენს პასუხს…"));
    try { await api("subs/" + f.dataset.sub + "/answer", { method: "POST", body: { a: d.a, sec, pastes: +a.dataset.pastes || 0 } }); mgrErr = ""; }
    catch (e) { if (e.data && e.data.sub) mgrErr = errText(e); else { f.querySelector("button").disabled = false; a.readOnly = false; throw e; } }
    await paint(true);
  },
  async invite(d, f) {
    await api("invites", { method: "POST", body: { student: f.dataset.student, msg: d.msg } });
    f.outerHTML = `<p class="done">${L("Invite sent. The student sees it on their page.", "მოწვევა გაიგზავნა. მოსწავლე მას თავის გვერდზე ნახავს.")}</p>`;
  },
  async post(d) {
    d.link = !!d.link; const r = await api("tasks", { method: "POST", body: d }); await loadTasks(); location.hash = "#task-" + r.id;
  }
};

document.addEventListener("submit", async e => {
  const f = e.target.closest("form[data-form]"); if (!f) return;
  e.preventDefault();
  const d = Object.fromEntries(new FormData(f).entries());
  if (f.querySelector('input[name="link"][type=checkbox]')) d.link = f.querySelector('input[name="link"][type=checkbox]').checked;
  const b = f.querySelector("button:not([type=button])"); if (b) b.disabled = true;
  const msgId = f.dataset.form === "invite" ? "msg-" + f.dataset.student : "msg";
  try { await forms[f.dataset.form](d, f); }
  catch (err) { say(err.msg || errText(err), msgId); }
  if (b && b.isConnected) b.disabled = false;
});

document.addEventListener("paste", e => {
  if (e.target.matches && e.target.matches("[data-nopaste]")) { e.preventDefault(); e.target.dataset.pastes = (+e.target.dataset.pastes || 0) + 1; say(L("Pasting is turned off in the interview. Type your answer.", "ინტერვიუში ჩასმა გამორთულია. პასუხი აკრიფე."));}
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
  if (b.id === "lang") { lang = lang === "ka" ? "en" : "ka"; store("et-lang", lang); return paint(true); }
  if (b.id === "theme") { theme = theme === "dark" ? "light" : "dark"; store("et-theme", theme); return header(); }
  if (b.dataset.f !== undefined) { filter = +b.dataset.f; return paint(true); }
  if (b.dataset.tab) { rTab = b.dataset.tab; return paint(true); }
  const act = b.dataset.act; if (!act || act === "attach") return;
  if (act === "demo") { const f = document.querySelector('[data-form="login"]'); f.elements.namedItem("email").value = b.dataset.email; f.elements.namedItem("password").value = "demo1234"; f.elements.namedItem("password").focus(); }
  if (act === "logout") { try { await api("logout", { method: "POST", body: {} }); } catch (err) {} tok = ""; me = null; extra = {}; store("et-token", null); location.hash = "#home"; header(); }
  if (act === "reload") paint(true);
  if (act === "next") { mgrErr = ""; paint(true); }
  if (act === "unattach" && tracking) { delete tracking.d.file; tracking.save(); document.getElementById("filemsg").textContent = ""; }
  if (act === "copy") { const i = $("#sharelink"); i.select(); try { await navigator.clipboard.writeText(i.value); } catch (err) { document.execCommand("copy"); } say(L("Copied. Paste it into a message to an employer.", "დაკოპირდა. ჩასვი დამსაქმებლისთვის გაგზავნილ შეტყობინებაში."), "copymsg"); }
  if (act === "download") { const t = T(b.dataset.id), url = URL.createObjectURL(new Blob([t.res.body], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = t.res.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  if (act === "file") { try { const f = await api("files/" + b.dataset.id); const bin = atob(f.data), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      window.open(URL.createObjectURL(new Blob([u8], { type: f.type })), "_blank", "noopener"); } catch (err) { alertMsg(errText(err)); } }
  if (act === "invite") { const box = document.getElementById("inv-" + b.dataset.id); box.innerHTML = inviteForm(b.dataset.id, b.dataset.name); b.remove(); }
  if (act === "deltask") { try { await api("tasks/" + b.dataset.id, { method: "DELETE" }); await loadTasks(); paint(true); } catch (err) { say(errText(err), "delmsg"); } }
});
const alertMsg = t => { const m = document.createElement("p"); m.className = "warn"; m.textContent = t; app.prepend(m); };

/* Live refresh: every 5 seconds ask the server if anything changed, and redraw pages that show live data.
   A page is not redrawn while someone is typing in it. */
const LIVE = h => h === "results" || h.startsWith("sub-") || h === "me" || h === "talent";
async function poll(quiet) {
  if (!me || document.hidden) return;
  try {
    const s = await api("summary");
    const changed = s.sig !== sig && !quiet; sig = s.sig;
    if (me.role === "employer" && s.live !== live) { live = s.live; header(); }
    const h = location.hash.slice(1), typing = document.activeElement && app.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (changed && LIVE(h) && !typing && !document.querySelector("details[open]")) paint(true);
  } catch (e) {}
}

window.addEventListener("hashchange", () => { mgrErr = ""; paint(false); });
(async function start() {
  header();
  app.innerHTML = `<section class="wrap band"><p class="wait">${L("Loading…", "იტვირთება…")}</p></section>`;
  try { DATA = await (await fetch("tasks.json")).json(); } catch (e) {}
  await Promise.all([loadMe(), loadTasks()]);
  await paint(false);
  await poll(true);
  setInterval(poll, 5000);
})();

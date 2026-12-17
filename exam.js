/* EduTech certified exam (loaded after app.js)
   1. The exam page: what happens, rules, privacy, demo payment and consent
   2. Setup: camera, whole-screen sharing, fullscreen
   3. Proctoring loop: images every 30 seconds, events (tab switches, fullscreen exits, pastes, camera or screen off)
   4. Work (timed), interview (timed questions), result
   The AI writes a new task for every exam, interviews the candidate, checks the images and gives the rating.
*/

const EX = { id: null, exam: null, cam: null, scr: null, camVid: null, scrVid: null, tick: null, frames: null, flush: null,
  events: [], warn: "", warnUntil: 0, hiddenAt: 0, off: {}, busy: false, err: "", qStart: 0, qIndex: -1, adraft: "" };
const exKey = id => "et-x-" + id;
const SHOT_SEC = 30;

/* ---------- 1. The exam page ---------- */
async function examIntro(topicId) {
  const t = TOP(topicId);
  if (!t) return `<section class="wrap band"><p class="warn">${L("This topic does not exist.", "ეს თემა არ არსებობს.")}</p></section>`;
  if (!me || me.role !== "student") return topicPage(topicId);
  const e = t.exam;
  return `<section class="wrap band"><a href="#t-${esc(t.id)}" class="small">← ${esc(tr(t.title))}</a>
    <h1 style="margin-top:10px">${L("Certified exam", "სერტიფიცირებული გამოცდა")}: ${esc(tr(t.title))}</h1>
    <p class="lead">${L("Like the Duolingo English Test, but for job skills. You do real work under exam conditions, explain it in an interview, and get a rating employers can trust.", "როგორც Duolingo-ს ინგლისურის ტესტი, ოღონდ სამსახურის უნარებისთვის. ნამდვილ სამუშაოს გამოცდის პირობებში ასრულებ, ინტერვიუში ხსნი და იღებ შეფასებას, რომელსაც დამსაქმებლები ენდობიან.")}</p>
    <div class="two"><div>
      <h2>${L("How it goes", "როგორ მიმდინარეობს")}</h2>
      <ol class="timeline">
        <li><b>${L("Setup, about 3 minutes", "მომზადება, დაახლოებით 3 წუთი")}</b>${L("Turn on your camera, share your whole screen and go fullscreen.", "ჩართე კამერა, გააზიარე მთელი ეკრანი და გადადი სრულ ეკრანზე.")}</li>
        <li><b>${L(`Work, ${e.min} minutes`, `მუშაობა, ${e.min} წუთი`)}</b>${L("The AI Employer writes a brand-new task just for you. Do it in the exam window. Pasting is turned off.", "AI დამსაქმებელი მხოლოდ შენთვის წერს სრულიად ახალ დავალებას. შეასრულე გამოცდის ფანჯარაში. ჩასმა გამორთულია.")}</li>
        <li><b>${L(`Interview, ${e.questions} questions`, `ინტერვიუ, ${e.questions} კითხვა`)}</b>${L(`Questions about your own work, ${e.qsec / 60} minutes each.`, `კითხვები შენსავე ნამუშევარზე, თითოეულზე ${e.qsec / 60} წუთი.`)}</li>
        <li><b>${L("Rating, about 1 minute", "შეფასება, დაახლოებით 1 წუთი")}</b>${L("The AI checks the work, the interview and the proctoring record, and gives a score from 0 to 100.", "AI ამოწმებს ნამუშევარს, ინტერვიუს და ზედამხედველობის ჩანაწერს და გაძლევს ქულას 0-დან 100-მდე.")}</li>
      </ol>
      <h2>${L("Rules", "წესები")}</h2>
      <ul>
        <li>${L("You must be alone, with your face visible the whole time.", "ოთახში მარტო უნდა იყო და სახე მთელი დროის განმავლობაში უნდა ჩანდეს.")}</li>
        <li>${L("No phone, books, notes, other tabs, other apps or AI tools. Only the exam may be on the screen.", "ტელეფონი, წიგნები, ჩანაწერები, სხვა ჩანართები, სხვა პროგრამები და AI ხელსაწყოები აკრძალულია. ეკრანზე მხოლოდ გამოცდა უნდა იყოს.")}</li>
        <li>${L("Stay in fullscreen. Leaving the page, turning off the camera or stopping screen sharing is recorded.", "დარჩი სრულ ეკრანზე. გვერდის დატოვება, კამერის გამორთვა ან ეკრანის გაზიარების შეწყვეტა ფიქსირდება.")}</li>
        <li>${L("Serious rule breaking means the result is withheld and no badge is given. The fee is not returned.", "სერიოზული დარღვევის შემთხვევაში შედეგი ჩერდება და ბეჯი არ გაიცემა. საფასური არ ბრუნდება.")}</li>
      </ul>
      <h2>${L("Scores and badges", "ქულები და ბეჯები")}</h2>
      <div class="levels"><div><b>90-100</b> ${L("Outstanding", "გამორჩეული")}</div><div><b>80-89</b> ${L("Strong", "ძლიერი")}</div><div><b>65-79</b> ${L("Job-ready", "მზადაა სამსახურისთვის")}</div><div><b>50-64</b> ${L("Foundation", "საბაზისო")}</div><div><b>0-49</b> ${L("Not yet, no badge", "ჯერ არა, ბეჯის გარეშე")}</div></div>
      <h2>${L("Your privacy", "შენი კონფიდენციალურობა")}</h2>
      <p class="small">${L("Every 30 seconds one camera image and one screen image are sent to EduTech. An AI proctor checks them during the exam. After grading, all images are deleted; only the written report is kept. The badge and the report are published on your profile.", "ყოველ 30 წამში კამერის ერთი და ეკრანის ერთი სურათი EduTech-ს ეგზავნება. გამოცდის დროს მათ AI ზედამხედველი ამოწმებს. შეფასების შემდეგ ყველა სურათი იშლება; რჩება მხოლოდ წერილობითი ანგარიში. ბეჯი და ანგარიში შენს პროფილზე ქვეყნდება.")}</p>
    </div><aside class="side"><form class="brief form" data-form="exampay" data-topic="${esc(t.id)}">
      <div class="small muted">${L("EduTech certified exam", "EduTech სერტიფიცირებული გამოცდა")}</div><h3 style="margin:0">${esc(tr(t.title))}</h3>
      <div class="price"><b>${e.price} ₾</b><span class="small">${L("3 attempts", "3 ცდა")}</span></div>
      <p class="small" style="margin:0">${L("One payment gives you 3 attempts. If you fail, you can retake the exam for free.", "ერთი გადახდა 3 ცდას გაძლევს. თუ ვერ ჩააბარე, გამოცდის თავიდან ჩაბარება უფასოა.")}</p>
      <p class="small muted" style="margin:0">${L("You need a computer with a camera, Chrome or Edge, and a quiet room. Plan about 45 minutes.", "დაგჭირდება კომპიუტერი კამერით, Chrome ან Edge და წყნარი ოთახი. გამოყავი დაახლოებით 45 წუთი.")}</p>
      <label class="inline"><input type="checkbox" name="c1" required> ${L("I agree to camera and screen recording and AI proctoring as described.", "ვეთანხმები კამერისა და ეკრანის ჩაწერას და AI ზედამხედველობას, როგორც აღწერილია.")}</label>
      <label class="inline"><input type="checkbox" name="c2" required> ${L("I will work alone, without phones, notes, other tabs or AI tools.", "ვიმუშავებ მარტო, ტელეფონის, ჩანაწერების, სხვა ჩანართებისა და AI ხელსაწყოების გარეშე.")}</label>
      <p class="warn" id="msg"></p>
      <button class="btn hib">${L(`Pay ${e.price} ₾ and continue`, `გადაიხადე ${e.price} ₾ და გააგრძელე`)}</button>
      <p class="small muted" style="margin:0">${L("Demo mode: no real money is charged.", "სადემონსტრაციო რეჟიმი: ნამდვილი თანხა არ ჩამოიჭრება.")}</p></form></aside></div></section>`;
}
window.examForms = {
  async exampay(d, f) {
    if (!d.c1 || !d.c2) throw Object.assign(new Error(), { code: "payment" });
    const r = await api("exams", { method: "POST", body: { topic: f.dataset.topic, pay: { demo: true }, consent: true, lang } });
    location.hash = "#x-" + r.id;
  },
  async xsubmit(d, f) { await submitWork(false); },
  async xanswer(d, f) { await sendAnswer(false); }
};

/* ---------- 2. Setup ---------- */
async function examPage(id) {
  if (!me) return login();
  try { EX.exam = (await api("exams/" + encodeURIComponent(id))).exam; } catch (e) { return `<section class="wrap band"><p class="warn">${L("This exam does not exist.", "ეს გამოცდა არ არსებობს.")}</p></section>`; }
  if (EX.id !== id) { stopAll(); Object.assign(EX, { id, events: [], warn: "", err: "", qIndex: -1, adraft: "", prep: null }); }
  return `<section class="wrap band" id="exam"></section>`;
}
function examWire() { examRender(); }
const live = s => s && s.readyState === "live";
const streamsOk = () => EX.cam && EX.scr && live(EX.cam.getVideoTracks()[0]) && live(EX.scr.getVideoTracks()[0]);
const examLive = () => EX.exam && EX.id && ["task", "interview"].includes(EX.exam.status) && streamsOk();
const examActive = () => examLive() && location.hash === "#x-" + EX.id;
function examRender() {
  const box = document.getElementById("exam"); if (!box || !EX.exam) return;
  const s = EX.exam.status;
  document.body.classList.toggle("exam-mode", ["paid", "task", "interview"].includes(s));
  if (s === "done" || s === "invalid") { stopAll(); box.innerHTML = resultView(); return; }
  if (s === "paid" && !EX.prep) EX.prep = api("exams/" + EX.id + "/prepare", { method: "POST", body: {} }).catch(e => e);
  if (s === "paid" || !streamsOk()) { box.innerHTML = setupView(s !== "paid"); attachPreviews(); return; }
  box.innerHTML = bar() + (s === "task" ? workView() : interviewView());
  attachPreviews();
  if (s === "task") { const w = box.querySelector("[name=work]"); if (w && !w.value) w.focus({ preventScroll: true }); }
  if (s === "interview") { const last = EX.exam.chat[EX.exam.chat.length - 1]; if (!last || last.a) nextStep(); else { const a = box.querySelector("[name=a]"); if (a) a.focus({ preventScroll: true }); } }
}
function setupView(reconnect) {
  const t = TOP(EX.exam.topic), camOk = EX.cam && live(EX.cam.getVideoTracks()[0]), scrOk = EX.scr && live(EX.scr.getVideoTracks()[0]);
  return `<h1>${reconnect ? L("Reconnect to continue your exam", "გამოცდის გასაგრძელებლად თავიდან დაუკავშირდი") : L("Exam setup", "გამოცდის მომზადება")}</h1>
    <p class="lead">${esc(tr(t.title))}${reconnect ? " · " + L("The timer keeps running.", "დრო გრძელდება.") : ""}</p>
    <div class="setup">
      <div class="brief"><h3>1. ${L("Camera", "კამერა")} ${camOk ? "✓" : ""}</h3><p class="small muted">${L("Sit in good light, face the screen.", "დაჯექი კარგ განათებაზე, სახით ეკრანისკენ.")}</p>
        <video class="pv big" data-src="cam" muted playsinline autoplay></video>${camOk ? "" : `<button class="btn" data-act="x-cam">${L("Turn on the camera", "კამერის ჩართვა")}</button>`}</div>
      <div class="brief"><h3>2. ${L("Whole screen", "მთელი ეკრანი")} ${scrOk ? "✓" : ""}</h3><p class="small muted">${L("In the window that opens, choose Entire screen, not a tab or a window.", "გახსნილ ფანჯარაში აირჩიე მთელი ეკრანი და არა ჩანართი ან ფანჯარა.")}</p>
        <video class="pv big" data-src="scr" muted playsinline autoplay></video>${scrOk ? "" : `<button class="btn" data-act="x-scr">${L("Share the whole screen", "მთელი ეკრანის გაზიარება")}</button>`}</div>
      <div class="brief"><h3>3. ${L("Ready", "მზადყოფნა")}</h3><ul class="small"><li>${L("Phone away, door closed.", "ტელეფონი შორს, კარი დაკეტილი.")}</li><li>${L("Close other tabs and apps.", "დახურე სხვა ჩანართები და პროგრამები.")}</li><li>${L("The exam opens in fullscreen.", "გამოცდა სრულ ეკრანზე გაიხსნება.")}</li></ul>
        <button class="btn hib" data-act="x-start" ${camOk && scrOk ? "" : "disabled"}>${reconnect ? L("Continue the exam", "გამოცდის გაგრძელება") : L("Start the exam", "გამოცდის დაწყება")}</button></div>
    </div><p class="warn" id="msg">${EX.err}</p>`;
}
function attachPreviews() {
  document.querySelectorAll("video[data-src]").forEach(v => { const s = v.dataset.src === "cam" ? EX.cam : EX.scr; if (s && v.srcObject !== s) { v.srcObject = s; playSafe(v); } });
}
function playSafe(v) { try { const p = v.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
function hiddenVideo(stream) { const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.srcObject = stream; playSafe(v); return v; }
async function camOn() {
  const s = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false });
  EX.cam = s; EX.camVid = hiddenVideo(s);
  s.getVideoTracks()[0].addEventListener("ended", () => mediaLost("cam"));
  back("cam");
}
async function scrOn() {
  const s = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: "monitor" }, audio: false });
  const set = s.getVideoTracks()[0].getSettings();
  if (set.displaySurface && set.displaySurface !== "monitor") { s.getTracks().forEach(t => t.stop()); throw Object.assign(new Error(), { msg: L("Please choose Entire screen, not a tab or a window.", "აირჩიე მთელი ეკრანი და არა ჩანართი ან ფანჯარა.") }); }
  EX.scr = s; EX.scrVid = hiddenVideo(s);
  s.getVideoTracks()[0].addEventListener("ended", () => mediaLost("screen"));
  back("screen");
}
function back(kind) { if (EX.off[kind]) { ev(kind === "cam" ? "cam_off" : "screen_off", Math.round((Date.now() - EX.off[kind]) / 1000)); delete EX.off[kind]; } }
function mediaLost(kind) { if (!examActive()) return; EX.off[kind] = Date.now(); examRender(); }
async function startExam() {
  try { if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); } catch (e) {}
  if (EX.exam.status === "paid") {
    document.getElementById("exam").innerHTML = `<div class="brief" style="margin-top:30px"><div class="msg m">${ai()}<div><p>${L("The AI Employer is writing a new task for you…", "AI დამსაქმებელი შენთვის ახალ დავალებას წერს…")}</p><p class="typing"><i></i><i></i><i></i></p></div></div></div>`;
    try {
      await EX.prep;
      for (let i = 0; i < 40; i++) {
        const r = await api("exams/" + EX.id + "/start", { method: "POST", body: {} });
        if (r.exam) { EX.exam = r.exam; break; }
        await new Promise(ok => setTimeout(ok, 3000));
      }
      EX.err = "";
    } catch (e) { EX.err = errText(e); }
  } else ev("reconnect");
  startLoops();
  examRender();
}

/* ---------- 3. Proctoring loop ---------- */
function ev(type, sec, note) { EX.events.push({ t: new Date().toISOString(), type, sec: sec || 0, note: note || "" }); }
async function flushEvents() {
  if (!EX.events.length || !EX.id) return;
  const batch = EX.events.splice(0, EX.events.length);
  try { await api("exams/" + EX.id + "/events", { method: "POST", body: { events: batch } }); } catch (e) { EX.events.unshift(...batch); }
}
function shot(video, maxW, q) {
  if (!video || !video.videoWidth) return "";
  const k = Math.min(1, maxW / video.videoWidth), c = document.createElement("canvas");
  c.width = Math.round(video.videoWidth * k); c.height = Math.round(video.videoHeight * k);
  c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", q).split(",")[1];
}
async function sendFrames() {
  if (!examActive()) return;
  let screen = shot(EX.scrVid, 1280, 0.5);
  if (screen.length > 500000) screen = shot(EX.scrVid, 900, 0.45);
  try {
    const r = await api("exams/" + EX.id + "/frames", { method: "POST", body: { cam: shot(EX.camVid, 320, 0.6), screen } });
    if (r.warn) { EX.warn = r.warn; EX.warnUntil = Date.now() + 20000; updateBar(); }
  } catch (e) {}
}
function startLoops() {
  stopLoops();
  EX.tick = setInterval(onTick, 1000);
  EX.frames = setInterval(sendFrames, SHOT_SEC * 1000);
  EX.flush = setInterval(flushEvents, 10000);
  setTimeout(sendFrames, 1500);
}
function stopLoops() { clearInterval(EX.tick); clearInterval(EX.frames); clearInterval(EX.flush); }
function stopAll() {
  stopLoops(); flushEvents();
  [EX.cam, EX.scr].forEach(s => s && s.getTracks().forEach(t => t.stop()));
  EX.cam = EX.scr = EX.camVid = EX.scrVid = null;
  document.body.classList.remove("exam-mode");
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
}
document.addEventListener("visibilitychange", () => {
  if (!examActive()) return;
  if (document.hidden) EX.hiddenAt = Date.now();
  else if (EX.hiddenAt) { ev("hidden", Math.round((Date.now() - EX.hiddenAt) / 1000)); EX.hiddenAt = 0; EX.warn = L("Leaving the exam page is recorded.", "გამოცდის გვერდის დატოვება ფიქსირდება."); EX.warnUntil = Date.now() + 10000; updateBar(); }
});
document.addEventListener("fullscreenchange", () => {
  if (!examActive() || !streamsOk()) return;
  if (!document.fullscreenElement) { ev("fs_exit"); showOverlay(); } else hideOverlay();
});
window.addEventListener("beforeunload", e => { if (examActive()) { e.preventDefault(); e.returnValue = ""; } });
function examPaste() { if (examActive()) ev("paste"); }
function examLeave() {
  if (!EX.exam) return false;
  if (examLive() && location.hash !== "#x-" + EX.id) {
    history.replaceState(null, "", "#x-" + EX.id);
    EX.warn = L("You cannot leave during the exam.", "გამოცდის დროს გასვლა შეუძლებელია."); EX.warnUntil = Date.now() + 8000; updateBar();
    return true;
  }
  if (!location.hash.startsWith("#x-")) { stopAll(); EX.exam = null; EX.id = null; }
  return false;
}
function showOverlay() {
  if (document.getElementById("xov")) return;
  document.body.insertAdjacentHTML("beforeend", `<div id="xov" class="overlay"><div class="brief"><h2>${L("Return to fullscreen", "დაბრუნდი სრულ ეკრანზე")}</h2><p>${L("The exam must stay in fullscreen. Leaving it was recorded.", "გამოცდა სრულ ეკრანზე უნდა დარჩეს. გასვლა დაფიქსირდა.")}</p><button class="btn hib" data-act="x-fs">${L("Back to fullscreen", "სრულ ეკრანზე დაბრუნება")}</button></div></div>`);
}
function hideOverlay() { const o = document.getElementById("xov"); if (o) o.remove(); }

/* ---------- 4. Work, interview, result ---------- */
function bar() {
  return `<div class="xbar" id="xbar"><span class="rec">● REC</span><video class="pv" data-src="cam" muted playsinline autoplay></video>
    <span class="xstage">${EX.exam.status === "task" ? L("Work", "მუშაობა") : L("Interview", "ინტერვიუ")}</span><span class="xclock" id="xclock">--:--</span><span class="xwarn" id="xwarn"></span></div>`;
}
function updateBar() {
  const w = document.getElementById("xwarn"); if (w) w.textContent = Date.now() < EX.warnUntil ? EX.warn : "";
  const c = document.getElementById("xclock"); if (!c || !EX.exam) return;
  const left = remaining(); c.textContent = mmss(left); c.classList.toggle("over", left <= 60);
}
function remaining() {
  if (EX.exam.status === "task") return (new Date(EX.exam.ends) - Date.now()) / 1000;
  const t = TOP(EX.exam.topic).exam.qsec;
  return EX.qStart ? t - (Date.now() - EX.qStart) / 1000 : t;
}
function onTick() {
  if (!examActive()) return;
  updateBar();
  if (EX.busy) return;
  if (EX.exam.status === "task" && remaining() <= 0) submitWork(true);
  if (EX.exam.status === "interview" && EX.qStart && remaining() <= 0 && document.querySelector('[data-form="xanswer"]')) sendAnswer(true);
}
function workView() {
  const t = EX.exam.task, d = load(exKey(EX.id), { work: "", notes: "" });
  return `<div class="two xwork"><div>
    <div class="small muted">${esc(t.company)} · ${L("exam task", "საგამოცდო დავალება")}</div><h1>${esc(t.title)}</h1>
    ${t.context.map(p => `<p>${esc(p)}</p>`).join("")}
    ${t.deliver && t.deliver.length ? `<h3>${L("Deliver", "ჩააბარე")}</h3><ul>${t.deliver.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
    ${t.material ? `<h3>${L("Material", "მასალა")}</h3><pre class="pre res ${t.code ? "code" : ""}">${esc(t.material)}</pre>` : ""}
    <form class="form" data-form="xsubmit" style="margin-top:20px">
      <label>${esc(t.work_label || L("Your work", "შენი ნამუშევარი"))}<textarea name="work" rows="14" class="${t.code ? "code" : ""}" spellcheck="false" data-nopaste data-xd>${esc(d.work)}</textarea></label>
      <label>${L("Explain your approach in a few sentences", "რამდენიმე წინადადებით ახსენი შენი მიდგომა")}<textarea name="notes" rows="4" data-nopaste data-xd>${esc(d.notes)}</textarea></label>
      <p class="warn" id="msg">${EX.err}</p><div><button class="btn hib">${L("Hand in my work", "ნამუშევრის ჩაბარება")}</button></div></form></div>
    <aside class="side"><div class="brief"><h3>${L("How it is scored", "როგორ ფასდება")}</h3>${t.crit.map(c => `<div class="check"><span class="box">✓</span><div><b>${esc(c[0])}</b><div class="small muted">${esc(c[1])}</div></div></div>`).join("")}
      <p class="small muted">${L("Pasting is off. When the time ends, your work is handed in automatically.", "ჩასმა გამორთულია. დროის ამოწურვისას ნამუშევარი ავტომატურად ჩაბარდება.")}</p></div></aside></div>`;
}
document.addEventListener("input", e => {
  if (e.target.matches && e.target.matches("[data-xd]") && EX.id) { const f = e.target.form, d = { work: f.elements.namedItem("work").value, notes: f.elements.namedItem("notes").value }; store(exKey(EX.id), d); }
  if (e.target.matches && e.target.matches("[data-xa]")) EX.adraft = e.target.value;
});
async function submitWork(auto) {
  if (EX.busy) return;
  const d = load(exKey(EX.id), { work: "", notes: "" });
  if (!auto && !d.work.trim()) { say(L("Write your work first.", "ჯერ ნამუშევარი დაწერე.")); return; }
  EX.busy = true;
  const box = document.getElementById("exam");
  box.innerHTML = bar() + `<div class="brief" style="margin-top:30px"><div class="msg m">${ai()}<div><p>${auto ? L("Time is up. Your work was handed in.", "დრო ამოიწურა. ნამუშევარი ჩაბარდა.") + " " : ""}${L("The AI Employer is reading your work and preparing the first question…", "AI დამსაქმებელი კითხულობს შენს ნამუშევარს და პირველ კითხვას ამზადებს…")}</p><p class="typing"><i></i><i></i><i></i></p></div></div></div>`;
  attachPreviews();
  await flushEvents();
  const started = EX.exam.started ? new Date(EX.exam.started) : Date.now();
  try { EX.exam = (await api("exams/" + EX.id + "/submit", { method: "POST", body: { ans: d, trace: { min: Math.round((Date.now() - started) / 60000), pastes: EX.events.filter(x => x.type === "paste").length } } })).exam; EX.err = ""; }
  catch (e) { EX.err = errText(e); try { EX.exam = (await api("exams/" + EX.id)).exam; } catch (e2) {} }
  EX.busy = false;
  examRender();
}
function interviewView() {
  const chat = EX.exam.chat, total = TOP(EX.exam.topic).exam.questions, last = chat[chat.length - 1], open = last && !last.a;
  if (open && EX.qIndex !== chat.length) { EX.qIndex = chat.length; EX.qStart = Date.now(); EX.adraft = ""; }
  return `<div class="narrow" style="max-width:760px"><h1>${L("Interview", "ინტერვიუ")}</h1>
    <p class="small muted">${L("Answer in your own words. Each question has a time limit. Pasting is off.", "უპასუხე საკუთარი სიტყვებით. ყოველ კითხვას დროის ლიმიტი აქვს. ჩასმა გამორთულია.")}</p>
    ${chatHtml(chat, total, !open && !EX.err)}
    ${open ? `<form class="form" data-form="xanswer"><textarea name="a" rows="5" maxlength="3000" data-nopaste data-xa>${esc(EX.adraft)}</textarea><p class="warn" id="msg"></p><div><button class="btn hib">${L("Send answer", "პასუხის გაგზავნა")}</button></div></form>`
      : EX.err ? `<p class="warn">${EX.err}</p><button class="btn" data-act="x-next">${L("Try again", "თავიდან ცდა")}</button>`
      : `<p class="wait">${chat.length >= total ? L("The AI is analysing your exam. This takes about a minute…", "AI აანალიზებს შენს გამოცდას. ამას დაახლოებით ერთი წუთი სჭირდება…") : L("The AI Employer is thinking…", "AI დამსაქმებელი ფიქრობს…")}</p>`}</div>`;
}
async function sendAnswer(auto) {
  if (EX.busy) return;
  const ta = document.querySelector('[data-form="xanswer"] textarea'); if (!ta) return;
  const a = ta.value.trim();
  if (!auto && a.length < 2) { say(L("Write an answer first.", "ჯერ პასუხი დაწერე.")); return; }
  EX.busy = true; ta.readOnly = true;
  const sec = Math.round((Date.now() - EX.qStart) / 1000), pastes = +ta.dataset.pastes || 0;
  EX.exam.chat[EX.exam.chat.length - 1].a = a || "(no answer)";
  examRenderKeep();
  await flushEvents();
  try { EX.exam = (await api("exams/" + EX.id + "/answer", { method: "POST", body: { a: a || "(no answer)", sec, pastes } })).exam; EX.err = ""; }
  catch (e) { EX.err = errText(e); try { EX.exam = (await api("exams/" + EX.id)).exam; } catch (e2) {} }
  EX.busy = false; EX.qStart = 0;
  examRender();
}
function examRenderKeep() { const box = document.getElementById("exam"); if (box) { box.innerHTML = bar() + interviewView(); attachPreviews(); updateBar(); } }
async function nextStep() {
  if (EX.busy || EX.err) return;
  EX.busy = true;
  try { EX.exam = (await api("exams/" + EX.id + "/next", { method: "POST", body: {} })).exam; EX.err = ""; }
  catch (e) { EX.err = errText(e); }
  EX.busy = false;
  examRender();
}
function resultView() {
  const x = EX.exam, r = x.result || {}, t = TOP(x.topic), task = x.task || { crit: [] };
  if (x.status === "invalid") return `<div class="narrow" style="max-width:760px"><h1>${L("Result withheld", "შედეგი შეჩერებულია")}</h1>
    <p class="lead">${L("The proctoring record showed serious rule breaking, so no score or badge is published.", "ზედამხედველობის ჩანაწერში სერიოზული დარღვევა გამოჩნდა, ამიტომ ქულა და ბეჯი არ ქვეყნდება.")}</p>
    ${r.flags && r.flags.length ? `<ul>${r.flags.map(f => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}<p>${x.pay && x.pay.of && x.pay.attempt < x.pay.of ? `<button class="btn hib" data-act="x-retake" data-id="${esc(x.id)}" data-topic="${esc(x.topic)}">${L(`Retake for free (${x.pay.of - x.pay.attempt} left)`, `თავიდან ჩაბარება უფასოდ (დარჩა ${x.pay.of - x.pay.attempt})`)}</button> ` : `<a class="btn hib" href="#exam-${esc(x.topic)}">${L(`Pay ${t.exam.price} ₾ for 3 more attempts`, `გადაიხადე ${t.exam.price} ₾ კიდევ 3 ცდისთვის`)}</a> `}<a class="btn ghost" href="#t-${esc(x.topic)}">${L("Back to the topic", "თემაზე დაბრუნება")}</a></p></div>`;
  const badge = r.badge, left = x.pay && x.pay.of ? x.pay.of - (x.pay.attempt || 1) : 0;
  const retake = left > 0 ? `<button class="btn ${badge ? "ghost" : "hib"}" data-act="x-retake" data-id="${esc(x.id)}" data-topic="${esc(x.topic)}">${L(`Retake for free (${left} left)`, `თავიდან ჩაბარება უფასოდ (დარჩა ${left})`)}</button>`
    : `<a class="btn ${badge ? "ghost" : "hib"}" href="#exam-${esc(x.topic)}">${L(`All 3 attempts used. Pay ${t.exam.price} ₾ for 3 more`, `3-ვე ცდა გამოყენებულია. გადაიხადე ${t.exam.price} ₾ კიდევ 3 ცდისთვის`)}</a>`;
  return `<div class="two"><div><div class="small muted">${L("Certified exam result", "სერტიფიცირებული გამოცდის შედეგი")} · ${esc(tr(t.title))}</div>
    <h1>${badge ? L("You earned a badge!", "ბეჯი მოიპოვე!") : L("No badge this time", "ამჯერად ბეჯის გარეშე")}</h1>
    <div class="meta">${integ(r.integrity)}${badge ? `<span class="chip">ID ${esc(badge)}</span>` : ""}${r.test ? `<span class="chip s-fix">${L("Test mode", "სატესტო რეჟიმი")}</span>` : ""}${x.pay && x.pay.of ? `<span class="chip">${L("Attempt", "ცდა")} ${x.pay.attempt || 1}/${x.pay.of}</span>` : ""}</div>
    <h3>${L("Feedback", "უკუკავშირი")}</h3><p class="q">${esc(r.feedback)}</p>
    ${r.strengths && r.strengths.length ? `<h3>${L("Strengths", "ძლიერი მხარეები")}</h3><ul>${r.strengths.map(s => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
    ${r.improve && r.improve.length ? `<h3>${L("To improve", "გასაუმჯობესებელი")}</h3><ul>${r.improve.map(s => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
    ${r.flags && r.flags.length ? `<h3>${L("Proctoring notes", "ზედამხედველობის შენიშვნები")}</h3><ul class="small">${r.flags.map(f => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
    <p>${badge ? `<a class="btn hib" href="#r-${esc(x.id)}">${L("See the public report", "საჯარო ანგარიშის ნახვა")}</a> <a class="btn ghost" href="#me">${L("My profile", "ჩემი პროფილი")}</a> ${retake}` : `${retake} <a class="btn ghost" href="#t-${esc(x.topic)}">${L("Practise first", "ჯერ ივარჯიშე")}</a>`}</p></div>
    <aside class="side"><div class="brief"><div class="lvl">${esc(tr(r.level || ""))}</div><div class="score">${x.score ?? "-"}</div><p class="small muted" style="margin-top:0">${L("out of 100", "100-დან")}</p>
      ${r.scores ? bars(task.crit.map((c, i) => [c[0], r.scores[i], 5]).concat([[L("Interview", "ინტერვიუ"), r.interview, 10]])) : ""}</div></aside></div>`;
}
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act^='x-']"); if (!b) return;
  const act = b.dataset.act;
  try {
    if (act === "x-cam") { b.disabled = true; await camOn(); EX.err = ""; examRender(); }
    if (act === "x-scr") { b.disabled = true; await scrOn(); EX.err = ""; examRender(); }
    if (act === "x-start") { b.disabled = true; await startExam(); }
    if (act === "x-fs") { await document.documentElement.requestFullscreen(); hideOverlay(); }
    if (act === "x-next") { EX.err = ""; examRender(); }
    if (act === "x-retake") { b.disabled = true; const r = await api("exams", { method: "POST", body: { topic: b.dataset.topic, retake: b.dataset.id, consent: true, lang } }); location.hash = "#x-" + r.id; }
  } catch (err) {
    EX.err = err.msg || (err.name === "NotAllowedError" ? L("Permission was not given. Allow it in the browser and try again.", "ნებართვა არ მიცემულა. დაუშვი ბრაუზერში და სცადე თავიდან.") : errText(err));
    b.disabled = false; say(EX.err);
  }
});

/* EduTech backend (Cloudflare Pages, advanced mode)
   Every request to /api/... is answered here. Everything else is a static file of the site.
   Data lives in a D1 database bound to this project as DB. Tables are created on first use.
   The AI Teacher, AI Employer and AI Proctor use the Claude API. The key is a secret named
   ANTHROPIC_API_KEY in the Cloudflare project settings and never reaches the browser.

   Sections
   1. Settings and grading notes for the practice tasks
   2. Database tables and demo data
   3. Helpers: replies, ids, passwords, sessions, tasks, topics, Claude
   4. Practice: the AI Employer interview
   5. Learn: the AI Teacher
   6. Certified exam: generated task, AI proctor, interview, rating, badge
   7. API routes
*/

const ATTEMPTS = 3;           // one exam payment covers 3 attempts
const PASS = 70;            // practice work counts as passed at 70% or more
const QUESTIONS = 3;        // interview questions in practice
const MAX_TRIES = 4;        // practice submissions per task per student
const LIMITS = { practice: 40, learn: 150 };  // per student per day: Manager calls, Teacher messages (exams: no daily limit)
const FILE_MAX = 700000;    // biggest attachment in bytes
const FRAME_MAX = 400000;   // biggest proctoring image
const MODEL = "claude-sonnet-5-5";
const PROCTOR_MODEL = "claude-haiku-5-5";
const RESET_HASH = "1bbcd52f042191e3c5b349bffd62d6464979170ac8b4f43ee87d2982f4e113e1";
const LEVELS = [[90, "Outstanding|გამორჩეული"], [80, "Strong|ძლიერი"], [65, "Job-ready|მზადაა სამსახურისთვის"], [50, "Foundation|საბაზისო"], [0, "Not yet|ჯერ არა"]];
const levelOf = s => LEVELS.find(l => s >= l[0])[1];

/* ---------- 1. Grading notes for the practice tasks (students never see these) ---------- */
const KEYS = {
  data: `Correct answers: 4 duplicate rows removed. Revenue after cleaning: 902.5 GEL (76 orders, average order 11.88 GEL). Best seller by quantity: Latte (43). By revenue: Latte (279.5 GEL). Best weekday: Sunday (236 GEL). Weakest day: Wednesday (76.5 GEL). Least sold: Lemonade (9, 63 GEL).
Missing prices: order 1009 Lemonade = 7, order 1034 Croissant = 5.
Good recommendations: a Latte + Croissant combo (the two top products) and a Wednesday promotion (weakest day).|სწორი პასუხები: წაიშალა 4 დუბლიკატი. შემოსავალი გასუფთავების შემდეგ: 902.5 ლარი (76 შეკვეთა, საშუალო შეკვეთა 11.88 ლარი). რაოდენობით ყველაზე გაყიდვადი: ლატე (43). შემოსავლით: ლატე (279.5 ლარი). საუკეთესო დღე: კვირა (236 ლარი). ყველაზე სუსტი დღე: ოთხშაბათი (76.5 ლარი). ყველაზე ნაკლებად გაყიდული: ლიმონათი (9, 63 ლარი).
დაკარგული ფასები: შეკვეთა 1009 ლიმონათი = 7, შეკვეთა 1034 კრუასანი = 5.
კარგი რეკომენდაციები: ლატე + კრუასანის კომბო (ორი ყველაზე გაყიდვადი) და ოთხშაბათის აქცია (ყველაზე სუსტი დღე).`,
  web: `Open the live link and test the form: age 12 and age 20 must be rejected, the email "abc" must be rejected, an empty name must be rejected, and each error must show next to its field. A correct sign-up hides the form and thanks the person by name.
Make the browser window narrow (about 360px) or open it on a phone: there should be no sideways scrolling.
Check the details are exact: Saturday 16 January 2027, 16:00 to 17:30, 12 Tsereteli St, Kutaisi, "The Little Prince". Open the code link: real labels on inputs, readable structure.|გახსენი ბმული და შეამოწმე ფორმა: ასაკი 12 და 20 უნდა უარყოს, ელფოსტა „abc“ უნდა უარყოს, ცარიელი სახელი უნდა უარყოს, და თითოეული შეცდომა თავისი ველის გვერდით უნდა გამოჩნდეს. სწორი რეგისტრაციისას ფორმა იმალება და გვერდი ადამიანს სახელით უხდის მადლობას.
ბრაუზერის ფანჯარა დაავიწროვე (დაახლოებით 360px) ან ტელეფონით გახსენი: გვერდითი სქროლი არ უნდა იყოს.
შეამოწმე, რომ დეტალები ზუსტია: შაბათი, 16 იანვარი 2027, 16:00-17:30, წერეთლის ქ. 12, ქუთაისი, „პატარა პრინცი“. გახსენი კოდის ბმული: ველებს ნამდვილი ლეიბლები აქვს, სტრუქტურა იკითხება.`,
  js: `There are 4 bugs. (1) tipPercent is a whole number (10 means 10%), so the tip must be total * tipPercent / 100. (2) Order of operations: total + tip / people divides only the tip; it must be (total + tip) / people. (3) if (people = 0) assigns instead of comparing; it must be === 0 (better: people <= 0 or not a number). (4) input .value is always text, so the values must be turned into numbers with Number() or parseFloat(); otherwise total + tip joins strings. Correct results: 45 GEL, 3 people, 10% tip gives 16.50 each; 100 GEL, 4 people, 0% gives 25.00; 0 people shows the message. Good answers also handle empty or negative input.|ოთხი შეცდომაა. (1) tipPercent მთელი რიცხვია (10 ნიშნავს 10%-ს), ამიტომ ჩაის ფული უნდა იყოს total * tipPercent / 100. (2) მოქმედებების რიგი: total + tip / people მხოლოდ ჩაის ფულს ყოფს; უნდა იყოს (total + tip) / people. (3) if (people = 0) ანიჭებს და არ ადარებს; უნდა იყოს === 0 (უკეთესია people <= 0 ან რიცხვის შემოწმება). (4) ველის .value ყოველთვის ტექსტია, ამიტომ Number()-ით ან parseFloat()-ით რიცხვად უნდა გადაიქცეს, თორემ total + tip სტრიქონებს აერთებს. სწორი შედეგები: 45 ლარი, 3 ადამიანი, 10% = 16.50 თითოეულზე; 100 ლარი, 4 ადამიანი, 0% = 25.00; 0 ადამიანი = შეტყობინება. კარგი პასუხი ცარიელ და უარყოფით მონაცემებსაც ამოწმებს.`,
  py: `Correct results for today's orders (delivered only): revenue 656 GEL; boxes per city: Kutaisi 12, Zestaponi 8, Tskaltubo 6, Samtredia 3; cancelled orders: 3; top city: Kutaisi (12 boxes). Order 9 is pending and must not be counted. Check that nothing is hard-coded, that it uses boxes * price, and that an empty list returns 0 revenue and no top city (or None) without crashing.|სწორი შედეგები დღევანდელ შეკვეთებზე (მხოლოდ მიწოდებული): შემოსავალი 656 ლარი; ყუთები ქალაქებით: Kutaisi 12, Zestaponi 8, Tskaltubo 6, Samtredia 3; გაუქმებული შეკვეთები: 3; საუკეთესო ქალაქი: Kutaisi (12 ყუთი). შეკვეთა 9 pending სტატუსშია და არ ითვლება. შეამოწმე, რომ არაფერი წერია ხელით, გამოიყენება boxes * price და ცარიელი სია აბრუნებს 0 შემოსავალს და საუკეთესო ქალაქის გარეშე (ან None) ისე, რომ არ ფუჭდება.`,
  sql: `Correct answers: 1) 28 copies. 2) fantasy 308, novel 180, poetry 105, science 95, sci-fi 90 (GEL). 3) The Little Prince (10 copies). 4) Kutaisi Stories (never sold). 5) December 2026 revenue: 493 GEL. Good queries: SUM(qty); JOIN books ON books.id = sales.book_id with GROUP BY genre ORDER BY revenue DESC; GROUP BY book ORDER BY SUM(qty) DESC LIMIT 1; LEFT JOIN ... WHERE sales.id IS NULL or NOT IN; WHERE sold_on LIKE '2026-12%' or BETWEEN dates. A good tip: order more fantasy and The Little Prince, or discount Kutaisi Stories.|სწორი პასუხები: 1) 28 ეგზემპლარი. 2) fantasy 308, novel 180, poetry 105, science 95, sci-fi 90 (ლარი). 3) The Little Prince (10 ეგზემპლარი). 4) Kutaisi Stories (არასდროს გაყიდულა). 5) 2026 წლის დეკემბრის შემოსავალი: 493 ლარი. კარგი მოთხოვნები: SUM(qty); JOIN books ON books.id = sales.book_id GROUP BY genre ORDER BY შემოსავალი DESC; GROUP BY წიგნი ORDER BY SUM(qty) DESC LIMIT 1; LEFT JOIN ... WHERE sales.id IS NULL ან NOT IN; WHERE sold_on LIKE '2026-12%' ან თარიღების BETWEEN. კარგი რჩევა: მეტი ფენტეზი და The Little Prince შეუკვეთოს, ან Kutaisi Stories-ზე ფასდაკლება გააკეთოს.`
};

/* ---------- 2. Database tables and demo data ---------- */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, role TEXT NOT NULL, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, salt TEXT NOT NULL, pass TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}', created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id TEXT NOT NULL, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, data TEXT NOT NULL, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS subs(id TEXT PRIMARY KEY, task_id TEXT NOT NULL, student_id TEXT NOT NULL, status TEXT NOT NULL, score INTEGER, data TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS certs(id TEXT PRIMARY KEY, sub_id TEXT UNIQUE NOT NULL, student_id TEXT NOT NULL, task_id TEXT NOT NULL, title TEXT NOT NULL, score INTEGER NOT NULL, reviewer TEXT NOT NULL, company TEXT NOT NULL, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS invites(id TEXT PRIMARY KEY, employer_id TEXT NOT NULL, student_id TEXT NOT NULL, msg TEXT NOT NULL, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS usage2(user_id TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(user_id, day, kind))`,
  `CREATE TABLE IF NOT EXISTS lessons(id TEXT PRIMARY KEY, student_id TEXT NOT NULL, topic TEXT NOT NULL, unit INTEGER NOT NULL, status TEXT NOT NULL, data TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS exams(id TEXT PRIMARY KEY, student_id TEXT NOT NULL, topic TEXT NOT NULL, status TEXT NOT NULL, score INTEGER, level TEXT, data TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS frames(id TEXT PRIMARY KEY, exam_id TEXT NOT NULL, kind TEXT NOT NULL, at TEXT NOT NULL, data TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, sender_id TEXT NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS reads(user_id TEXT NOT NULL, thread_id TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY(user_id, thread_id))`,
  `CREATE TABLE IF NOT EXISTS badges(id TEXT PRIMARY KEY, exam_id TEXT UNIQUE NOT NULL, student_id TEXT NOT NULL, topic TEXT NOT NULL, score INTEGER NOT NULL, level TEXT NOT NULL, integrity TEXT NOT NULL, created TEXT NOT NULL)`
];
const ago = d => new Date(Date.now() - d * 864e5).toISOString();

/* Demo accounts, all with the password demo1234 (hashes made ahead of time) */
function seedUsers(db) {
  const st = [];
  const user = (id, role, email, name, salt, pass, data, d) =>
    st.push(db.prepare("INSERT OR IGNORE INTO users VALUES(?,?,?,?,?,?,?,?)").bind(id, role, email, name, salt, pass, JSON.stringify(data), ago(d)));
  user("u_luka", "student", "luka@edutech.ge", "ლუკა ბერიძე", "luka-seed-7f3a", "21aaca0830be505baa32c290d85f845ea013729b593821591749259fedbf894a",
    { school: "ქუთაისის №41 საჯარო სკოლა", grade: "11", city: "ქუთაისი", bio: "მიყვარს ვებ დიზაინი და ფოტოგრაფია. ვეძებ პირველ სამუშაოს ვებ დეველოპმენტში." }, 40);
  user("u_nino", "employer", "nino@rioni.ge", "ნინო კაპანაძე", "nino-seed-2c9e", "45c1ee4bdb16d3bc039c1c24f7b486d9463f4325d1b355a66ebaedccb9b07129",
    { company: "რიონი ქოფი", title: "მფლობელი", city: "ქუთაისი" }, 60);
  user("u_mari", "student", "mariam@edutech.ge", "მარიამ ჯაფარიძე", "mari-seed-91bd", "5adad24ac786c7d6ee1ddf6540dc2ec7db5e3a033e94819c6a2f5bdb678a698a",
    { school: "კომაროვის სკოლა, ქუთაისი", grade: "12", city: "ქუთაისი", bio: "მაინტერესებს მონაცემები და Excel." }, 25);
  user("u_gio", "student", "giorgi@edutech.ge", "გიორგი ლომიძე", "gio-seed-44e1", "9fd33cb1910d6f96e8db82afd83761298b4d2d4df106fd52b15de083937d12ca",
    { school: "ქუთაისის №3 საჯარო სკოლა", grade: "10", city: "ქუთაისი", bio: "" }, 5);
  st.push(db.prepare("INSERT OR IGNORE INTO invites VALUES(?,?,?,?,?)").bind("i_seed", "u_nino", "u_mari",
    "გამარჯობა მარიამ! შენი ბეჯი მონაცემთა ანალიზში ძალიან მოგვეწონა. შეგიძლია მომავალ კვირას 30 წუთით შემოგვიარო რიონი ქოფიში გასაუბრებაზე?", ago(12)));
  return st;
}
/* Two finished certified exams with badges, so profiles are not empty in a demo */
function seedExams(db) {
  const st = [];
  const exam = (id, badge, student, topic, task, ans, chat, r, d) => {
    const at = ago(d), score = Math.round(r.scores.reduce((a, b) => a + b, 0) / 25 * 65 + r.interview / 10 * 35), level = levelOf(score);
    const data = { pay: { amount: 9, demo: true, at }, task, ans, trace: { min: 23 }, chat: chat.map(([q, a, sec]) => ({ q, a, sec, pastes: 0 })),
      events: [], checks: [{ at, face: "one", screen: "exam" }], result: Object.assign({ at, score, level, integrity: "clean", flags: [] }, r), lang: "ka" };
    st.push(db.prepare("INSERT OR IGNORE INTO exams VALUES(?,?,?,?,?,?,?,?,?)").bind(id, student, topic, "done", score, level, JSON.stringify(data), at, at));
    st.push(db.prepare("INSERT OR IGNORE INTO badges VALUES(?,?,?,?,?,?,?,?)").bind(badge, id, student, topic, score, level, "clean", at));
  };
  exam("x_luka_web", "ET-W3B8LK", "u_luka", "web",
    { title: "გახსნის საათების გვერდი კოლხეთის სპორტდარბაზისთვის", company: "კოლხეთი ჯიმი", context: ["სპორტდარბაზს სჭირდება ერთი გვერდი გახსნის საათებით, ფასებით და კონტაქტის ფორმით, რომელიც ტელეფონზე კარგად ჩანს."],
      deliver: ["HTML და CSS კოდი", "მოკლე ახსნა"], material: "", crit: [["სრული შიგთავსი", ""], ["სემანტიკური HTML", ""], ["ფორმა", ""], ["მობილური განლაგება", ""], ["ახსნა", ""]] },
    { work: "<!-- HTML და CSS, 64 ხაზი -->", notes: "ჯერ ტელეფონის ვერსია გავაკეთე, მერე media query 700px-დან. საათები ცხრილში ჩავსვი, რომ ეკრანის მკითხველმა სწორად წაიკითხოს." },
    [["რატომ გამოიყენე ცხრილი საათებისთვის და არა უბრალო სია?", "საათები ორ სვეტადაა, დღე და დრო, ცხრილი ამას სწორად აჩვენებს და ეკრანის მკითხველიც სათაურებს კითხულობს.", 74],
     ["რა მოხდება შენს ფორმაზე, თუ ტელეფონის ნომერში ასოებს ჩაწერენ?", "type=tel ტელეფონზე ციფრების კლავიატურას ხსნის, pattern-ით კი მხოლოდ ციფრებს ვუშვებ, თორემ შეცდომას აჩვენებს.", 95],
     ["თუ ფასების ბლოკი 360px-ზე არ ეტევა, რას შეცვლიდი?", "flex-wrap-ს დავამატებდი და ბარათებს 100% სიგანეს მივცემდი პატარა ეკრანზე.", 61],
     ["რატომ დააყენე max-width 900px?", "ფართო ეკრანზე ძალიან გრძელი ხაზები ძნელად იკითხება.", 40]],
    { scores: [4, 5, 4, 4, 4], interview: 8, feedback: "კარგი, სემანტიკური HTML და ჭკვიანი მობილური მიდგომა. ფორმაზე შეცდომის შეტყობინებები ველების ქვეშ დაამატე.",
      strengths: ["სემანტიკური HTML", "ტელეფონზე მორგებული განლაგება"], improve: ["ფორმის შეცდომის შეტყობინებები", "ფერების კონტრასტი"],
      summary: "ლუკამ ფუნქციური, მობილურზე მორგებული გვერდი 23 წუთში ააწყო და ინტერვიუში ყველა არჩევანი დამაჯერებლად ახსნა." }, 9);
  exam("x_mari_data", "ET-D4T9MJ", "u_mari", "data",
    { title: "გაყიდვების ანალიზი სასტუმრო ბაგრატისთვის", company: "სასტუმრო ბაგრატი", context: ["სასტუმროს ოქტომბრის ჯავშნების ცხრილი აქვს და სურს გაიგოს, რომელი ოთახები და დღეები მოაქვს ყველაზე მეტი შემოსავალი."],
      deliver: ["პასუხები", "ორი რეკომენდაცია"], material: "", crit: [["სუფთა მონაცემები", ""], ["სწორი რიცხვები", ""], ["შეჯამება", ""], ["რეკომენდაციები", ""], ["ახსნა", ""]] },
    { work: "შემოსავალი: 18 450 ლარი. საუკეთესო ოთახი: ორადგილიანი (42%). საუკეთესო დღე: შაბათი.", notes: "ჯერ დუბლიკატები წავშალე (3), მერე pivot ცხრილით დავაჯგუფე." },
    [["როგორ დარწმუნდი, რომ 3 სტრიქონი ნამდვილად დუბლიკატი იყო?", "ჯავშნის ნომერი, თარიღი და ოთახი სამივეში ზუსტად ემთხვეოდა.", 52],
     ["რატომ ურჩიე ორშაბათის ფასდაკლება?", "ორშაბათს ყველაზე ნაკლები ჯავშანია, 6, შაბათს კი 19.", 38],
     ["თუ ნოემბრის მონაცემებიც დაემატება, რას შეამოწმებდი პირველად?", "სახელების ერთნაირობას და დუბლიკატებს, მერე დავადარებდი თვეებს.", 47],
     ["რა იქნება ყველაზე დიდი რისკი შენს რეკომენდაციაში?", "ერთი თვის მონაცემი ცოტაა, შეიძლება ოქტომბერი გამონაკლისი იყოს.", 55]],
    { scores: [5, 5, 4, 5, 5], interview: 9, feedback: "ზუსტი რიცხვები და რიცხვებზე დაფუძნებული რეკომენდაციები. შეჯამებას ერთი დიაგრამა დაამატე.",
      strengths: ["ზუსტი გამოთვლები", "რისკების დანახვა"], improve: ["დიაგრამის დამატება"],
      summary: "მარიამი დამოუკიდებლად მუშაობს მონაცემებზე, ზუსტად ითვლის და საკუთარ დასკვნებს რისკებითურთ ხსნის." }, 13);
  return st;
}

let ready = null;
function init(env) {
  if (!ready) ready = (async () => {
    await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s)));
    const c = await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first();
    if (!c || !c.n) await env.DB.batch(seedUsers(env.DB));
    const b = await env.DB.prepare("SELECT COUNT(*) AS n FROM exams").first();
    if (!b || !b.n) { await env.DB.batch(seedUsers(env.DB)); await env.DB.batch(seedExams(env.DB)); }
  })().catch(e => { ready = null; throw e; });
  return ready;
}

/* ---------- 3. Helpers ---------- */
const now = () => new Date().toISOString();
const j = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const fail = (code, s = 400, extra) => j(Object.assign({ error: code }, extra || {}), s);
const rid = (n = 12) => { const a = "abcdefghjkmnpqrstuvwxyz23456789", b = crypto.getRandomValues(new Uint8Array(n)); let s = ""; for (const x of b) s += a[x % a.length]; return s; };
const str = (v, max) => String(v ?? "").trim().slice(0, max);
const clean = (v, max) => str(v, max).replace(/\|/g, "/");
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const en = s => String(s ?? "").split("|")[0];
const ka = s => { const p = String(s ?? "").split("|"); return p[1] ?? p[0]; };
const parse = s => { try { return JSON.parse(s); } catch (e) { return {}; } };
const num = (x, max) => Math.min(max, Math.max(0, Math.round(+x || 0)));
const err = (code, msg) => { const e = new Error(msg || code); e.code = code; return e; };
async function hashPw(pw, salt) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 10000 }, k, 256));
}
function pub(u, self) {
  const d = parse(u.data);
  const o = { id: u.id, role: u.role, name: u.name, created: u.created, school: d.school || "", grade: d.grade || "", city: d.city || "", bio: d.bio || "", company: d.company || "", title: d.title || "" };
  if (self) o.email = u.email;
  return o;
}
async function who(req, env) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!t) return null;
  const u = await env.DB.prepare("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?").bind(t).first();
  return u ? Object.assign(pub(u, true), { token: t }) : null;
}
async function session(env, u) {
  const token = rid(32);
  await env.DB.prepare("INSERT INTO sessions VALUES(?,?,?)").bind(token, u.id, now()).run();
  return { token, user: pub(u, true) };
}
function profileFields(b, role) {
  const d = { city: str(b.city, 60), bio: str(b.bio, 600) };
  if (role === "student") { d.school = str(b.school, 120); d.grade = str(b.grade, 20); }
  else { d.company = clean(b.company, 80); d.title = str(b.title, 80); }
  return d;
}
async function spend(env, userId, kind) {
  const day = now().slice(0, 10);
  const r = await env.DB.prepare("SELECT n FROM usage2 WHERE user_id=? AND day=? AND kind=?").bind(userId, day, kind).first();
  if (r && r.n >= LIMITS[kind]) throw err("daily_limit");
  await env.DB.prepare("INSERT INTO usage2 VALUES(?,?,?,1) ON CONFLICT(user_id, day, kind) DO UPDATE SET n=n+1").bind(userId, day, kind).run();
}

/* Tasks and topics come from tasks.json, the same file the browser reads */
let DATA = null;
async function content(env, url) {
  if (!DATA) {
    const d = await (await env.ASSETS.fetch(new Request(new URL("/tasks.json", url)))).json();
    DATA = { tasks: Object.fromEntries(d.tasks.map(t => [t.id, t])), topics: Object.fromEntries(d.topics.map(t => [t.id, t])) };
  }
  return DATA;
}
async function taskInfo(env, url, id) {
  const b = (await content(env, url)).tasks;
  if (b[id]) return Object.assign({}, b[id], { key: KEYS[id] || "", owner: null });
  const r = await env.DB.prepare("SELECT * FROM tasks WHERE id=?").bind(id).first();
  if (!r) return null;
  return Object.assign(parse(r.data), { id, owner: r.owner_id, created: r.created });
}
const postedQ = d => [{ k: "answer", t: "long", req: true, label: "Your work|შენი ნამუშევარი" }, { k: "link", t: "url", req: !!d.link, label: "Link to your work|ბმული შენს ნამუშევარზე" }];
const langName = l => l === "en" ? "English" : "Georgian (ქართული)";

/* One call to Claude. content can be a string or a list of blocks (text and images). */
async function claude(env, { system, messages, max, model }) {
  if (!env.ANTHROPIC_API_KEY) throw err("manager_offline", "no key");
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: model || env.MANAGER_MODEL || MODEL, max_tokens: max, system, messages })
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw err("manager_error", (d.error && d.error.message) || ("http " + r.status));
  const text = (d.content || []).filter(c => c.type === "text").map(c => c.text).join("").trim();
  if (!text) throw err("manager_error", "empty reply, stop_reason " + d.stop_reason + ", blocks " + (d.content || []).map(c => c.type).join(","));
  return text;
}
const ask = (env, system, user, max, model) => claude(env, { system, messages: [{ role: "user", content: user }], max, model });
/* Reads a JSON answer from Claude: strict first, then with line breaks removed */
function readJson(text) {
  const t = String(text || "").replace(/```(json)?/gi, "");
  const a = t.indexOf("{"), z = t.lastIndexOf("}");
  if (a < 0 || z <= a) return null;
  try { return JSON.parse(t.slice(a, z + 1)); } catch (e) { try { return JSON.parse(t.slice(a, z + 1).replace(/\r?\n/g, " ")); } catch (e2) { return null; } }
}
async function askJson(env, system, user, max, ok, model) {
  let text = "";
  let last = null;
  for (let i = 0; i < 2; i++) {
    try { text = await ask(env, system, user, max, model); } catch (e) { last = e; continue; }
    const o = readJson(text);
    if (o && ok(o)) return o;
  }
  throw err("manager_error", last && !text ? last.message : "bad output: " + text.slice(0, 200));
}
const unquote = s => String(s || "").trim().replace(/^["“„]|["”“]$/g, "").slice(0, 1200);

/* ---------- 4. Practice: the AI Employer interview ---------- */
function brief(info, v) {
  const L = s => en(s);
  const res = info.res ? (info.res.kind === "file" ? `The student received a file (${info.res.name}).` : "Material given to the student:\n" + L(info.res.body)
    + (v.lang !== "en" && ka(info.res.body) !== L(info.res.body) ? "\n\nThe same material as the student saw it, in Georgian:\n" + ka(info.res.body) : "")) : "";
  const qs = info.q || postedQ(info);
  const answers = qs.map(q => `### ${L(q.label)}\n${v.ans[q.k] || "(empty)"}`).join("\n\n");
  const t = v.trace || {};
  return `# TASK: ${L(info.title)} (company: ${L(info.co)})
${(info.ctx ? [].concat(info.ctx) : []).map(L).join("\n")}

What the student had to deliver:
${(info.deliver || []).map(x => "- " + L(x)).join("\n")}

${res}

Grading criteria, in order:
${info.crit.map((c, i) => `${i + 1}. ${L(c[0])}: ${L(c[1] || "")}`).join("\n")}

# STUDENT'S SUBMISSION
${answers}
${v.file ? `\n(The student also attached a file: ${v.file.name})` : ""}

# WORK TRACE (measured in the browser)
${v.lang !== "en" ? "Note: the student worked in Georgian. Georgian forms of names, signatures and phrases from the material are fully correct.\n" : ""}Time from first keystroke to submit: ${t.min || 0} min. Characters typed: ${t.typed || 0}. Characters pasted: ${t.pasted || 0} in ${t.pastes || 0} pastes. Time away from the page: ${t.away || 0} min.`;
}
const employer = co => `You are "the Manager", an experienced, friendly manager at ${en(co)} in Kutaisi, Georgia. On EduTech, school students do job tasks; you review their work like a real first manager would.`;
const KINDS = ["how they did one specific step of THEIR work", "why they made one specific choice in THEIR work (a number, a decision, a line of code, a sentence they wrote)", "a short what-if: what they would change in THEIR work if one thing were different", "explaining in their own words one part of their work that a beginner might have copied without understanding"];

async function interviewQuestion(env, co, context, chat, lang, n, total) {
  const system = `${employer(co)}
You interview the student about the work they just handed in, to check that they understand it and really did it themselves.
Rules for this message:
- Ask exactly ONE question, at most 2 short sentences, no greeting, no preamble.
- Make it about ${KINDS[(n - 1) % KINDS.length]}, so that it cannot be answered without having done the work.
- Never reveal correct answers or grading notes, and never say whether the work is right yet.
- Do not repeat an earlier question.
- Write in ${langName(lang)}, in simple words a 15-year-old understands. Keep code and technical names in English.
Output only the question.`;
  const prev = chat.filter(c => c.a).map((c, i) => `Q${i + 1}: ${c.q}\nA${i + 1}: ${c.a}`).join("\n\n");
  return unquote(await ask(env, system, `${context}\n\n${prev ? "# INTERVIEW SO FAR\n" + prev + "\n\n" : ""}Write question ${n} of ${total}.`, 800));
}

async function gradePractice(env, info, v) {
  const n = info.crit.length;
  const system = `${employer(info.co)}
Grade the student's work together with their interview answers.
- Score each of the ${n} criteria from 0 to 5: 5 = what a good junior employee would hand in, 3 = acceptable with clear gaps, 1 = very weak, 0 = missing.
- Use the grading notes to check facts and numbers.
- The interview matters. If the answers show the student does not understand their own work, contradicts it, or gives empty answers, lower the scores and set understanding to "low". Simple language and small mistakes from a teenager are fine.
Return ONLY a JSON object, no other text:
{"scores":[${Array(n).fill("0-5").join(",")}],"understanding":"high"|"medium"|"low","feedback":"3 to 5 sentences to the student in ${langName(v.lang)}: one specific strength first, then the most important concrete fixes"}`;
  const chat = v.chat.map((c, i) => `Q${i + 1}: ${c.q}\nA${i + 1}: ${c.a}  (answered in ${c.sec || "?"} s, paste attempts blocked: ${c.pastes || 0})`).join("\n\n");
  const o = await askJson(env, system, `${brief(info, v)}\n\n# GRADING NOTES (secret)\n${en(info.key) || "(none)"}\n\n# INTERVIEW\n${chat}`, 6000,
    o => Array.isArray(o.scores) && o.scores.length >= n && o.feedback);
  const scores = o.scores.slice(0, n).map(x => num(x, 5));
  const understanding = ["high", "medium", "low"].includes(o.understanding) ? o.understanding : "medium";
  const score = Math.round(scores.reduce((a, b) => a + b, 0) / (5 * n) * 100);
  return { at: now(), scores, score, understanding, dec: score >= PASS && understanding !== "low" ? "accept" : "changes", fb: str(o.feedback, 2000) };
}

async function advancePractice(env, url, s, me) {
  const info = await taskInfo(env, url, s.task_id);
  const d = parse(s.data), v = d.versions[d.versions.length - 1];
  if (s.status !== "interview" || (v.chat.length && !v.chat[v.chat.length - 1].a)) return;
  await spend(env, me.id, "practice");
  let status = "interview", score = null;
  if (v.chat.length < QUESTIONS) v.chat.push({ q: await interviewQuestion(env, info.co, brief(info, v) + "\n\n# GRADING NOTES (secret)\n" + (en(info.key) || "(none)"), v.chat, v.lang, v.chat.length + 1, QUESTIONS), a: "", at: now() });
  else { v.review = await gradePractice(env, info, v); status = v.review.dec === "accept" ? "accepted" : "changes"; score = v.review.score; }
  await env.DB.prepare("UPDATE subs SET status=?, score=?, data=?, updated=? WHERE id=? AND status='interview'").bind(status, score, JSON.stringify(d), now(), s.id).run();
}

/* ---------- 5. Learn: the AI Teacher ---------- */
function teacherSystem(topic, unitIndex, me, lang) {
  const u = topic.units[unitIndex];
  return `You are a patient, friendly teacher on EduTech, teaching ${me.grade ? (me.grade === "uni" ? "a university" : "a grade " + me.grade) : "a"} student in Kutaisi, Georgia who may be a complete beginner.
Topic: ${en(topic.title)}. Unit ${unitIndex + 1} of ${topic.units.length}: "${en(u.t)}". Goals of this unit: ${u.goals}.
How to teach:
- Teach ONE small idea per message: at most about 120 words of explanation, with a tiny concrete example (code in a fenced code block when relevant).
- End almost every message with ONE short question or mini exercise for the student.
- When the student answers, first say clearly whether it is right. If not, explain the mistake kindly and let them try again. Never give the full answer to an exercise before they have tried.
- Adapt: if the student already knows something, move faster; if they struggle, use a simpler example.
- Stay on this unit's goals. If asked about something unrelated, answer briefly and come back.
- When the student has correctly done exercises covering all the goals (usually after 5 to 10 exchanges), give a two-sentence summary of what they learned, congratulate them, and end the message with the exact text [[UNIT_DONE]].
- Write in ${langName(lang)}. Keep code, keywords and technical names in English.
- Formatting: plain text with **bold**, \`inline code\`, fenced code blocks and short lists starting with "- ". No headings, no tables.`;
}
async function teacherReply(env, topic, lesson, me, lang) {
  const msgs = [{ role: "user", content: "(Start the lesson. Greet the student in one short sentence and ask one quick question to find out what they already know about this unit.)" }];
  const hist = lesson.msgs.slice(-24);
  for (const m of hist) {
    const role = m.r === "t" ? "assistant" : "user";
    if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += "\n\n" + m.c;
    else msgs.push({ role, content: m.c });
  }
  if (msgs[msgs.length - 1].role === "assistant") msgs.push({ role: "user", content: "(Continue.)" });
  return claude(env, { system: teacherSystem(topic, lesson.unit, me, lang), messages: msgs, max: 1200 });
}
async function lessonOut(row) { const d = parse(row.data); return { id: row.id, topic: row.topic, unit: row.unit, status: row.status, msgs: d.msgs || [], updated: row.updated }; }
async function teach(env, topic, row, me, lang) {
  const d = parse(row.data);
  await spend(env, me.id, "learn");
  let text = await teacherReply(env, topic, { unit: row.unit, msgs: d.msgs }, me, lang);
  let status = row.status;
  if (text.includes("[[UNIT_DONE]]")) { status = "done"; text = text.replace(/\[\[UNIT_DONE\]\]/g, "").trim(); }
  d.msgs.push({ r: "t", c: text.slice(0, 6000), at: now() });
  await env.DB.prepare("UPDATE lessons SET status=?, data=?, updated=? WHERE id=?").bind(status, JSON.stringify(d), now(), row.id).run();
}

/* ---------- 6. Certified exam ---------- */
/* A criterion can come back from the AI as ["name","desc"], {"name":..,"description":..} or "name: desc" */
function normCrit(c) {
  if (Array.isArray(c)) return [str(c[0], 80), str(c[1], 300)];
  if (c && typeof c === "object") { const v = Object.values(c).map(x => String(x)); return [str(c.name || c.title || v[0], 80), str(c.desc || c.description || c.full || v[1] || "", 300)]; }
  const t = String(c || ""), i = t.search(/[:\u2013-]/);
  return i > 0 ? [str(t.slice(0, i), 80), str(t.slice(i + 1), 300)] : [str(t, 80), ""];
}
async function examTask(env, topic, practice, lang) {
  const system = `You are an experienced hiring manager at a small business in Kutaisi, Georgia, writing a short, realistic work task for a certified skills exam on EduTech (like the Duolingo English Test, but for job skills). The candidate is a school student applying for a junior role.
Rules:
- Topic: ${en(topic.title)}. Use only skills from these lesson goals: ${topic.units.map(u => u.goals).join("; ")}.
- A motivated beginner must be able to finish it in about 20 minutes inside a plain text box, with no internet, no files and no tools. Code is typed into the box. Include everything needed (code with bugs, a small table of data, a short spec) in "material", at most 30 lines.
- Keep it small: one clear problem, at most 3 deliverables, context of at most 2 short paragraphs.
- Never tell the candidate to use any website, online editor, compiler, spreadsheet or other tool: during the exam only the exam page may be open. Ask them to reason about code by hand.
- Invent a NEW, specific scenario with a fictional local business. Do not reuse this practice task: "${en(practice.title)}".
- Make it fair for a motivated beginner who finished the lessons, with room for strong candidates to shine.
- Exactly 5 grading criteria. The grading notes must contain the correct answers or what a strong answer contains, so another grader can score it.
- Text in ${langName(lang)}; code, data and technical names in English.
Return ONLY a JSON object:
{"title":"...","company":"...","context":["paragraph 1","paragraph 2"],"deliver":["...","..."],"material":"text or code, may be empty","work_label":"what to type in the main box","code":true|false,"crit":[["name","what earns full points"],...5 items],"key":"grading notes with correct answers"}`;
  return askJson(env, system, `Write the exam task now. For reference only, the practice task in this topic is called: "${en(practice.title)}". Write a different one.`, 12000,
    o => o.title && Array.isArray(o.context) && Array.isArray(o.crit) && o.crit.length >= 5 && o.key);
}
function examContext(x) {
  const t = x.task, tr_ = x.trace || {};
  return `# EXAM TASK: ${t.title} (company: ${t.company})
${t.context.join("\n")}
Deliver:
${(t.deliver || []).map(d => "- " + d).join("\n")}
${t.material ? "Material given:\n" + t.material : ""}
Grading criteria: ${t.crit.map((c, i) => `${i + 1}. ${c[0]}: ${c[1]}`).join(" ")}

# CANDIDATE'S WORK (${t.work_label || "work"})
${x.ans.work || "(empty)"}

# CANDIDATE'S EXPLANATION
${x.ans.notes || "(empty)"}

# TIMING
Worked ${tr_.min || "?"} of 25 minutes${x.late ? `, submitted ${x.late} min late` : ""}. Paste attempts in the work box were blocked: ${tr_.pastes || 0}.`;
}
/* The proctor looks at the newest camera and screen images */
async function proctorCheck(env, examId) {
  const cam = await env.DB.prepare("SELECT data, at FROM frames WHERE exam_id=? AND kind='cam' ORDER BY at DESC LIMIT 1").bind(examId).first();
  const scr = await env.DB.prepare("SELECT data, at FROM frames WHERE exam_id=? AND kind='screen' ORDER BY at DESC LIMIT 1").bind(examId).first();
  if (!cam && !scr) return null;
  const content = [];
  if (cam) content.push({ type: "text", text: "Image 1: the student's webcam." }, { type: "image", source: { type: "base64", media_type: "image/jpeg", data: cam.data } });
  if (scr) content.push({ type: "text", text: (cam ? "Image 2" : "Image 1") + ": the student's whole screen." }, { type: "image", source: { type: "base64", media_type: "image/jpeg", data: scr.data } });
  content.push({ type: "text", text: "Report what you see." });
  const system = `You are an online exam proctor. A school student is taking a timed skills exam on the EduTech website (a page with a timer and a work box). Only the EduTech exam page may be on screen; no other apps, tabs, AI chat tools, search engines or messaging. Only the student may be in the camera view; no phones, books or notes.
Return ONLY JSON: {"face":"one"|"none"|"several","looking_away":true|false,"phone_or_notes":true|false,"screen":"exam"|"other_app"|"ai_tool"|"search"|"messaging"|"unclear"|"none","note":"at most 15 words"}
If there is no webcam image use "face":"one". If there is no screen image use "screen":"none". Be fair: briefly looking down at the keyboard is normal.`;
  const o = await claude(env, { system, messages: [{ role: "user", content }], max: 300, model: env.PROCTOR_MODEL || PROCTOR_MODEL }).then(readJson).catch(() => null);
  if (!o) return null;
  return { at: now(), face: ["one", "none", "several"].includes(o.face) ? o.face : "one", away: !!o.looking_away, phone: !!o.phone_or_notes,
    screen: ["exam", "other_app", "ai_tool", "search", "messaging", "unclear", "none"].includes(o.screen) ? o.screen : "unclear", note: str(o.note, 120) };
}
const WARN = {
  none: ["We cannot see your face. Look at the screen.", "სახე არ ჩანს. შეხედე ეკრანს."],
  several: ["Only you may be in the camera view.", "კამერის კადრში მხოლოდ შენ უნდა იყო."],
  phone: ["No phones, books or notes during the exam.", "გამოცდის დროს ტელეფონი, წიგნი და ჩანაწერები აკრძალულია."],
  screen: ["Only the exam may be open on your screen.", "ეკრანზე მხოლოდ გამოცდა უნდა იყოს გახსნილი."]
};
function warningFor(c, lang) {
  if (!c) return "";
  const pick = k => WARN[k][lang === "en" ? 0 : 1];
  if (c.face === "several") return pick("several");
  if (["other_app", "ai_tool", "search", "messaging"].includes(c.screen)) return pick("screen");
  if (c.phone) return pick("phone");
  if (c.face === "none") return pick("none");
  return "";
}
/* Rules that decide integrity from the browser events and the proctor checks */
function integrityOf(x) {
  const ev = x.events || [], ch = x.checks || [], flags = [];
  const sum = t => ev.filter(e => e.type === t).reduce((a, e) => a + (+e.sec || 0), 0), count = t => ev.filter(e => e.type === t).length;
  const hidden = sum("hidden"), screenOff = sum("screen_off"), camOff = sum("cam_off");
  if (count("hidden")) flags.push(`left the exam page ${count("hidden")} times, ${hidden} s in total`);
  if (count("fs_exit")) flags.push(`left fullscreen ${count("fs_exit")} times`);
  if (count("paste")) flags.push(`${count("paste")} blocked paste attempts`);
  if (screenOff) flags.push(`screen sharing off for ${screenOff} s`);
  if (camOff) flags.push(`camera off for ${camOff} s`);
  const several = ch.filter(c => c.face === "several").length, noFace = ch.filter(c => c.face === "none").length, phone = ch.filter(c => c.phone).length;
  const badScreen = ch.filter(c => ["ai_tool", "messaging"].includes(c.screen)).length, otherScreen = ch.filter(c => ["other_app", "search"].includes(c.screen)).length;
  if (several) flags.push(`another person seen in ${several} checks`);
  if (noFace) flags.push(`face not visible in ${noFace} checks`);
  if (phone) flags.push(`phone or notes seen in ${phone} checks`);
  if (badScreen) flags.push(`AI tool or messaging on screen in ${badScreen} checks`);
  if (otherScreen) flags.push(`another app or site on screen in ${otherScreen} checks`);
  const serious = badScreen > 0 || several >= 2 || noFace >= 3 || phone >= 2 || otherScreen >= 2 || screenOff > 60 || camOff > 60 || hidden > 90;
  return { level: serious ? "serious" : flags.length ? "minor" : "clean", flags, checks: ch.length };
}
async function gradeExam(env, x) {
  const integ = integrityOf(x);
  const system = `You are the senior hiring manager grading a certified EduTech skills exam (like the Duolingo English Test, but for job skills). The result is published on the candidate's profile, so be fair, consistent and strict about real skill.
- Score each of the 5 criteria from 0 to 5 using the grading notes (5 = strong junior employee, 3 = acceptable with clear gaps, 0 = missing).
- Score the interview from 0 to 10: does the candidate understand and own their work? Vague, contradictory or copied-sounding answers score low.
- Integrity: the proctoring summary is given. Answer "serious" only if the evidence suggests help or cheating, "minor" for small issues, "clean" otherwise.
Return ONLY JSON:
{"scores":[5 integers 0-5],"interview":0-10,"integrity":"clean"|"minor"|"serious","feedback":"3 to 5 sentences to the candidate in ${langName(x.lang)}","strengths":["2 short items in ${langName(x.lang)}"],"improve":["2 short items in ${langName(x.lang)}"],"summary":"2 sentences for employers in ${langName(x.lang)}: what this candidate can do, based on the exam"}`;
  const chat = x.chat.map((c, i) => `Q${i + 1}: ${c.q}\nA${i + 1}: ${c.a || "(no answer)"}  (${c.sec || "?"} s, paste attempts blocked: ${c.pastes || 0})`).join("\n\n");
  const o = await askJson(env, system, `${examContext(x)}\n\n# GRADING NOTES (secret)\n${x.task.key}\n\n# INTERVIEW\n${chat}\n\n# PROCTORING SUMMARY\n${integ.checks} AI checks of camera and screen. Issues: ${integ.flags.join("; ") || "none"}.`, 8000,
    o => Array.isArray(o.scores) && o.scores.length >= 5 && o.feedback);
  const scores = o.scores.slice(0, 5).map(x => num(x, 5)), interview = num(o.interview, 10);
  const score = Math.round(scores.reduce((a, b) => a + b, 0) / 25 * 65 + interview / 10 * 35);
  const order = ["clean", "minor", "serious"];
  const integrity = order[Math.max(order.indexOf(integ.level), Math.max(0, order.indexOf(o.integrity)))];
  return { at: now(), scores, interview, score, level: levelOf(score), integrity, flags: integ.flags, feedback: str(o.feedback, 2000),
    strengths: (o.strengths || []).slice(0, 3).map(s => str(s, 160)), improve: (o.improve || []).slice(0, 3).map(s => str(s, 160)), summary: str(o.summary, 600) };
}
async function advanceExam(env, url, row, me) {
  const x = parse(row.data), topic = (await content(env, url)).topics[row.topic];
  if (row.status !== "interview" || (x.chat.length && !x.chat[x.chat.length - 1].a)) return;
  const qn = topic.exam.questions;
  let status = "interview", score = null, level = null, badge = null;
  if (x.test && x.chat.length < qn) {
    x.chat.push({ q: (x.lang === "en" ? "Test question " : "სატესტო კითხვა ") + (x.chat.length + 1), a: "", at: now() });
  } else if (x.test) {
    const score = 85 + Math.floor(Math.random() * 16);
    x.result = { at: now(), scores: Array(5).fill(score >= 95 ? 5 : 4).map((v, i) => i < (score - 85) % 5 ? 5 : v), interview: Math.min(10, Math.round(score / 10)), score, level: levelOf(score),
      integrity: "clean", flags: [], test: true, feedback: x.lang === "en" ? "Test mode: this result was made without AI grading, to try out badges." : "სატესტო რეჟიმი: ეს შედეგი AI შეფასების გარეშე შეიქმნა, ბეჯების გამოსაცდელად.",
      strengths: [], improve: [], summary: x.lang === "en" ? "Test result for trying out the badge system." : "სატესტო შედეგი ბეჯების სისტემის გამოსაცდელად." };
  } else if (x.chat.length < qn) {
    x.chat.push({ q: await interviewQuestion(env, x.task.company, examContext(x) + "\n\n# GRADING NOTES (secret)\n" + x.task.key, x.chat, x.lang, x.chat.length + 1, qn), a: "", at: now() });
  } else {
    x.result = await gradeExam(env, x);
  }
  if (x.result) {
    score = x.result.score; level = x.result.level;
    status = x.result.integrity === "serious" ? "invalid" : "done";
    if (status === "done" && score >= 50) badge = "ET-" + rid(6).toUpperCase();
    x.result.badge = badge;
  }
  const st = [env.DB.prepare("UPDATE exams SET status=?, score=?, level=?, data=?, updated=? WHERE id=? AND status='interview'").bind(status, score, level, JSON.stringify(x), now(), row.id)];
  if (badge) st.push(env.DB.prepare("INSERT OR IGNORE INTO badges VALUES(?,?,?,?,?,?,?,?)").bind(badge, row.id, row.student_id, row.topic, score, level, x.result.integrity, now()));
  if (status !== "interview") st.push(env.DB.prepare("DELETE FROM frames WHERE exam_id=?").bind(row.id));  // camera and screen images are deleted after grading
  await env.DB.batch(st);
}
/* What the student, an employer or the public may see of an exam */
function examOut(row, me, full) {
  const x = parse(row.data), out = { id: row.id, topic: row.topic, status: row.status, score: row.score, level: row.level, created: row.created, updated: row.updated, student_id: row.student_id };
  if (x.task) { const t = Object.assign({}, x.task); delete t.key; out.task = t; }
  out.ends = x.ends; out.started = x.started; out.lang = x.lang; out.pay = x.pay;
  if (full) { out.ans = x.ans; out.chat = x.chat; out.trace = x.trace; out.checks = (x.checks || []).length; }
  if (x.result) { out.result = Object.assign({}, x.result); if (!full) { delete out.result.flags; } }
  return out;
}

/* ---------- 7. API routes ---------- */
async function loadSub(env, id) {
  return env.DB.prepare("SELECT s.*, u.name AS student, u.data AS sd FROM subs s JOIN users u ON u.id=s.student_id WHERE s.id=?").bind(id).first();
}
async function subOut(env, s) {
  const sd = parse(s.sd);
  return { id: s.id, task_id: s.task_id, student_id: s.student_id, student: s.student, school: sd.school || "", grade: sd.grade || "", status: s.status, score: s.score, created: s.created, updated: s.updated, data: parse(s.data) };
}
async function badgesOf(env, studentId) {
  return (await env.DB.prepare("SELECT * FROM badges WHERE student_id=? ORDER BY created DESC").bind(studentId).all()).results;
}

async function api(req, env, url) {
  const p = url.pathname.slice(5).split("/").filter(Boolean), m = req.method;
  const body = (m === "POST" || m === "PUT") ? await req.json().catch(() => ({})) : {};
  const route = p.join("/");

  if (route === "health") return j({ ok: true, manager: !!env.ANTHROPIC_API_KEY, time: now() });

  /* Accounts */
  if (route === "signup" && m === "POST") {
    const role = body.role === "employer" ? "employer" : "student";
    const name = clean(body.name, 80), email = str(body.email, 120).toLowerCase(), pw = String(body.password || "");
    if (name.length < 2) return fail("name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("email");
    if (pw.length < 6) return fail("password");
    if (role === "employer" && !str(body.company, 80)) return fail("company");
    if (await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first()) return fail("taken", 409);
    const salt = rid(16), u = { id: "u_" + rid(10), role, email, name, salt, pass: await hashPw(pw, salt), data: JSON.stringify(profileFields(body, role)), created: now() };
    await env.DB.prepare("INSERT INTO users VALUES(?,?,?,?,?,?,?,?)").bind(u.id, u.role, u.email, u.name, u.salt, u.pass, u.data, u.created).run();
    return j(await session(env, u));
  }
  if (route === "login" && m === "POST") {
    const u = await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(str(body.email, 120).toLowerCase()).first();
    if (!u || await hashPw(String(body.password || ""), u.salt) !== u.pass) return fail("login", 401);
    return j(await session(env, u));
  }

  /* Public: verify, public profile, published exam reports */
  if (p[0] === "verify" && p[1] && m === "GET") {
    const id = p[1].toUpperCase();
    const b = await env.DB.prepare("SELECT b.*, u.name AS student FROM badges b JOIN users u ON u.id=b.student_id WHERE b.id=?").bind(id).first();
    if (b) return j({ badge: b });
    const c = await env.DB.prepare("SELECT c.*, u.name AS student FROM certs c JOIN users u ON u.id=c.student_id WHERE c.id=?").bind(id).first();
    return c ? j({ cert: c }) : fail("not_found", 404);
  }
  if (p[0] === "public" && p[1] && m === "GET") {
    const u = await env.DB.prepare("SELECT * FROM users WHERE id=? AND role='student'").bind(p[1]).first();
    if (!u) return fail("not_found", 404);
    const badges = await badgesOf(env, u.id);
    const ex = (await env.DB.prepare("SELECT * FROM exams WHERE student_id=? AND status='done'").bind(u.id).all()).results;
    return j({ user: pub(u), badges: badges.map(b => { const e = ex.find(x => x.id === b.exam_id); const r = e ? parse(e.data).result || {} : {}; return Object.assign({}, b, { summary: r.summary || "" }); }) });
  }
  const me = await who(req, env);
  if (p[0] === "report" && p[1] && m === "GET") {
    const row = await env.DB.prepare("SELECT e.*, u.name AS student, u.data AS sd FROM exams e JOIN users u ON u.id=e.student_id WHERE e.id=?").bind(p[1]).first();
    const b = row && await env.DB.prepare("SELECT id FROM badges WHERE exam_id=?").bind(row.id).first();
    const owner = me && row && me.id === row.student_id;
    if (!row || (!b && !owner)) return fail("not_found", 404);
    const full = owner || (me && me.role === "employer");
    return j({ exam: Object.assign(examOut(row, me, full), { student: row.student, school: parse(row.sd).school || "", badge: b ? b.id : null }) });
  }

  /* Everything below needs a signed-in user */
  if (!me) return fail("auth", 401);

  if (route === "logout" && m === "POST") { await env.DB.prepare("DELETE FROM sessions WHERE token=?").bind(me.token).run(); return j({ ok: true }); }
  if (route === "me" && m === "GET") {
    delete me.token;
    const out = { user: me };
    if (me.role === "student") {
      const inv = await env.DB.prepare("SELECT i.*, u.name AS by, u.data AS bd FROM invites i JOIN users u ON u.id=i.employer_id WHERE i.student_id=? ORDER BY i.created DESC").bind(me.id).all();
      out.invites = inv.results.map(i => ({ id: i.id, by: i.by, co: parse(i.bd).company || "", msg: i.msg, at: i.created }));
      out.badges = await badgesOf(env, me.id);
    } else out.invited = (await env.DB.prepare("SELECT COUNT(*) AS n FROM invites WHERE employer_id=?").bind(me.id).first()).n;
    return j(out);
  }
  if (route === "me" && m === "PUT") {
    const name = clean(body.name, 80);
    if (name.length < 2) return fail("name");
    if (me.role === "employer" && !str(body.company, 80)) return fail("company");
    await env.DB.prepare("UPDATE users SET name=?, data=? WHERE id=?").bind(name, JSON.stringify(profileFields(body, me.role)), me.id).run();
    return j({ ok: true });
  }
  /* Everything a student has done, by topic */
  if (route === "progress" && m === "GET") {
    if (me.role !== "student") return j({ lessons: [], subs: [], exams: [], badges: [] });
    const lessons = (await env.DB.prepare("SELECT id, topic, unit, status, updated FROM lessons WHERE student_id=?").bind(me.id).all()).results;
    const subs = (await env.DB.prepare("SELECT id, task_id, status, score, updated FROM subs WHERE student_id=? ORDER BY updated DESC").bind(me.id).all()).results;
    const exams = (await env.DB.prepare("SELECT id, topic, status, score, level, data, created, updated FROM exams WHERE student_id=? ORDER BY created DESC").bind(me.id).all()).results
      .map(e => { const d = parse(e.data); delete e.data; return Object.assign(e, { pay: d.pay || null, test: !!(d.result && d.result.test) }); });
    return j({ lessons, subs, exams, badges: await badgesOf(env, me.id) });
  }
  if (route === "summary" && m === "GET") {
    const col = me.role === "employer" ? "employer_id" : "student_id";
    const r = me.role === "student" ? await env.DB.prepare("SELECT COUNT(*) AS n FROM invites WHERE student_id=?").bind(me.id).first()
      : await env.DB.prepare("SELECT COUNT(*) AS n, MAX(created) AS last FROM badges").first();
    const u = await env.DB.prepare(`SELECT
      (SELECT COUNT(*) FROM invites i LEFT JOIN reads r ON r.thread_id=i.id AND r.user_id=? WHERE i.${col}=? AND i.employer_id<>? AND (r.at IS NULL OR i.created>r.at)) +
      (SELECT COUNT(*) FROM messages m JOIN invites i ON i.id=m.thread_id LEFT JOIN reads r ON r.thread_id=i.id AND r.user_id=? WHERE i.${col}=? AND m.sender_id<>? AND (r.at IS NULL OR m.created>r.at)) AS unread,
      (SELECT MAX(m.created) FROM messages m JOIN invites i ON i.id=m.thread_id WHERE i.${col}=?) AS lastmsg`).bind(me.id, me.id, me.id, me.id, me.id, me.id, me.id).first();
    return j({ sig: JSON.stringify([r, u.lastmsg]), unread: u.unread || 0 });
  }

  /* Attachments */
  if (route === "files" && m === "POST") {
    const data = String(body.data || ""), type = str(body.type, 80), name = clean(body.name, 120) || "file";
    if (!/^(image\/(png|jpeg|webp|gif)|application\/pdf)$/.test(type)) return fail("file_type");
    const size = Math.floor(data.length * 3 / 4);
    if (!data || size > FILE_MAX || !/^[A-Za-z0-9+/=]+$/.test(data)) return fail("file_size");
    const id = "f_" + rid(14);
    await env.DB.prepare("INSERT INTO files VALUES(?,?,?,?,?,?,?)").bind(id, me.id, name, type, size, data, now()).run();
    return j({ file: { id, name, type, size } });
  }
  if (p[0] === "files" && p[1] && m === "GET") {
    const f = await env.DB.prepare("SELECT * FROM files WHERE id=?").bind(p[1]).first();
    if (!f || (me.role === "student" && f.owner_id !== me.id)) return fail("not_found", 404);
    return j({ name: f.name, type: f.type, data: f.body });
  }

  /* Practice (private): submissions and the AI Employer interview */
  if (route === "subs" && m === "GET") {
    const r = me.role === "student" ? await env.DB.prepare("SELECT s.*, u.name AS student FROM subs s JOIN users u ON u.id=s.student_id WHERE s.student_id=? ORDER BY s.updated DESC").bind(me.id).all()
      : await env.DB.prepare("SELECT s.*, u.name AS student FROM subs s JOIN users u ON u.id=s.student_id JOIN tasks t ON t.id=s.task_id WHERE t.owner_id=? ORDER BY s.updated DESC").bind(me.id).all();
    return j({ subs: r.results.map(s => { const d = parse(s.data), v = d.versions[d.versions.length - 1]; delete s.data;
      return Object.assign(s, { tries: d.versions.length, answered: v.chat.filter(c => c.a).length }); }) });
  }
  if (route === "subs" && m === "POST") {
    if (me.role !== "student") return fail("role", 403);
    const info = await taskInfo(env, url, str(body.task, 40));
    if (!info) return fail("task", 404);
    const ans = {};
    for (const q of (info.q || postedQ(info))) ans[q.k] = str((body.ans || {})[q.k], 12000);
    if (!Object.values(ans).some(v => v)) return fail("empty");
    const t = body.trace || {};
    const trace = { min: num(t.min, 9999), typed: num(t.typed, 1e6), pasted: num(t.pasted, 1e6), pastes: num(t.pastes, 9999), away: num(t.away, 9999) };
    let file = null;
    if (body.file && body.file.id) file = await env.DB.prepare("SELECT id,name,type,size FROM files WHERE id=? AND owner_id=?").bind(str(body.file.id, 40), me.id).first() || null;
    const v = { at: now(), ans, file, trace, lang: body.lang === "en" ? "en" : "ka", chat: [], review: null };
    const ex = await env.DB.prepare("SELECT * FROM subs WHERE task_id=? AND student_id=?").bind(info.id, me.id).first();
    if (!ex) {
      const id = "s_" + rid(10);
      await env.DB.prepare("INSERT INTO subs VALUES(?,?,?,?,?,?,?,?)").bind(id, info.id, me.id, "interview", null, JSON.stringify({ versions: [v] }), v.at, v.at).run();
      return j({ id });
    }
    if (ex.status !== "changes") return fail("already_" + ex.status, 409);
    const d = parse(ex.data);
    if (d.versions.length >= MAX_TRIES) return fail("max_tries", 409);
    d.versions.push(v);
    await env.DB.prepare("UPDATE subs SET status='interview', score=NULL, data=?, updated=? WHERE id=?").bind(JSON.stringify(d), v.at, ex.id).run();
    return j({ id: ex.id });
  }
  if (p[0] === "subs" && p[1]) {
    const s = await loadSub(env, p[1]);
    if (!s) return fail("not_found", 404);
    const info = await taskInfo(env, url, s.task_id);
    const mayRead = info && (me.id === s.student_id || (me.role === "employer" && info.owner === me.id));
    if (!mayRead) return fail("not_found", 404);
    if (!p[2] && m === "GET") return j({ sub: await subOut(env, s) });
    if (me.id !== s.student_id) return fail("role", 403);
    if (p[2] === "answer" && m === "POST") {
      const d = parse(s.data), v = d.versions[d.versions.length - 1], last = v.chat[v.chat.length - 1];
      if (s.status !== "interview" || !last || last.a) return fail("no_question", 409);
      const a = str(body.a, 3000);
      if (a.length < 2) return fail("empty");
      Object.assign(last, { a, sec: num(body.sec, 99999), pastes: num(body.pastes, 999), aat: now() });
      await env.DB.prepare("UPDATE subs SET data=?, updated=? WHERE id=?").bind(JSON.stringify(d), now(), s.id).run();
      s.data = JSON.stringify(d);
    } else if (!(p[2] === "next" && m === "POST")) return fail("no_route", 404);
    try { await advancePractice(env, url, s, me); }
    catch (e) { return fail(e.code || "manager_error", e.code === "daily_limit" ? 429 : 502, { detail: String(e.message || e).slice(0, 300), sub: await subOut(env, await loadSub(env, s.id)) }); }
    return j({ sub: await subOut(env, await loadSub(env, s.id)) });
  }

  /* Learn: lessons with the AI Teacher */
  if (route === "learn" && m === "GET") {
    if (me.role !== "student") return j({ lessons: [] });
    const r = await env.DB.prepare("SELECT id, topic, unit, status, updated FROM lessons WHERE student_id=? AND topic=?").bind(me.id, str(url.searchParams.get("topic"), 20)).all();
    return j({ lessons: r.results });
  }
  if (route === "learn" && m === "POST") {
    if (me.role !== "student") return fail("role", 403);
    const topic = (await content(env, url)).topics[str(body.topic, 20)], unit = Math.round(+body.unit);
    if (!topic || !(unit >= 0 && unit < topic.units.length)) return fail("not_found", 404);
    let row = await env.DB.prepare("SELECT * FROM lessons WHERE student_id=? AND topic=? AND unit=?").bind(me.id, topic.id, unit).first();
    if (!row) {
      const id = "l_" + rid(10);
      await env.DB.prepare("INSERT INTO lessons VALUES(?,?,?,?,?,?,?,?)").bind(id, me.id, topic.id, unit, "open", JSON.stringify({ msgs: [] }), now(), now()).run();
      row = await env.DB.prepare("SELECT * FROM lessons WHERE id=?").bind(id).first();
    }
    if (!parse(row.data).msgs.length) {
      try { await teach(env, topic, row, me, body.lang === "en" ? "en" : "ka"); }
      catch (e) { return fail(e.code || "manager_error", e.code === "daily_limit" ? 429 : 502, { detail: String(e.message).slice(0, 200), lesson: await lessonOut(row) }); }
      row = await env.DB.prepare("SELECT * FROM lessons WHERE id=?").bind(row.id).first();
    }
    return j({ lesson: await lessonOut(row) });
  }
  if (p[0] === "learn" && p[1] && p[2] === "msg" && m === "POST") {
    let row = await env.DB.prepare("SELECT * FROM lessons WHERE id=? AND student_id=?").bind(p[1], me.id).first();
    if (!row) return fail("not_found", 404);
    const topic = (await content(env, url)).topics[row.topic], d = parse(row.data);
    const text = str(body.text, 4000);
    if (text) { d.msgs.push({ r: "s", c: text, at: now() }); await env.DB.prepare("UPDATE lessons SET data=?, updated=? WHERE id=?").bind(JSON.stringify(d), now(), row.id).run(); row.data = JSON.stringify(d); }
    else if (!d.msgs.length || d.msgs[d.msgs.length - 1].r !== "s") return fail("empty");
    try { await teach(env, topic, row, me, body.lang === "en" ? "en" : "ka"); }
    catch (e) { return fail(e.code || "manager_error", e.code === "daily_limit" ? 429 : 502, { detail: String(e.message).slice(0, 200), lesson: await lessonOut(await env.DB.prepare("SELECT * FROM lessons WHERE id=?").bind(row.id).first()) }); }
    return j({ lesson: await lessonOut(await env.DB.prepare("SELECT * FROM lessons WHERE id=?").bind(row.id).first()) });
  }

  /* Certified exams */
  if (route === "exams" && m === "POST") {
    if (me.role !== "student") return fail("role", 403);
    const topic = (await content(env, url)).topics[str(body.topic, 20)];
    if (!topic) return fail("not_found", 404);
    if (!body.consent) return fail("payment");
    const id = "x_" + rid(10), at = now();
    let pay;
    if (body.retake) {
      /* A retake uses the same payment: one payment covers ATTEMPTS tries */
      const prev = await env.DB.prepare("SELECT * FROM exams WHERE id=? AND student_id=? AND topic=?").bind(str(body.retake, 40), me.id, topic.id).first();
      if (!prev || !["done", "invalid"].includes(prev.status)) return fail("not_found", 404);
      const pp = parse(prev.data).pay || {};
      const payId = pp.id || prev.id;
      const used = (await env.DB.prepare("SELECT data FROM exams WHERE student_id=? AND topic=?").bind(me.id, topic.id).all()).results
        .filter(r => { const q = parse(r.data).pay || {}; return (q.id || "") === payId; }).length + (pp.id ? 0 : 1);
      if (used >= ATTEMPTS) return fail("no_attempts", 409);
      pay = { id: payId, amount: 0, demo: true, at, attempt: used + 1, of: ATTEMPTS };
    } else {
      if (!body.pay || !body.pay.demo) return fail("payment");
      pay = { id: id, amount: topic.exam.price, demo: true, at, attempt: 1, of: ATTEMPTS };
    }
    const x = { pay, consent: at, lang: body.lang === "en" ? "en" : "ka", events: [], checks: [], chat: [], uploads: 0 };
    await env.DB.prepare("INSERT INTO exams VALUES(?,?,?,?,?,?,?,?,?)").bind(id, me.id, topic.id, "paid", null, null, JSON.stringify(x), at, at).run();
    return j({ id });
  }
  if (p[0] === "exams" && p[1]) {
    const row = await env.DB.prepare("SELECT * FROM exams WHERE id=? AND student_id=?").bind(p[1], me.id).first();
    if (!row) return fail("not_found", 404);
    const x = parse(row.data), topic = (await content(env, url)).topics[row.topic];
    const save = (status) => env.DB.prepare("UPDATE exams SET status=?, data=?, updated=? WHERE id=?").bind(status || row.status, JSON.stringify(x), now(), row.id).run();
    const reply = async () => j({ exam: examOut(await env.DB.prepare("SELECT * FROM exams WHERE id=?").bind(row.id).first(), me, true) });
    if (!p[2] && m === "GET") return reply();
    /* Prepare: the AI writes the task while the student sets up camera and screen (the clock does not run yet) */
    const writeTask = async () => {
      const practice = (await content(env, url)).tasks[topic.practice[0]];
      const t = await examTask(env, topic, practice, x.lang);
      t.crit = t.crit.slice(0, 5).map(normCrit);
      t.context = t.context.slice(0, 4).map(s => str(s, 1500));
      t.deliver = (t.deliver || []).slice(0, 6).map(s => str(s, 300));
      t.material = str(t.material, 6000); t.key = str(t.key, 4000);
      return t;
    };
    const fresh = () => x.preparing && Date.now() - new Date(x.preparing) < 150000;
    if (p[2] === "prepare" && m === "POST") {
      if (row.status !== "paid" || x.task || fresh()) return j({ ok: true, ready: !!x.task });
      x.preparing = now();
      await env.DB.prepare("UPDATE exams SET data=? WHERE id=?").bind(JSON.stringify(x), row.id).run();
      try { const t = await writeTask(); const cur = parse((await env.DB.prepare("SELECT data FROM exams WHERE id=?").bind(row.id).first()).data);
        cur.task = cur.task || t; delete cur.preparing;
        await env.DB.prepare("UPDATE exams SET data=? WHERE id=? AND status='paid'").bind(JSON.stringify(cur), row.id).run(); }
      catch (e) { const cur = parse((await env.DB.prepare("SELECT data FROM exams WHERE id=?").bind(row.id).first()).data); delete cur.preparing;
        await env.DB.prepare("UPDATE exams SET data=? WHERE id=?").bind(JSON.stringify(cur), row.id).run();
        return fail(e.code || "manager_error", 502, { detail: String(e.message).slice(0, 200) }); }
      return j({ ok: true, ready: true });
    }
    /* Start: the clock starts (the task is written now if it is not ready yet) */
    if (p[2] === "start" && m === "POST") {
      if (row.status !== "paid") return reply();
      if (!x.task && fresh()) return j({ pending: true });
      if (!x.task) {
        try { x.task = await writeTask(); } catch (e) { return fail(e.code || "manager_error", 502, { detail: String(e.message).slice(0, 200) }); }
      }
      delete x.preparing;
      x.started = now(); x.ends = new Date(Date.now() + topic.exam.min * 60000).toISOString();
      await save("task");
      return reply();
    }
    /* Proctoring: camera and screen images every 30 seconds, checked by the AI every 2 minutes */
    if (p[2] === "frames" && m === "POST") {
      if (!["task", "interview"].includes(row.status)) return j({ ok: true });
      const at = now(), st = [];
      for (const kind of ["cam", "screen"]) {
        const data = String(body[kind] || "");
        if (data && data.length * 3 / 4 <= FRAME_MAX && /^[A-Za-z0-9+/=]+$/.test(data)) st.push(env.DB.prepare("INSERT INTO frames VALUES(?,?,?,?,?)").bind("fr_" + rid(12), row.id, kind, at, data));
      }
      if (st.length) await env.DB.batch(st);
      x.uploads = (x.uploads || 0) + 1;
      let warn = "";
      if (x.uploads === 1 || x.uploads % 4 === 0) {
        const c = await proctorCheck(env, row.id);
        if (c) { x.checks.push(c); warn = warningFor(c, x.lang); }
      }
      await env.DB.prepare("UPDATE exams SET data=? WHERE id=?").bind(JSON.stringify(x), row.id).run();
      return j({ ok: true, warn });
    }
    if (p[2] === "events" && m === "POST") {
      const evs = Array.isArray(body.events) ? body.events.slice(0, 100) : [];
      for (const e of evs) if (x.events.length < 400) x.events.push({ t: str(e.t, 30), type: str(e.type, 20), sec: num(e.sec, 99999), note: str(e.note, 100) });
      await env.DB.prepare("UPDATE exams SET data=? WHERE id=?").bind(JSON.stringify(x), row.id).run();
      return j({ ok: true });
    }
    /* Hand in the work; the interview starts */
    if (p[2] === "submit" && m === "POST") {
      if (row.status !== "task") return reply();
      x.ans = { work: str((body.ans || {}).work, 20000), notes: str((body.ans || {}).notes, 4000) };
      const t = body.trace || {};
      x.trace = { min: num(t.min, 999), pastes: num(t.pastes, 999) };
      const late = Math.round((Date.now() - new Date(x.ends)) / 60000);
      if (late > 1) x.late = late;
      x.submitted = now();
      /* Test mode for the team: "test" in both boxes gives a random 85-100 without AI grading (marked as a test on the report) */
      if (x.ans.work.trim().toLowerCase() === "test" && x.ans.notes.trim().toLowerCase() === "test") x.test = true;
      await save("interview");
      row.status = "interview"; row.data = JSON.stringify(x);
      try { await advanceExam(env, url, row, me); } catch (e) { return fail(e.code || "manager_error", 502, { detail: String(e.message).slice(0, 200) }); }
      return reply();
    }
    if ((p[2] === "answer" || p[2] === "next") && m === "POST") {
      if (row.status !== "interview") return reply();
      if (p[2] === "answer") {
        const last = x.chat[x.chat.length - 1];
        if (!last || last.a) return fail("no_question", 409);
        Object.assign(last, { a: str(body.a, 3000) || "(no answer)", sec: num(body.sec, 99999), pastes: num(body.pastes, 999), aat: now() });
        await save(); row.data = JSON.stringify(x);
      }
      try { await advanceExam(env, url, row, me); } catch (e) { return fail(e.code || "manager_error", 502, { detail: String(e.message).slice(0, 200) }); }
      return reply();
    }
    return fail("no_route", 404);
  }
  if (route === "exams" && m === "GET") {
    const r = await env.DB.prepare("SELECT * FROM exams WHERE student_id=? ORDER BY created DESC").bind(me.id).all();
    return j({ exams: r.results.map(row => examOut(row, me, false)) });
  }

  /* Employers: students with badges, invites */
  if (route === "students" && m === "GET") {
    if (me.role !== "employer") return fail("role", 403);
    const r = await env.DB.prepare(`SELECT u.id, u.name, u.data, u.created,
      (SELECT COUNT(*) FROM invites i WHERE i.student_id=u.id AND i.employer_id=?) AS invited
      FROM users u WHERE u.role='student' ORDER BY u.created DESC`).bind(me.id).all();
    const all = (await env.DB.prepare("SELECT * FROM badges ORDER BY score DESC").all()).results;
    const list = r.results.map(x => { const d = parse(x.data); return { id: x.id, name: x.name, school: d.school || "", grade: d.grade || "", city: d.city || "", bio: d.bio || "", invited: x.invited > 0, badges: all.filter(b => b.student_id === x.id) }; });
    list.sort((a, b) => b.badges.length - a.badges.length || (b.badges[0] ? b.badges[0].score : 0) - (a.badges[0] ? a.badges[0].score : 0));
    return j({ students: list });
  }
  if (route === "invites" && m === "POST") {
    if (me.role !== "employer") return fail("role", 403);
    const st = await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='student'").bind(str(body.student, 40)).first();
    const msg = str(body.msg, 1000);
    if (!st) return fail("not_found", 404);
    if (msg.length < 5) return fail("message");
    const old = await env.DB.prepare("SELECT id FROM invites WHERE employer_id=? AND student_id=?").bind(me.id, st.id).first();
    if (old) { await env.DB.prepare("INSERT INTO messages VALUES(?,?,?,?,?)").bind("m_" + rid(12), old.id, me.id, msg, now()).run(); return j({ ok: true, thread: old.id }); }
    const id = "i_" + rid(10);
    await env.DB.prepare("INSERT INTO invites VALUES(?,?,?,?,?)").bind(id, me.id, st.id, msg, now()).run();
    return j({ ok: true, thread: id });
  }

  /* Messages: every invite is a conversation between one employer and one student */
  const threadFor = async id => {
    const t = await env.DB.prepare("SELECT i.*, e.name AS ename, e.data AS edata, s.name AS sname FROM invites i JOIN users e ON e.id=i.employer_id JOIN users s ON s.id=i.student_id WHERE i.id=?").bind(id).first();
    return t && (t.employer_id === me.id || t.student_id === me.id) ? t : null;
  };
  const allMsgs = async t => [{ id: t.id, sender_id: t.employer_id, body: t.msg, created: t.created }]
    .concat((await env.DB.prepare("SELECT * FROM messages WHERE thread_id=? ORDER BY created").bind(t.id).all()).results);
  if (route === "threads" && m === "GET") {
    const col = me.role === "employer" ? "employer_id" : "student_id";
    const ts = (await env.DB.prepare(`SELECT i.*, e.name AS ename, e.data AS edata, s.name AS sname, r.at AS readat FROM invites i JOIN users e ON e.id=i.employer_id JOIN users s ON s.id=i.student_id LEFT JOIN reads r ON r.thread_id=i.id AND r.user_id=? WHERE i.${col}=?`).bind(me.id, me.id).all()).results;
    const out = [];
    for (const t of ts) {
      const ms = await allMsgs(t), last = ms[ms.length - 1];
      out.push({ id: t.id, employer: { id: t.employer_id, name: t.ename, company: parse(t.edata).company || "" }, student: { id: t.student_id, name: t.sname },
        last: { body: last.body.slice(0, 160), at: last.created, mine: last.sender_id === me.id }, unread: ms.filter(x => x.sender_id !== me.id && (!t.readat || x.created > t.readat)).length });
    }
    out.sort((a, b) => b.last.at.localeCompare(a.last.at));
    return j({ threads: out });
  }
  if (p[0] === "threads" && p[1]) {
    const t = await threadFor(p[1]);
    if (!t) return fail("not_found", 404);
    if (m === "POST") {
      const b = str(body.body, 2000);
      if (b.length < 1) return fail("message");
      await env.DB.prepare("INSERT INTO messages VALUES(?,?,?,?,?)").bind("m_" + rid(12), t.id, me.id, b, now()).run();
    }
    await env.DB.prepare("INSERT INTO reads VALUES(?,?,?) ON CONFLICT(user_id, thread_id) DO UPDATE SET at=excluded.at").bind(me.id, t.id, now()).run();
    return j({ thread: { id: t.id, employer: { id: t.employer_id, name: t.ename, company: parse(t.edata).company || "" }, student: { id: t.student_id, name: t.sname }, messages: await allMsgs(t) } });
  }
  return fail("no_route", 404);
}

/* Reset everything to the demo data (needs the secret code, see README) */
async function reset(env, code) {
  const h = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(code || ""))));
  if (h !== RESET_HASH) return fail("code", 403);
  await env.DB.batch(["sessions", "tasks", "subs", "files", "certs", "invites", "usage2", "lessons", "exams", "frames", "badges", "messages", "reads", "users"].map(t => env.DB.prepare("DELETE FROM " + t)));
  await env.DB.batch(seedUsers(env.DB));
  await env.DB.batch(seedExams(env.DB));
  return j({ ok: true });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    try {
      if (!env.DB) return fail("no_database", 500);
      await init(env);
      if (url.pathname === "/api/reset" && req.method === "POST") return await reset(env, (await req.json().catch(() => ({}))).code);
      return await api(req, env, url);
    } catch (e) {
      return j({ error: "server", detail: String(e && e.message || e) }, 500);
    }
  }
};

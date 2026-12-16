/* EduTech backend (Cloudflare Pages, advanced mode)
   Every request to /api/... is answered here. Everything else is a static file of the site.
   Data lives in a D1 database bound to this project as DB. Tables are created on first use.
   The AI Manager uses the Claude API. The key is a secret named ANTHROPIC_API_KEY in the
   Cloudflare project settings. It is never sent to the browser.

   Sections
   1. Settings and grading notes for the built-in tasks (employers and students never see these)
   2. Database tables and demo data
   3. Helpers: JSON replies, ids, passwords, sessions, tasks
   4. The AI Manager: interview questions and grading
   5. API routes
*/

const PASS = 70;          // the Manager accepts work only at 70% or more
const QUESTIONS = 3;      // interview questions per submission
const MAX_TRIES = 4;      // submissions per task per student
const DAILY_CALLS = 40;   // Manager calls per student per day, so the key cannot be drained
const FILE_MAX = 700000;  // biggest attachment in bytes
const MODEL = "claude-sonnet-5-5";
const RESET_HASH = "1bbcd52f042191e3c5b349bffd62d6464979170ac8b4f43ee87d2982f4e113e1";
const MANAGER = "AI Manager|AI მენეჯერი";

/* ---------- 1. Grading notes for the built-in tasks ---------- */
const KEYS = {
  sup: `Message 1 (Ana): refund YES. She paid yesterday and did 2 lessons, so she is inside 14 days and under 5 lessons. Money returns in 3-5 working days. Also mention the Android 3.2 bug, the fix in version 3.3 next week and the web version app.lingualeap.ge as a workaround.
Message 2 (Davit): refund NO. 40 days and 23 lessons are outside the rule. Say no kindly, explain the rule, and show how to cancel: Profile > Subscription > Cancel. Premium stays active to the end of the paid month.
Message 3 (Tamar): do NOT change the email. The request does not come from giorgi.k2011@mail.ge. Suggest the spam or promotions folder, checking the address, and resending the link. Never ask for a password. Escalate if the link still does not arrive.
Every reply: under 150 words, signed "LinguaLeap Support".|შეტყობინება 1 (ანა): თანხის დაბრუნება - კი. გუშინ გადაიხადა და 2 გაკვეთილი გაიარა, ანუ 14 დღეში და 5 გაკვეთილზე ნაკლებშია. თანხა 3-5 სამუშაო დღეში ბრუნდება. ასევე უნდა ახსენოს Android 3.2-ის ხარვეზი, გამოსწორება 3.3 ვერსიაში მომავალ კვირას და ვებ ვერსია app.lingualeap.ge როგორც დროებითი გამოსავალი.
შეტყობინება 2 (დავითი): თანხის დაბრუნება - არა. 40 დღე და 23 გაკვეთილი წესს არ აკმაყოფილებს. თავაზიანად უარი, წესის ახსნა და გაუქმების გზა: პროფილი > გამოწერა > გაუქმება. პრემიუმი გადახდილი თვის ბოლომდე მოქმედებს.
შეტყობინება 3 (თამარი): ელფოსტა არ უნდა შეიცვალოს. მოთხოვნა giorgi.k2011@mail.ge-დან არ მოდის. ურჩიოს სპამის საქაღალდე, მისამართის შემოწმება და ბმულის თავიდან გაგზავნა. პაროლს არასდროს ითხოვს. თუ ბმული მაინც არ მოვა, საქმე მენეჯერს გადაეცეს.
ყველა პასუხი: 150 სიტყვაზე ნაკლები, ხელმოწერით „ლინგვალიპის მხარდაჭერა“.`,
  data: `Correct answers: 4 duplicate rows removed. Revenue after cleaning: 902.5 GEL (76 orders, average order 11.88 GEL). Best seller by quantity: Latte (43). By revenue: Latte (279.5 GEL). Best weekday: Sunday (236 GEL). Weakest day: Wednesday (76.5 GEL). Least sold: Lemonade (9, 63 GEL).
Missing prices: order 1009 Lemonade = 7, order 1034 Croissant = 5.
Good recommendations: a Latte + Croissant combo (the two top products) and a Wednesday promotion (weakest day).|სწორი პასუხები: წაიშალა 4 დუბლიკატი. შემოსავალი გასუფთავების შემდეგ: 902.5 ლარი (76 შეკვეთა, საშუალო შეკვეთა 11.88 ლარი). რაოდენობით ყველაზე გაყიდვადი: ლატე (43). შემოსავლით: ლატე (279.5 ლარი). საუკეთესო დღე: კვირა (236 ლარი). ყველაზე სუსტი დღე: ოთხშაბათი (76.5 ლარი). ყველაზე ნაკლებად გაყიდული: ლიმონათი (9, 63 ლარი).
დაკარგული ფასები: შეკვეთა 1009 ლიმონათი = 7, შეკვეთა 1034 კრუასანი = 5.
კარგი რეკომენდაციები: ლატე + კრუასანის კომბო (ორი ყველაზე გაყიდვადი) და ოთხშაბათის აქცია (ყველაზე სუსტი დღე).`,
  mkt: `Check: the budget adds up to exactly 300 GEL. The offer is right: 15% off only with a student ID, prices 89 to 129 GEL, launch on 12 January. One post a day is realistic for one person with a phone. Captions are in Georgian, under 220 characters, with a call to action.
Strong answers: put most of the budget on reels or stories aimed at ages 15-22 in Kutaisi, especially on launch day; use a code such as CAMPUS15 so sales can be counted in the shop; goals with numbers (views, followers, purchases with the code).
Weak signs: promises the shop did not make (free shoes, a bigger discount), a budget over 300, goals like "more popularity" with no number.|შემოწმება: ბიუჯეტის ჯამი ზუსტად 300 ლარია. შეთავაზება სწორია: 15% მხოლოდ სტუდენტური ბარათით, ფასები 89-დან 129 ლარამდე, სტარტი 12 იანვარს. დღეში ერთი პოსტი რეალურია ერთი ადამიანისთვის ტელეფონით. ტექსტები ქართულადაა, 220 სიმბოლოზე ნაკლები, მოწოდებით.
ძლიერი პასუხი: ბიუჯეტის უმეტესი ნაწილი რილსებსა და სთორებზე, 15-22 წლის ქუთაისელებზე, განსაკუთრებით სტარტის დღეს; კოდი, მაგალითად CAMPUS15, რომ მაღაზიაში გაყიდვები დაითვალონ; მიზნები რიცხვებით (ნახვები, გამომწერები, შესყიდვები კოდით).
სუსტი ნიშნები: დაპირებები, რაც მაღაზიას არ გაუკეთებია (უფასო ფეხსაცმელი, მეტი ფასდაკლება), 300-ზე მეტი ბიუჯეტი, მიზნები რიცხვის გარეშე, მაგალითად „მეტი პოპულარობა“.`,
  web: `Open the live link and test the form: age 12 and age 20 must be rejected, the email "abc" must be rejected, an empty name must be rejected, and each error must show next to its field. A correct sign-up hides the form and thanks the person by name.
Make the browser window narrow (about 360px) or open it on a phone: there should be no sideways scrolling.
Check the details are exact: Saturday 16 January 2027, 16:00 to 17:30, 12 Tsereteli St, Kutaisi, "The Little Prince". Open the code link: real labels on inputs, readable structure.|გახსენი ბმული და შეამოწმე ფორმა: ასაკი 12 და 20 უნდა უარყოს, ელფოსტა „abc“ უნდა უარყოს, ცარიელი სახელი უნდა უარყოს, და თითოეული შეცდომა თავისი ველის გვერდით უნდა გამოჩნდეს. სწორი რეგისტრაციისას ფორმა იმალება და გვერდი ადამიანს სახელით უხდის მადლობას.
ბრაუზერის ფანჯარა დაავიწროვე (დაახლოებით 360px) ან ტელეფონით გახსენი: გვერდითი სქროლი არ უნდა იყოს.
შეამოწმე, რომ დეტალები ზუსტია: შაბათი, 16 იანვარი 2027, 16:00-17:30, წერეთლის ქ. 12, ქუთაისი, „პატარა პრინცი“. გახსენი კოდის ბმული: ველებს ნამდვილი ლეიბლები აქვს, სტრუქტურა იკითხება.`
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
  `CREATE TABLE IF NOT EXISTS usage(user_id TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(user_id, day))`
];

const ago = d => new Date(Date.now() - d * 864e5).toISOString();

/* Demo accounts, all with the password demo1234. The password hashes were made ahead of time. */
function seedStatements(db) {
  const st = [];
  const user = (id, role, email, name, salt, pass, data, d) =>
    st.push(db.prepare("INSERT INTO users VALUES(?,?,?,?,?,?,?,?)").bind(id, role, email, name, salt, pass, JSON.stringify(data), ago(d)));
  user("u_luka", "student", "luka@edutech.ge", "ლუკა ბერიძე", "luka-seed-7f3a", "21aaca0830be505baa32c290d85f845ea013729b593821591749259fedbf894a",
    { school: "ქუთაისის №41 საჯარო სკოლა", grade: "11", city: "ქუთაისი", bio: "მიყვარს ფოტოგრაფია და სოციალური მედია. ვეძებ პირველ სამუშაოს მარკეტინგში." }, 40);
  user("u_nino", "employer", "nino@rioni.ge", "ნინო კაპანაძე", "nino-seed-2c9e", "45c1ee4bdb16d3bc039c1c24f7b486d9463f4325d1b355a66ebaedccb9b07129",
    { company: "რიონი ქოფი", title: "მფლობელი", city: "ქუთაისი" }, 60);
  user("u_mari", "student", "mariam@edutech.ge", "მარიამ ჯაფარიძე", "mari-seed-91bd", "5adad24ac786c7d6ee1ddf6540dc2ec7db5e3a033e94819c6a2f5bdb678a698a",
    { school: "კომაროვის სკოლა, ქუთაისი", grade: "12", city: "ქუთაისი", bio: "მაინტერესებს მონაცემები და Excel." }, 25);
  user("u_gio", "student", "giorgi@edutech.ge", "გიორგი ლომიძე", "gio-seed-44e1", "9fd33cb1910d6f96e8db82afd83761298b4d2d4df106fd52b15de083937d12ca",
    { school: "ქუთაისის №3 საჯარო სკოლა", grade: "10", city: "ქუთაისი", bio: "" }, 5);

  const sub = (id, task, student, ans, trace, chat, review, d) => {
    const at = ago(d), rat = ago(d - 0.1);
    chat = chat.map(([q, a, sec], i) => ({ q, a, sec, pastes: 0, at: ago(d - 0.02 * (i + 1)) }));
    const data = { versions: [{ at, ans, file: null, trace, lang: "ka", chat, review: Object.assign({ at: rat, dec: "accept" }, review) }] };
    st.push(db.prepare("INSERT INTO subs VALUES(?,?,?,?,?,?,?,?)").bind(id, task, student, "accepted", review.score, JSON.stringify(data), at, rat));
  };
  sub("s_luka_mkt", "mkt", "u_luka", {
    plan: `აუდიტორია: ქუთაისელი 15-22 წლის მოსწავლეები და სტუდენტები, რომლებიც დროს ინსტაგრამსა და ტიკტოკზე ატარებენ და ფასს აქცევენ ყურადღებას.
12 იან, რილსი: ყუთის გახსნა, სამი ფერი. „სატსური კამპუსი დღეს გამოვიდა! სტუდენტური ბარათით -15%. მოდი რუსთაველის გამზირზე და მოირგე.“
13 იან, სთორი: გამოკითხვა „რომელი ფერი გირჩევნია?“
14 იან, ფოტო: სამი სტუდენტი ჩვენს ფეხსაცმელში უნივერსიტეტთან. „89 ლარიდან. ბარათი გაქვს? -15% შენია.“
15 იან, რილსი: „1 წყვილი, 3 სტილი“: სკოლა, ვარჯიში, საღამო.
16 იან, სთორი: მონიშნე მეგობარი, ვისაც ახალი სპორტული სჭირდება.
17 იან, რილსი: მაღაზიის 15 წამიანი ტური და სად ვართ.
18 იან, ფოტო: მადლობა პირველ მყიდველებს, კოდი CAMPUS15 მოქმედებს.`,
    budget: `12 იან რილსი 80 ₾, 15 იან რილსი 60 ₾, 17 იან რილსი 60 ₾, 14 იან ფოტო 40 ₾, 16 იან სთორი 30 ₾, 18 იან ფოტო 30 ₾. ჯამი 300 ₾. ყველაზე მეტი სტარტის დღეზე, რადგან მაშინ არის სიახლე. რეკლამა მხოლოდ 15-22 წლის ქუთაისელებზე.`,
    goals: `#სატსურიკამპუსი #ქუთაისი #სტუდენტი
1) 15 000 ნახვა რილსებზე (ინსტაგრამის სტატისტიკა).
2) 150 ახალი გამომწერი.
3) 40 შესყიდვა კოდით CAMPUS15 (სალაროში ვითვლით).`,
    link: "" }, { min: 104, typed: 1460, pasted: 0, pastes: 0, away: 3 },
    [["სტარტის დღის რილსზე 80 ლარი დახარჯე, ყველაზე მეტი. როგორ გადაწყვიტე, რომ სწორედ ამ დღეს სჭირდებოდა ყველაზე მეტი?",
      "პირველ დღეს სიახლეა და ხალხი მაშინ ყველაზე მეტად ინტერესდება. ბუსტი რილსს უფრო მეტ ახალგაზრდას აჩვენებს, ანუ საწყისი დღე ყველაზე მნიშვნელოვანია.", 64],
     ["რატომ აირჩიე კოდი CAMPUS15 და როგორ დაითვლის მაღაზია, რამდენმა გამოიყენა?",
      "კოდს სალაროში ამბობენ ან აჩვენებენ და გამყიდველი ცხრილში ინიშნავს. ასე ვიცით, რომელი ყიდვა მოვიდა ინსტაგრამიდან.", 51],
     ["თუ ორი დღის შემდეგ რილსებს ბევრი ნახვა აქვს, მაგრამ მაღაზიაში არავინ მოდის, რას შეცვლიდი?",
      "ტექსტში ფასს და მისამართს უფრო მკაფიოდ დავწერდი და სთორიში რუკას დავდებდი. ფასდაკლებას შეზღუდულ დროს დავუწესებდი, მაგალითად მხოლოდ შაბათამდე.", 88]],
    { scores: [4, 5, 5, 4, 3], score: 84, understanding: "high",
      fb: "ძალიან კარგი გეგმაა: ბიუჯეტი ზუსტად 300 ლარია და კოდი CAMPUS15 მაღაზიას გაყიდვების დათვლის საშუალებას აძლევს. ინტერვიუში ყველა არჩევანი კარგად ახსენი. გასაუმჯობესებლად: სამი რილსი ერთ კვირაში ერთი ადამიანისთვის ბევრია, ერთი მათგანი მარტივი სთორით შეცვალე.",
      notes: "ლუკამ ბიუჯეტი და გაზომვის გზა დამაჯერებლად ახსნა. ნამუშევარი საკუთარი ჩანს." }, 9);
  sub("s_mari_data", "data", "u_mari", {
    dup: "4", rev: "902.5", topq: "ლატე (43 ცალი)", topr: "ლატე (279.5 ლარი)", day: "კვირა (236 ლარი)",
    sheet: "https://docs.google.com/spreadsheets/",
    recs: `1. ლატე + კრუასანის კომბო 10 ლარად: ორივე ყველაზე გაყიდვადია (43 და 36 ცალი), ერთად ყიდვა საშუალო შეკვეთას (11.88 ლარი) გაზრდის.
2. ოთხშაბათის აქცია, მაგალითად მეორე ყავა -50%: ოთხშაბათს მხოლოდ 76.5 ლარი შემოვიდა, კვირას კი 236.` },
    { min: 81, typed: 640, pasted: 0, pastes: 0, away: 6 },
    [["წაშალე 4 დუბლიკატი. როგორ იპოვე ისინი ცხრილში?",
      "order_id-ით დავალაგე და ვნახე, სად იყო ერთი ნომერი ორჯერ. მერე Remove duplicates გამოვიყენე და 80 სტრიქონიდან 76 დარჩა.", 47],
     ["რატომ ურჩიე აქცია ოთხშაბათს და არა, მაგალითად, სამშაბათს?",
      "ოთხშაბათი ყველაზე სუსტი დღეა, 76.5 ლარი. სამშაბათს 113 იყო, ანუ ოთხშაბათს ზრდისთვის ყველაზე მეტი ადგილია.", 39],
     ["ნინო რომ გითხრას, ლიმონათი ზაფხულში კარგად იყიდებაო, რამეს შეცვლიდი შენს დასკვნებში?",
      "ნოემბრის მონაცემებით ლიმონათი ბოლოა, მაგრამ ეს ზამთარია. მენიუდან არ ამოვიღებდი, ჯერ ზაფხულის მონაცემებს შევხედავდი.", 58]],
    { scores: [5, 5, 4, 5, 4], score: 92, understanding: "high",
      fb: "ყველა რიცხვი სწორია და ორივე რეკომენდაცია რიცხვებს ეყრდნობა. ინტერვიუში ზუსტად ახსენი, როგორ იპოვე დუბლიკატები. დიაგრამას სათაური და ღერძების სახელები დაამატე და სრულყოფილი იქნება.",
      notes: "მარიამმა ყველა ნაბიჯი ზუსტად აღწერა და კითხვებს ციფრებით უპასუხა. ძლიერი კანდიდატია ანალიტიკისთვის." }, 14);
  const cert = (id, sub, student, task, title, co, score, d) =>
    st.push(db.prepare("INSERT INTO certs VALUES(?,?,?,?,?,?,?,?,?)").bind(id, sub, student, task, title, score, MANAGER, co, ago(d)));
  cert("ET-K7Q2MD", "s_luka_mkt", "u_luka", "mkt", "Plan a launch week on Instagram for Satsuri Shoes|დაგეგმე სატსური შუზის ინსტაგრამის სასტარტო კვირა", "Satsuri Shoes|სატსური შუზი", 84, 8.9);
  cert("ET-R4X9TB", "s_mari_data", "u_mari", "data", "Find what sells best at Rioni Coffee|გაარკვიე, რა იყიდება საუკეთესოდ რიონი ქოფიში", "Rioni Coffee|რიონი ქოფი", 92, 13.9);
  st.push(db.prepare("INSERT INTO invites VALUES(?,?,?,?,?)").bind("i_seed", "u_nino", "u_mari",
    "გამარჯობა მარიამ! შენი ანალიზი ძალიან მოგვეწონა. შეგიძლია მომავალ კვირას 30 წუთით შემოგვიარო რიონი ქოფიში გასაუბრებაზე?", ago(12)));
  return st;
}

let ready = null;
function init(env) {
  if (!ready) ready = (async () => {
    await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s)));
    const c = await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first();
    if (!c || !c.n) await env.DB.batch(seedStatements(env.DB));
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

/* Built-in tasks come from tasks.json, the same file the browser reads. */
let BUILT = null;
async function builtIn(env, url) {
  if (!BUILT) {
    const r = await env.ASSETS.fetch(new Request(new URL("/tasks.json", url)));
    BUILT = Object.fromEntries((await r.json()).tasks.map(t => [t.id, t]));
  }
  return BUILT;
}
/* A task in one shape for both kinds: {id, title, co, crit:[[name,desc]], ctx, deliver, q, res, key, owner} */
async function taskInfo(env, url, id) {
  const b = await builtIn(env, url);
  if (b[id]) return Object.assign({}, b[id], { key: KEYS[id] || "", owner: null });
  const r = await env.DB.prepare("SELECT * FROM tasks WHERE id=?").bind(id).first();
  if (!r) return null;
  return Object.assign(parse(r.data), { id, owner: r.owner_id, created: r.created });
}
const postedQ = d => [{ k: "answer", t: "long", req: true, label: "Your work|შენი ნამუშევარი" }, { k: "link", t: "url", req: !!d.link, label: "Link to your work|ბმული შენს ნამუშევარზე" }];
const canSee = (u, sub, info) => u && (u.role === "employer" ? (!info.owner || info.owner === u.id) : sub.student_id === u.id);

/* ---------- 4. The AI Manager ---------- */
async function claude(env, system, user, maxTokens) {
  if (!env.ANTHROPIC_API_KEY) { const e = new Error("no_key"); e.code = "manager_offline"; throw e; }
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: env.MANAGER_MODEL || MODEL, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] })
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error((d.error && d.error.message) || ("http " + r.status)); e.code = "manager_error"; throw e; }
  return (d.content || []).filter(c => c.type === "text").map(c => c.text).join("").trim();
}
async function spend(env, userId) {
  const day = now().slice(0, 10);
  const r = await env.DB.prepare("SELECT n FROM usage WHERE user_id=? AND day=?").bind(userId, day).first();
  if (r && r.n >= DAILY_CALLS) { const e = new Error("limit"); e.code = "daily_limit"; throw e; }
  await env.DB.prepare("INSERT INTO usage VALUES(?,?,1) ON CONFLICT(user_id, day) DO UPDATE SET n=n+1").bind(userId, day).run();
}
function brief(info, v) {
  const L = s => en(s);
  const res = info.res ? (info.res.kind === "file" ? `The student received a data file (${info.res.name}).` : "Material given to the student:\n" + L(info.res.body)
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
${v.lang !== "en" ? "Note: the student worked in Georgian. Georgian forms of names, signatures and phrases from the material (for example the Georgian company signature) are fully correct.\n" : ""}Time from first keystroke to submit: ${t.min || 0} min. Characters typed: ${t.typed || 0}. Characters pasted: ${t.pasted || 0} in ${t.pastes || 0} pastes. Time spent away from the page: ${t.away || 0} min.`;
}
const langName = v => v.lang === "en" ? "English" : "Georgian (ქართული)";
const who_ = info => `You are "the Manager", an experienced, friendly manager at ${en(info.co)} in Kutaisi, Georgia. On EduTech, school students do practice job tasks; you review their work like a real first manager would.`;

async function askQuestion(env, info, v) {
  const n = v.chat.length + 1;
  const kinds = ["how they did one specific step of THEIR work", "why they made one specific choice in THEIR work (a number, a decision, a sentence they wrote)", "a short what-if: what they would change in THEIR work if one thing were different"];
  const system = `${who_(info)}
The student has submitted. You now interview them in a short chat to check two things: that they understand their own work, and that they really did it themselves.
Rules for this message:
- Ask exactly ONE question, at most 2 short sentences, no greeting, no preamble.
- Make it about ${kinds[(n - 1) % 3]}, so that it cannot be answered without having done the work.
- Never reveal correct answers or grading notes, and never say whether the work is right yet.
- Do not repeat an earlier question.
- Write in ${langName(v)}, in simple words a 15-year-old understands.
Output only the question.`;
  const prev = v.chat.filter(c => c.a).map((c, i) => `Q${i + 1}: ${c.q}\nA${i + 1}: ${c.a}`).join("\n\n");
  const user = `${brief(info, v)}\n\n# GRADING NOTES (secret)\n${en(info.key) || "(none)"}\n\n${prev ? "# INTERVIEW SO FAR\n" + prev + "\n\n" : ""}Write question ${n} of ${QUESTIONS}.`;
  return (await claude(env, system, user, 800)).trim().replace(/^["“„]|["”“]$/g, "").slice(0, 1200);
}

/* Reads the grading reply. Strict JSON first; if the model added stray text or line breaks, pull the fields out one by one. */
function readGrade(text, n) {
  const t = String(text || "").replace(/```(json)?/gi, "");
  let o = null;
  const a = t.indexOf("{"), z = t.lastIndexOf("}");
  if (a >= 0 && z > a) { try { o = JSON.parse(t.slice(a, z + 1)); } catch (e) { try { o = JSON.parse(t.slice(a, z + 1).replace(/\r?\n/g, " ")); } catch (e2) { o = null; } } }
  if (!o) {
    const sc = t.match(/"scores"\s*:\s*\[([^\]]*)\]/), un = t.match(/"understanding"\s*:\s*"(\w+)"/);
    const fb = t.match(/"feedback"\s*:\s*"([\s\S]*?)"\s*,\s*"notes"/), no = t.match(/"notes"\s*:\s*"([\s\S]*?)"\s*\}/);
    if (sc) o = { scores: sc[1].split(",").map(x => +x.replace(/[^\d.]/g, "")), understanding: un && un[1], feedback: fb && fb[1].replace(/\\n/g, "\n").replace(/\\"/g, '"'), notes: no && no[1].replace(/\\n/g, "\n").replace(/\\"/g, '"') };
  }
  if (!o || !Array.isArray(o.scores) || !o.feedback) return null;
  const scores = o.scores.slice(0, n).map(x => Math.max(0, Math.min(5, Math.round(+x || 0))));
  if (scores.length !== n) return null;
  return Object.assign(o, { scores });
}

async function grade(env, info, v) {
  const n = info.crit.length;
  const system = `${who_(info)}
Grade the student's work together with their interview answers.
- Score each of the ${n} criteria from 0 to 5: 5 = what a good junior employee would hand in, 3 = acceptable with clear gaps, 1 = very weak, 0 = missing.
- Use the grading notes to check facts and numbers.
- The interview matters. If the answers show the student does not understand their own work, contradicts it, or gives empty answers, lower the scores and set understanding to "low". Simple language and small mistakes from a teenager are fine.
- A lot of pasted text in the work trace together with weak interview answers is a warning sign. Pasting alone is not.
Return ONLY a JSON object, no other text:
{"scores":[${Array(n).fill("0-5").join(",")}],"understanding":"high"|"medium"|"low","feedback":"3 to 5 sentences to the student in ${langName(v)}: one specific strength first, then the most important concrete fixes","notes":"1 or 2 sentences in ${langName(v)} for employers: how trustworthy this work looks and what the interview showed"}`;
  const chat = v.chat.map((c, i) => `Q${i + 1}: ${c.q}\nA${i + 1}: ${c.a}  (answered in ${c.sec || "?"} s, paste attempts blocked: ${c.pastes || 0})`).join("\n\n");
  const user = `${brief(info, v)}\n\n# GRADING NOTES (secret)\n${en(info.key) || "(none)"}\n\n# INTERVIEW\n${chat}`;
  let o = null, text = "";
  for (let attempt = 0; attempt < 2 && !o; attempt++) {
    text = await claude(env, system, user, 1500);
    o = readGrade(text, n);
  }
  if (!o) { const e = new Error("bad grade output: " + text.slice(0, 300)); e.code = "manager_error"; throw e; }
  const scores = o.scores;
  const understanding = ["high", "medium", "low"].includes(o.understanding) ? o.understanding : "medium";
  const score = Math.round(scores.reduce((a, b) => a + b, 0) / (5 * n) * 100);
  const dec = score >= PASS && understanding !== "low" ? "accept" : "changes";
  return { at: now(), scores, score, understanding, dec, fb: str(o.feedback, 2000), notes: str(o.notes, 800) };
}

/* Moves an interview one step: asks the next question, or grades after the last answer. */
async function advance(env, url, s, me) {
  const info = await taskInfo(env, url, s.task_id);
  const d = parse(s.data), v = d.versions[d.versions.length - 1];
  if (s.status !== "interview") return null;
  const open = v.chat.length && !v.chat[v.chat.length - 1].a;
  if (open) return null;
  await spend(env, me.id);
  const at = now();
  let status = "interview", score = null, cert = null;
  if (v.chat.length < QUESTIONS) {
    v.chat.push({ q: await askQuestion(env, info, v), a: "", at });
  } else {
    v.review = await grade(env, info, v);
    status = v.review.dec === "accept" ? "accepted" : "changes";
    score = v.review.score;
  }
  const st = [env.DB.prepare("UPDATE subs SET status=?, score=?, data=?, updated=? WHERE id=? AND status='interview'").bind(status, score, JSON.stringify(d), at, s.id)];
  if (status === "accepted") {
    cert = "ET-" + rid(6).toUpperCase();
    st.push(env.DB.prepare("INSERT OR IGNORE INTO certs VALUES(?,?,?,?,?,?,?,?,?)").bind(cert, s.id, s.student_id, s.task_id, info.title, score, MANAGER, info.co, at));
  }
  await env.DB.batch(st);
  return { status, cert };
}

/* ---------- 5. API routes ---------- */
async function loadSub(env, id) {
  return env.DB.prepare("SELECT s.*, u.name AS student, u.data AS sd FROM subs s JOIN users u ON u.id=s.student_id WHERE s.id=?").bind(id).first();
}
async function subOut(env, url, s, me) {
  const sd = parse(s.sd), d = parse(s.data);
  for (const v of d.versions) if (v.review && me.role === "student") delete v.review.notes;
  const out = { id: s.id, task_id: s.task_id, student_id: s.student_id, student: s.student, school: sd.school || "", grade: sd.grade || "", status: s.status, score: s.score, created: s.created, updated: s.updated, data: d };
  const c = await env.DB.prepare("SELECT id FROM certs WHERE sub_id=?").bind(s.id).first();
  if (c) out.cert = c.id;
  return out;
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

  /* Public: tasks posted by employers, verify, public profile */
  if (route === "tasks" && m === "GET") {
    const r = await env.DB.prepare("SELECT * FROM tasks ORDER BY created DESC").all();
    return j({ tasks: r.results.map(x => { const d = parse(x.data); delete d.key; return Object.assign(d, { id: x.id, owner: x.owner_id, created: x.created, q: postedQ(d) }); }) });
  }
  if (p[0] === "verify" && p[1] && m === "GET") {
    const c = await env.DB.prepare("SELECT c.*, u.name AS student FROM certs c JOIN users u ON u.id=c.student_id WHERE c.id=?").bind(p[1].toUpperCase()).first();
    return c ? j({ cert: c }) : fail("not_found", 404);
  }
  if (p[0] === "public" && p[1] && m === "GET") {
    const u = await env.DB.prepare("SELECT * FROM users WHERE id=? AND role='student'").bind(p[1]).first();
    if (!u) return fail("not_found", 404);
    const subs = await env.DB.prepare("SELECT * FROM subs WHERE student_id=? AND status='accepted' ORDER BY updated DESC").bind(u.id).all();
    const certs = await env.DB.prepare("SELECT * FROM certs WHERE student_id=? ORDER BY created DESC").bind(u.id).all();
    const work = subs.results.map(s => { const d = parse(s.data), v = d.versions[d.versions.length - 1], r = v.review || {};
      return { id: s.id, task_id: s.task_id, score: s.score, at: s.updated, fb: r.fb, understanding: r.understanding, min: (v.trace || {}).min, tries: d.versions.length }; });
    return j({ user: pub(u), work, certs: certs.results });
  }

  /* Everything below needs a signed-in user */
  const me = await who(req, env);
  if (!me) return fail("auth", 401);

  if (route === "logout" && m === "POST") { await env.DB.prepare("DELETE FROM sessions WHERE token=?").bind(me.token).run(); return j({ ok: true }); }
  if (route === "me" && m === "GET") {
    delete me.token;
    const out = { user: me };
    if (me.role === "student") {
      const inv = await env.DB.prepare("SELECT i.*, u.name AS by, u.data AS bd FROM invites i JOIN users u ON u.id=i.employer_id WHERE i.student_id=? ORDER BY i.created DESC").bind(me.id).all();
      out.invites = inv.results.map(i => ({ id: i.id, by: i.by, co: parse(i.bd).company || "", msg: i.msg, at: i.created }));
      out.certs = (await env.DB.prepare("SELECT * FROM certs WHERE student_id=? ORDER BY created DESC").bind(me.id).all()).results;
    } else {
      out.invited = (await env.DB.prepare("SELECT COUNT(*) AS n FROM invites WHERE employer_id=?").bind(me.id).first()).n;
      out.posted = (await env.DB.prepare("SELECT COUNT(*) AS n FROM tasks WHERE owner_id=?").bind(me.id).first()).n;
    }
    return j(out);
  }
  if (route === "me" && m === "PUT") {
    const name = clean(body.name, 80);
    if (name.length < 2) return fail("name");
    if (me.role === "employer" && !str(body.company, 80)) return fail("company");
    await env.DB.prepare("UPDATE users SET name=?, data=? WHERE id=?").bind(name, JSON.stringify(profileFields(body, me.role)), me.id).run();
    return j({ ok: true });
  }

  /* A small change marker, so open pages know when to refresh */
  if (route === "summary" && m === "GET") {
    if (me.role === "employer") {
      const r = await env.DB.prepare("SELECT COUNT(*) AS n, MAX(s.updated) AS last, SUM(CASE WHEN s.status='interview' THEN 1 ELSE 0 END) AS live FROM subs s LEFT JOIN tasks t ON t.id=s.task_id WHERE t.id IS NULL OR t.owner_id=?").bind(me.id).first();
      const inv = await env.DB.prepare("SELECT COUNT(*) AS n FROM invites WHERE employer_id=?").bind(me.id).first();
      return j({ live: r.live || 0, sig: `${r.n}|${r.last}|${inv.n}` });
    }
    const r = await env.DB.prepare("SELECT COUNT(*) AS n, MAX(updated) AS last FROM subs WHERE student_id=?").bind(me.id).first();
    const i = await env.DB.prepare("SELECT COUNT(*) AS n FROM invites WHERE student_id=?").bind(me.id).first();
    return j({ sig: `${r.n}|${r.last}|${i.n}`, invites: i.n });
  }

  /* Attachments: stored as base64 text, returned as JSON */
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

  /* Submissions and the interview */
  if (route === "subs" && m === "GET") {
    let r;
    if (me.role === "student") r = await env.DB.prepare("SELECT s.*, u.name AS student FROM subs s JOIN users u ON u.id=s.student_id WHERE s.student_id=? ORDER BY s.updated DESC").bind(me.id).all();
    else r = await env.DB.prepare("SELECT s.*, u.name AS student FROM subs s JOIN users u ON u.id=s.student_id LEFT JOIN tasks t ON t.id=s.task_id WHERE t.id IS NULL OR t.owner_id=? ORDER BY s.updated DESC").bind(me.id).all();
    return j({ subs: r.results.map(s => { const d = parse(s.data), v = d.versions[d.versions.length - 1]; delete s.data;
      return Object.assign(s, { tries: d.versions.length, answered: v.chat.filter(c => c.a).length, understanding: v.review ? v.review.understanding : null }); }) });
  }
  if (route === "subs" && m === "POST") {
    if (me.role !== "student") return fail("role", 403);
    const info = await taskInfo(env, url, str(body.task, 40));
    if (!info) return fail("task", 404);
    const ans = {};
    for (const q of (info.q || postedQ(info))) ans[q.k] = str((body.ans || {})[q.k], 8000);
    if (!Object.values(ans).some(v => v)) return fail("empty");
    const t = body.trace || {}, num = (x, max) => Math.min(max, Math.max(0, Math.round(+x || 0)));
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
    if (!info || !canSee(me, s, info)) return fail("not_found", 404);
    if (!p[2] && m === "GET") return j({ sub: await subOut(env, url, s, me) });
    if (me.id !== s.student_id) return fail("role", 403);
    /* The student answers the open question; then the Manager asks the next one or grades */
    if (p[2] === "answer" && m === "POST") {
      const d = parse(s.data), v = d.versions[d.versions.length - 1], last = v.chat[v.chat.length - 1];
      if (s.status !== "interview" || !last || last.a) return fail("no_question", 409);
      const a = str(body.a, 3000);
      if (a.length < 2) return fail("empty");
      Object.assign(last, { a, sec: Math.max(0, Math.round(+body.sec || 0)), pastes: Math.max(0, Math.round(+body.pastes || 0)), aat: now() });
      await env.DB.prepare("UPDATE subs SET data=?, updated=? WHERE id=?").bind(JSON.stringify(d), now(), s.id).run();
      s.data = JSON.stringify(d);
    } else if (!(p[2] === "next" && m === "POST")) return fail("no_route", 404);
    try { await advance(env, url, s, me); }
    catch (e) { return fail(e.code || "manager_error", e.code === "daily_limit" ? 429 : 502, { detail: String(e.message || e).slice(0, 300), sub: await subOut(env, url, await loadSub(env, s.id), me) }); }
    return j({ sub: await subOut(env, url, await loadSub(env, s.id), me) });
  }

  /* Employers: students, invites, posting tasks */
  if (route === "students" && m === "GET") {
    if (me.role !== "employer") return fail("role", 403);
    const r = await env.DB.prepare(`SELECT u.id, u.name, u.data, u.created,
      (SELECT COUNT(*) FROM subs s WHERE s.student_id=u.id AND s.status='accepted') AS done,
      (SELECT ROUND(AVG(score)) FROM subs s WHERE s.student_id=u.id AND s.status='accepted') AS avg,
      (SELECT COUNT(*) FROM invites i WHERE i.student_id=u.id AND i.employer_id=?) AS invited
      FROM users u WHERE u.role='student' ORDER BY done DESC, avg DESC, u.created DESC`).bind(me.id).all();
    return j({ students: r.results.map(x => { const d = parse(x.data); return { id: x.id, name: x.name, school: d.school || "", grade: d.grade || "", city: d.city || "", bio: d.bio || "", done: x.done, avg: x.avg, invited: x.invited > 0 }; }) });
  }
  if (route === "invites" && m === "POST") {
    if (me.role !== "employer") return fail("role", 403);
    const st = await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='student'").bind(str(body.student, 40)).first();
    const msg = str(body.msg, 1000);
    if (!st) return fail("not_found", 404);
    if (msg.length < 5) return fail("message");
    await env.DB.prepare("INSERT INTO invites VALUES(?,?,?,?,?)").bind("i_" + rid(10), me.id, st.id, msg, now()).run();
    return j({ ok: true });
  }
  if (route === "tasks" && m === "POST") {
    if (me.role !== "employer") return fail("role", 403);
    const lines = (v, n) => String(v || "").split("\n").map(x => clean(x, 300)).filter(Boolean).slice(0, n);
    const d = { title: clean(body.title, 120), f: Math.max(0, Math.min(6, Math.round(+body.f || 0))), lvl: body.lvl === "mid" ? "mid" : "beg", min: Math.max(10, Math.min(600, Math.round(+body.min || 60))),
      co: me.company, sum: clean(body.sum, 300), ctx: [clean(body.ctx, 3000)], deliver: lines(body.deliver, 10),
      crit: lines(body.crit, 8).map(x => { const i = x.indexOf(":"); return i > 0 ? [x.slice(0, i).trim(), x.slice(i + 1).trim()] : [x, ""]; }),
      link: !!body.link, key: str(body.key, 2000) };
    if (d.title.length < 4 || d.ctx[0].length < 20) return fail("task_text");
    if (d.crit.length < 2) return fail("criteria");
    const id = "t_" + rid(8);
    await env.DB.prepare("INSERT INTO tasks VALUES(?,?,?,?)").bind(id, me.id, JSON.stringify(d), now()).run();
    return j({ id });
  }
  if (p[0] === "tasks" && p[1] && m === "DELETE") {
    const t = await env.DB.prepare("SELECT * FROM tasks WHERE id=? AND owner_id=?").bind(p[1], me.id).first();
    if (!t) return fail("not_found", 404);
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM subs WHERE task_id=?").bind(t.id).first();
    if (n.n) return fail("has_work", 409);
    await env.DB.prepare("DELETE FROM tasks WHERE id=?").bind(t.id).run();
    return j({ ok: true });
  }
  return fail("no_route", 404);
}

/* Reset everything to the demo data (needs the secret code, see README) */
async function reset(env, code) {
  const h = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(code || ""))));
  if (h !== RESET_HASH) return fail("code", 403);
  await env.DB.batch(["sessions", "tasks", "subs", "files", "certs", "invites", "usage", "users"].map(t => env.DB.prepare("DELETE FROM " + t)));
  await env.DB.batch(seedStatements(env.DB));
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

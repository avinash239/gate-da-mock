"use strict";
/* ---------- setup ---------- */
const PARTS = ["General Aptitude", "Data Science and AI"];
let PAPER, SECTIONS, QUESTIONS, TOTAL; // the mock that is open

function usePaper(paper) {
  PAPER = paper;
  SECTIONS = paper.sections;
  paper.questions ??= arrange(SECTIONS.flatMap((s, si) => s.questions.map(q => ({ ...q, si, part: si ? 1 : 0 }))));
  QUESTIONS = paper.questions;
  QUESTIONS.forEach((q, i) => { q.i = i; q.n = i + 1; });
  TOTAL = QUESTIONS.reduce((sum, q) => sum + q.marks, 0);
}

/* Like the real paper: aptitude first, then all other subjects mixed, 1-mark questions before 2-mark ones.
   The shuffle is fixed, so everyone gets the same order and saved answers stay with their questions. */
function arrange(all) {
  let seed = 2027;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const mix = list => {
    const left = list.map(q => [random(), q]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const out = [];
    while (left.length) {
      const size = q => left.filter(x => x.si === q.si).length;
      const last = out.at(-1)?.si;
      let k = left.findIndex(q => q.si !== last && size(q) * 2 > left.length); // place a crowded subject before it bunches up
      if (k < 0) k = left.findIndex(q => q.si !== last);
      out.push(...left.splice(Math.max(k, 0), 1));
    }
    return out;
  };
  const pick = (part, two) => all.filter(q => q.part === part && (q.marks > 1) === two);
  return [...pick(0, false), ...pick(0, true), ...mix(pick(1, false)), ...mix(pick(1, true))];
}
const TYPE_NAME = { mcq: "MCQ", msq: "MSQ", nat: "NAT" };
const app = document.getElementById("app");

let state = null;      // the attempt in progress, saved in this browser
let draft = null;      // what is selected on screen but not yet saved
let shownAt = 0;       // when the current question was opened
let ticker = null;

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const letter = i => String.fromCharCode(65 + i);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const num = x => String(Math.round(x * 100) / 100).replace("-", "−");
const penalty = q => q.type === "mcq" ? q.marks * PAPER.negative : 0;
const isEmpty = a => a === null || a === undefined || a.length === 0;
const same = (a, b) => JSON.stringify(isEmpty(a) ? null : a) === JSON.stringify(isEmpty(b) ? null : b);

/* ---------- saved in this browser ----------
   exam:<paper id>     the attempt in progress
   results:<paper id>  every finished attempt, oldest first */
function write(key, value) {
  try { value ? localStorage.setItem(key, JSON.stringify(value)) : localStorage.removeItem(key); return true; } catch { return false; /* private mode or full: the exam still works until the tab closes */ }
}
function read(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }
const fits = s => !!s && Array.isArray(s.answers) && s.answers.length === QUESTIONS.length;
const store = value => write("exam:" + PAPER.id, value);

function saveResult(s) {
  const list = savedResults().filter(x => x.start !== s.start);
  list.push({ name: s.name, start: s.start, answers: s.answers, times: s.times.map(Math.round), timeUp: !!s.timeUp });
  return write("results:" + PAPER.id, list);
}
function savedResults() {
  const list = read("results:" + PAPER.id);
  return Array.isArray(list) ? list.filter(fits) : [];
}
/* The attempt in progress. A finished one found here (saved before the site kept a list) moves to the results. */
function load() {
  const s = read("exam:" + PAPER.id);
  if (!fits(s)) return null;
  if (!s.done) return s;
  if (saveResult(s)) store(null);
  return null;
}
function math(el) {
  renderMathInElement(el, { delimiters: [{ left: "\\[", right: "\\]", display: true }, { left: "\\(", right: "\\)", display: false }], throwOnError: false });
}
function toast(text) {
  const t = document.getElementById("toast");
  t.textContent = text;
  t.className = "on";
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.className = ""; }, 3500);
}
function clock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(v => String(v).padStart(2, "0")).join(":");
}
const shortTime = s => s < 60 ? `${Math.round(s)}s` : `${Math.floor(s / 60)}m ${String(Math.round(s) % 60).padStart(2, "0")}s`;

/* ---------- scoring ---------- */
function isCorrect(q, a) {
  if (q.type === "nat") {
    const v = Number(a);
    return a.trim() !== "" && v >= q.ans[0] - 1e-9 && v <= q.ans[1] + 1e-9;
  }
  return a.length === q.ans.length && q.ans.every(x => a.includes(x));
}
function grade(answers, times) {
  return QUESTIONS.map((q, i) => {
    const a = answers[i];
    const status = isEmpty(a) ? "skipped" : isCorrect(q, a) ? "correct" : "wrong";
    return { q, a, status, time: times[i] || 0, score: status === "correct" ? q.marks : status === "wrong" ? -penalty(q) : 0 };
  });
}
function summarise(rows) {
  const count = s => rows.filter(r => r.status === s).length;
  const max = rows.reduce((t, r) => t + r.q.marks, 0);
  const won = rows.reduce((t, r) => t + (r.status === "correct" ? r.q.marks : 0), 0);
  return {
    n: rows.length, correct: count("correct"), wrong: count("wrong"), skipped: count("skipped"), max, won,
    score: rows.reduce((t, r) => t + r.score, 0), time: rows.reduce((t, r) => t + r.time, 0), pct: Math.round(100 * won / max)
  };
}
const level = pct => pct < 40 ? { cls: "weak", icon: "✕", text: "Weak" } : pct < 75 ? { cls: "mid", icon: "!", text: "Needs practice" } : { cls: "strong", icon: "✓", text: "Strong" };

/* ---------- start page ---------- */
const LEGEND = [["nv", "Not visited"], ["na", "Not answered"], ["an", "Answered"], ["mk", "Marked for review"], ["am", "Answered and marked for review (will be scored)"]];

function earlierVersion() {
  const s = PAPER.earlier && read("exam:" + PAPER.earlier.id);
  return s ? `<p class="notice">This mock was updated. Your ${s.done ? "result" : "exam in progress"} from the earlier version is kept: <a href="${PAPER.earlier.path}">open the earlier version</a>.</p>` : "";
}
const day = t => new Date(t).toLocaleString([], { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

function homePage() {
  clearInterval(ticker);
  state = null;
  const cards = PAPERS.map((paper, k) => {
    usePaper(paper);
    const open = load();
    const results = savedResults();
    const left = open ? open.end - Date.now() : 0;
    const rows = results.map((s, n) => {
      const sum = summarise(grade(s.answers, s.times));
      return `<tr><td>${day(s.start)}</td><td>${esc(s.name)}</td><td><b>${num(sum.score)}</b> / ${sum.max}</td><td>${sum.correct}</td><td>${sum.wrong}</td><td>${sum.skipped}</td><td><button data-do="result" data-k="${k}" data-n="${n}">See result</button></td></tr>`;
    }).reverse().join("");
    return `<section class="card mock" data-paper="${esc(paper.id)}"><div class="mhead"><div><h2>${esc(paper.title)}</h2><p class="dim">${QUESTIONS.length} questions, ${TOTAL} marks, ${paper.minutes} minutes</p></div>
      <div class="row">${open ? `<button class="primary" data-do="resume" data-k="${k}">${left > 0 ? "Continue exam" : "See result"}</button><button data-do="fresh" data-k="${k}">Start again</button>`
        : `<button class="primary" data-do="start" data-k="${k}">${results.length ? "Take again" : "Start"}</button>`}</div></div>
      ${open ? `<p class="notice">${left > 0 ? `${esc(open.name)} has an exam in progress. Time left: ${clock(left / 1000)}, and the clock is running.` : `Time ended for ${esc(open.name)}'s exam. The saved answers are ready to be scored.`}</p>` : ""}
      ${earlierVersion()}
      ${rows ? `<h3>Results</h3><div class="scroll"><table class="data"><thead><tr><th>Date</th><th>Name</th><th>Score</th><th>Correct</th><th>Wrong</th><th>Skipped</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : ""}</section>`;
  }).join("");
  app.innerHTML = `<div class="start"><header class="bar"><b>GATE DA Mock Exams</b><span>Data Science and Artificial Intelligence</span></header>
    <main><h1>Choose a mock</h1>${cards}
      <p class="fine">Results and exams in progress are saved only in this browser on this device. Clearing the browser's site data removes them. To keep a result elsewhere, open it and copy its link or print it.</p>
      <p class="fine">These are independent practice tests. They are not connected with GATE, the IITs or TCS.</p></main></div>`;
  app.querySelector("main").onclick = e => {
    const b = e.target.closest("button[data-do]");
    if (!b) return;
    usePaper(PAPERS[Number(b.dataset.k)]);
    if (b.dataset.do === "result") return resultPage(savedResults()[Number(b.dataset.n)], false);
    if (b.dataset.do === "start") return startPage();
    if (b.dataset.do === "fresh") return ask("Start again?", "<p>This removes the exam in progress. Finished results stay.</p>", "Start again", () => { store(null); startPage(); });
    state = load();
    state ? beginExam() : homePage();
  };
  scrollTo(0, 0);
}

function startPage() {
  app.innerHTML = `<div class="start">
    <header class="bar"><b>${esc(PAPER.title)}</b><span class="grow"></span><button id="home">All mocks</button></header>
    <main class="card">
      <h1>Instructions</h1>
      <div class="facts"><div><b>${QUESTIONS.length}</b>questions</div><div><b>${TOTAL}</b>marks</div><div><b>${PAPER.minutes}</b>minutes</div></div>
      <h2>Question types and marks</h2>
      <table><thead><tr><th>Type</th><th>How to answer</th><th>Wrong answer</th></tr></thead><tbody>
        <tr><td>MCQ</td><td>One option is correct</td><td>Lose one third of the marks</td></tr>
        <tr><td>MSQ</td><td>One or more options are correct. Choose all of them, there are no partial marks</td><td>0</td></tr>
        <tr><td>NAT</td><td>Type a number</td><td>0</td></tr></tbody></table>
      <h2>During the exam</h2>
      <ul>
        <li>Your answer counts only after you press <b>Save &amp; Next</b> or <b>Mark for Review &amp; Next</b>. Going to another question by its number does not save it.</li>
        <li>General Aptitude comes first. All Data Science and AI topics follow in mixed order. You can answer in any order.</li>
        <li>The clock keeps running if you close or refresh the page. Open the same link in the same browser to continue.</li>
        <li>The exam submits itself when the time ends. You then see your score, every answer explained, and your weak topics.</li>
      </ul>
      <h2>Question colours</h2>
      <div class="legend">${LEGEND.map(([c, t]) => `<div><i class="pal ${c}"></i>${t}</div>`).join("")}</div>
      <form id="go">
        <label for="name">Your name</label><input id="name" maxlength="40" required autocomplete="name">
        <label class="check"><input type="checkbox" required> I have read the instructions</label>
        <button class="primary">Start exam</button>
      </form>
    </main></div>`;
  document.getElementById("home").onclick = homePage;
  document.getElementById("go").onsubmit = e => {
    e.preventDefault();
    const name = document.getElementById("name").value.trim() || "Candidate";
    const now = Date.now();
    state = { name, start: now, end: now + PAPER.minutes * 60000, cur: 0, answers: QUESTIONS.map(() => null), marked: QUESTIONS.map(() => false), seen: QUESTIONS.map(() => false), times: QUESTIONS.map(() => 0), done: false };
    document.documentElement.requestFullscreen?.().catch(() => {});
    beginExam();
  };
  scrollTo(0, 0);
}

/* ---------- dialog ---------- */
function ask(title, html, yes, onYes) {
  const d = document.createElement("dialog");
  d.innerHTML = `<h2>${esc(title)}</h2>${html}<div class="row"><button class="primary" value="yes">${esc(yes)}</button><button value="no">Go back</button></div>`;
  d.addEventListener("click", e => {
    if (e.target.tagName !== "BUTTON") return;
    d.close();
    if (e.target.value === "yes") onYes();
  });
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
}

/* ---------- exam page ---------- */
function statusOf(i) {
  if (state.marked[i]) return isEmpty(state.answers[i]) ? "mk" : "am";
  if (!isEmpty(state.answers[i])) return "an";
  return state.seen[i] ? "na" : "nv";
}
const STATUS_TEXT = { nv: "not visited", na: "not answered", an: "answered", mk: "marked for review", am: "answered and marked for review" };

function beginExam() {
  app.innerHTML = `<div class="exam">
    <header class="bar"><b>${esc(PAPER.title)}</b><span class="grow"></span><button id="calcBtn">Calculator</button><button id="panelBtn">Questions</button></header>
    <nav class="tabs"><div id="tabs"></div><div class="time">Time left <b id="time" role="timer"></b></div></nav>
    <main class="paper">
      <div class="qhead"><b id="qno" tabindex="-1"></b><span id="qtype"></span><span class="grow"></span><span id="qmarks"></span></div>
      <div class="qbody" id="qbody"></div>
      <footer><button id="mark">Mark for Review &amp; Next</button><button id="clear">Clear Response</button><span class="grow"></span><button id="save" class="primary">Save &amp; Next</button></footer>
    </main>
    <aside id="side">
      <div class="who"><div class="avatar" aria-hidden="true">${esc([...state.name][0].toUpperCase())}</div><b>${esc(state.name)}</b><button id="sideClose" aria-label="Close question list">✕</button></div>
      <div class="legend" id="legend"></div>
      <h2 id="secname"></h2>
      <div class="palette" id="palette"></div>
      <div class="submit"><button id="submit" class="primary">Submit</button></div>
    </aside></div>`;
  const on = (id, fn) => { document.getElementById(id).onclick = fn; };
  on("calcBtn", Calculator.toggle);
  on("panelBtn", () => document.getElementById("side").classList.toggle("open"));
  on("sideClose", () => document.getElementById("side").classList.remove("open"));
  on("save", () => { commit(false); });
  on("mark", () => { commit(true); });
  on("clear", () => { draft = null; state.answers[state.cur] = null; state.marked[state.cur] = false; store(state); drawAnswer(); drawPanel(); });
  on("submit", confirmSubmit);
  document.getElementById("tabs").onclick = e => { if (e.target.dataset.s) leaveTo(QUESTIONS.findIndex(q => q.part === Number(e.target.dataset.s))); };
  document.getElementById("palette").onclick = e => { if (e.target.dataset.i) { document.getElementById("side").classList.remove("open"); leaveTo(Number(e.target.dataset.i)); } };
  clearInterval(ticker);
  ticker = setInterval(tick, 500);
  shownAt = Date.now();
  show(state.cur);
  tick();
}

function tick() {
  const left = (state.end - Date.now()) / 1000;
  if (left <= 0) return finish(true);
  const t = document.getElementById("time");
  t.textContent = clock(left);
  t.classList.toggle("low", left < 300);
}
function addTime() {
  const now = Math.min(Date.now(), state.end);
  state.times[state.cur] += Math.max(0, now - shownAt) / 1000;
  shownAt = now;
}
function show(i) {
  state.cur = i;
  state.seen[i] = true;
  draft = state.answers[i];
  shownAt = Date.now();
  store(state);
  const q = QUESTIONS[i];
  document.getElementById("qno").textContent = `Question ${q.n}`;
  document.getElementById("qtype").textContent = { mcq: "MCQ: one correct option", msq: "MSQ: one or more correct options", nat: "NAT: type a number" }[q.type];
  document.getElementById("qmarks").textContent = `Marks: ${q.marks}   Negative: ${q.type === "mcq" ? num(penalty(q)) : 0}`;
  const body = document.getElementById("qbody");
  body.innerHTML = `<div class="stem">${q.q}</div><div id="answer"></div>`;
  math(body);
  body.scrollTop = 0;
  drawAnswer();
  drawPanel();
}
function drawAnswer() {
  const q = QUESTIONS[state.cur];
  const box = document.getElementById("answer");
  if (q.type === "nat") {
    box.innerHTML = `<label for="nat">Your answer</label><input id="nat" inputmode="decimal" autocomplete="off" maxlength="16">
      <div class="keypad">${[..."789456123", "0", ".", "-"].map(k => `<button data-k="${k}">${k === "-" ? "−" : k}</button>`).join("")}<button data-k="back" class="wide">Backspace</button><button data-k="clear">Clear</button></div>`;
    const input = document.getElementById("nat");
    const set = v => {
      const negative = v.replace("−", "-").trim().startsWith("-");
      const [whole, ...rest] = v.replace(/[^\d.]/g, "").split(".");
      input.value = (negative ? "-" : "") + whole + (rest.length ? "." + rest.join("") : "");
      draft = input.value || null;
    };
    input.value = draft || "";
    input.oninput = () => set(input.value);
    input.onkeydown = e => { if (e.key === "Enter") commit(false); };
    box.querySelector(".keypad").onclick = e => {
      const k = e.target.dataset.k;
      if (!k) return;
      if (k === "clear") set("");
      else if (k === "back") set(input.value.slice(0, -1));
      else if (k === "-") set(input.value.startsWith("-") ? input.value.slice(1) : "-" + input.value);
      else set(input.value + k);
    };
    return;
  }
  const kind = q.type === "mcq" ? "radio" : "checkbox";
  box.innerHTML = q.opts.map((o, k) => `<label class="opt"><input type="${kind}" name="opt" value="${k}"${draft?.includes(k) ? " checked" : ""}><b>${letter(k)}.</b><span>${o}</span></label>`).join("");
  box.onchange = () => { draft = [...box.querySelectorAll("input:checked")].map(x => Number(x.value)); };
  math(box);
}
function drawPanel() {
  const part = QUESTIONS[state.cur].part;
  document.getElementById("tabs").innerHTML = PARTS.map((name, k) => `<button data-s="${k}"${k === part ? ' class="on" aria-current="true"' : ""}>${name}</button>`).join("");
  document.getElementById("secname").textContent = PARTS[part];
  document.getElementById("palette").innerHTML = QUESTIONS.filter(q => q.part === part).map(q => {
    const s = statusOf(q.i);
    return `<button data-i="${q.i}" class="pal ${s}${q.i === state.cur ? " cur" : ""}" aria-label="Question ${q.n}, ${STATUS_TEXT[s]}">${q.n}</button>`;
  }).join("");
  const all = QUESTIONS.map(q => statusOf(q.i));
  document.getElementById("legend").innerHTML = LEGEND.map(([c, t]) => `<div><i class="pal ${c}">${all.filter(x => x === c).length}</i>${t}</div>`).join("");
}
const badNumber = q => q.type === "nat" && !isEmpty(draft) && !/\d/.test(draft);

function commit(mark) {
  if (badNumber(QUESTIONS[state.cur])) return toast("Please type a number first.");
  if (!mark && isEmpty(draft)) toast("No answer chosen, so this question stays unanswered.");
  addTime();
  state.answers[state.cur] = isEmpty(draft) ? null : draft;
  state.marked[state.cur] = mark;
  const next = (state.cur + 1) % QUESTIONS.length;
  if (next === 0) toast("That was the last question. You are back at the first one.");
  show(next);
  document.getElementById("qno").focus({ preventScroll: true });
}
function leaveTo(i) {
  if (i === state.cur) return;
  if (!same(draft, state.answers[state.cur])) toast("Your change to the last question was not saved. Use Save & Next to keep an answer.");
  addTime();
  show(i);
}
function confirmSubmit() {
  const rows = PARTS.map((name, part) => {
    const st = QUESTIONS.filter(q => q.part === part).map(q => statusOf(q.i));
    const c = (...k) => st.filter(x => k.includes(x)).length;
    return `<tr><td>${name}</td><td>${st.length}</td><td>${c("an", "am")}</td><td>${c("na", "mk")}</td><td>${c("nv")}</td></tr>`;
  }).join("");
  const unsaved = same(draft, state.answers[state.cur]) ? "" : `<p class="notice">Your answer on the open question is not saved. Go back and press Save &amp; Next to keep it.</p>`;
  ask("Submit the exam?", `${unsaved}<div class="scroll"><table><thead><tr><th>Section</th><th>Questions</th><th>Answered</th><th>Not answered</th><th>Not visited</th></tr></thead><tbody>${rows}</tbody></table></div><p>You cannot change answers after you submit.</p>`, "Submit", () => { if (!state.done) finish(false); });
}
function finish(timeUp) {
  clearInterval(ticker);
  addTime();
  state.done = true;
  state.timeUp = timeUp;
  store(saveResult(state) ? null : state);
  document.querySelectorAll("dialog").forEach(d => d.close());
  Calculator.close();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  resultPage(state, false);
}

/* ---------- result link: the answers travel inside the link itself, after the # ---------- */
function encodeResult(s) {
  const bytes = new TextEncoder().encode(JSON.stringify({ p: PAPER.id, n: s.name, a: s.answers, t: s.times.map(Math.round), u: s.timeUp ? 1 : 0 }));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const unpack = text => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))));
function resultPaper(text) { try { return unpack(text).p; } catch { return null; } }
function decodeResult(text) {
  try {
    const d = unpack(text);
  const paper = PAPERS.find(p => p.id === d.p);
    if (!paper) return null;
    usePaper(paper);
    if (d.a.length !== QUESTIONS.length) return null;
    const answers = QUESTIONS.map((q, i) => {
      const a = d.a[i];
      if (q.type === "nat") return typeof a === "string" ? a : null;
      return Array.isArray(a) ? a.filter(k => Number.isInteger(k) && k >= 0 && k < q.opts.length) : null;
    });
    return { name: String(d.n).slice(0, 40), answers, times: QUESTIONS.map((_, i) => Math.max(0, Number(d.t[i]) || 0)), timeUp: !!d.u };
  } catch { return null; }
}
async function shareResult(s) {
  const url = location.href.split("#")[0] + "#result=" + encodeResult(s);
  try { await navigator.clipboard.writeText(url); toast("Result link copied. Anyone who opens it sees this result."); }
  catch { ask("Result link", `<p>Copy this link:</p><textarea readonly rows="5">${esc(url)}</textarea>`, "Done", () => {}); }
}

/* ---------- result page ---------- */
const badge = pct => { const l = level(pct); return `<span class="badge ${l.cls}"><i aria-hidden="true">${l.icon}</i>${l.text}</span>`; };
const meter = s => `<div class="meter" title="${num(s.won)} of ${s.max} marks (${s.pct}%). ${s.correct} correct, ${s.wrong} wrong, ${s.skipped} skipped"><i style="width:${s.pct}%"></i></div>`;

function resultPage(s, shared) {
  const rows = grade(s.answers, s.times);
  const all = summarise(rows);
  const attempted = all.correct + all.wrong;
  const lost = rows.reduce((t, r) => t + (r.status === "wrong" ? penalty(r.q) : 0), 0);
  const sections = SECTIONS.map((x, si) => ({ name: x.full, ...summarise(rows.filter(r => r.q.si === si)) }));
  const topicMap = new Map();
  rows.forEach(r => { const k = r.q.si + "|" + r.q.topic; topicMap.set(k, [...(topicMap.get(k) || []), r]); });
  const topics = [...topicMap.values()].map(rs => ({ topic: rs[0].q.topic, section: SECTIONS[rs[0].q.si].name, rows: rs, ...summarise(rs) }))
    .sort((a, b) => a.pct - b.pct || (b.max - b.won) - (a.max - a.won));
  const weak = topics.filter(t => t.pct < 75).sort((a, b) => (b.max - b.score) - (a.max - a.score)).slice(0, 5);
  const levels = ["Easy", "Medium", "Hard"].map(l => ({ name: l, ...summarise(rows.filter(r => r.q.level === l)) }));

  const notes = [];
  if (all.wrong) notes.push(lost ? `Wrong MCQ answers cost you ${plural(num(lost), "mark").replace(/^1 marks/, "1 mark")}.` : "Your wrong answers carried no negative marks.");
  if (levels[0].n - levels[0].correct) notes.push(`You missed ${levels[0].n - levels[0].correct} of ${levels[0].n} easy questions. These are the quickest marks to win back.`);
  if (all.skipped) notes.push(`You left ${plural(all.skipped, "question")} unanswered. MSQ and NAT questions have no negative marking, so always try them.`);
  const slow = rows.filter(r => r.status !== "correct" && r.time >= 240).length;
  if (slow) notes.push(`You spent over 4 minutes on ${plural(slow, "question")} that earned no marks.`);

  const breakdown = (list, first) => `<div class="scroll"><table class="data"><thead><tr><th>${first}</th><th class="wide">Marks won</th><th>Correct</th><th>Wrong</th><th>Skipped</th><th>Score</th><th>Time</th></tr></thead><tbody>${list.map(x =>
    `<tr><td>${esc(x.name)}</td><td><div class="mrow">${meter(x)}<span>${x.pct}%</span></div></td><td>${x.correct}</td><td>${x.wrong}</td><td>${x.skipped}</td><td>${num(x.score)} / ${x.max}</td><td>${shortTime(x.time)}</td></tr>`).join("")}</tbody></table></div>`;

  app.innerHTML = `<div class="result">
    <header class="bar"><b>${esc(PAPER.title)}: result</b><span class="grow"></span><button id="home">${shared ? "Take this exam" : "Back to start"}</button><button id="print">Print result</button><button id="share">Copy result link</button></header>
    <main>
      ${s.timeUp ? `<p class="notice">Time ended, so the exam was submitted automatically.</p>` : ""}
      <section class="card">
        <h1>${esc(s.name)}</h1>
        <div class="hero"><div><strong>${num(all.score)}</strong><span>out of ${all.max} marks</span></div>
          <div class="facts"><div><b>${all.correct}</b>correct</div><div><b>${all.wrong}</b>wrong</div><div><b>${all.skipped}</b>skipped</div><div><b>${attempted ? Math.round(100 * all.correct / attempted) + "%" : "–"}</b>accuracy</div><div><b>${shortTime(all.time)}</b>time used</div></div></div>
        ${notes.length ? `<ul class="notes">${notes.map(n => `<li>${n}</li>`).join("")}</ul>` : ""}
      </section>
      <section class="card"><h2>Study these first</h2>
        ${weak.length ? `<p>These topics cost you the most marks.</p><ol class="study">${weak.map(t => `<li><div><b>${esc(t.topic)}</b> <span class="dim">${esc(t.section)}</span></div><div>${badge(t.pct)} ${t.wrong ? `${t.wrong} wrong` : ""}${t.wrong && t.skipped ? ", " : ""}${t.skipped ? `${t.skipped} skipped` : ""} out of ${t.n}</div></li>`).join("")}</ol>` : "<p>No weak topics in this paper. You won at least 75% of the marks in every topic.</p>"}
      </section>
      <section class="card"><h2>By subject</h2>${breakdown(sections, "Subject")}</section>
      <section class="card"><h2>By difficulty</h2>${breakdown(levels, "Level")}</section>
      <section class="card"><h2>All topics, weakest first</h2>
        <p class="dim">Weak is under 40% of the marks, strong is 75% or more. Many topics have only one or two questions here, so treat them as a hint.</p>
        <div class="scroll"><table class="data"><thead><tr><th>Topic</th><th>Subject</th><th>Level</th><th>Correct</th><th>Marks won</th><th>Questions</th></tr></thead><tbody>${topics.map(t =>
          `<tr><td>${esc(t.topic)}</td><td>${esc(t.section)}</td><td>${badge(t.pct)}</td><td>${t.correct} / ${t.n}</td><td>${t.won} / ${t.max}</td><td>${t.rows.map(r => `<a href="#q${r.q.i}" data-q="${r.q.i}">Q${r.q.n}</a>`).join(" ")}</td></tr>`).join("")}</tbody></table></div></section>
      <section class="card"><h2>Check your answers</h2>
        <div class="filters" id="filters">${[["all", "All", all.n], ["wrong", "Wrong", all.wrong], ["skipped", "Skipped", all.skipped], ["correct", "Correct", all.correct]].map(([k, t, n]) => `<button data-f="${k}" aria-pressed="${k === "all"}">${t} (${n})</button>`).join("")}</div>
        <div id="review">${rows.map(reviewCard).join("")}</div></section>
    </main></div>`;
  math(document.getElementById("review"));
  document.getElementById("share").onclick = () => shareResult(s);
  document.getElementById("print").onclick = () => window.print();
  document.getElementById("home").onclick = () => { history.replaceState(null, "", location.pathname + location.search); shared ? startPage() : homePage(); };
  const filter = f => {
    document.querySelectorAll("#filters button").forEach(b => b.setAttribute("aria-pressed", b.dataset.f === f));
    document.querySelectorAll("#review article").forEach(a => { a.hidden = f !== "all" && a.dataset.status !== f; });
  };
  document.getElementById("filters").onclick = e => { if (e.target.dataset.f) filter(e.target.dataset.f); };
  app.querySelectorAll("a[data-q]").forEach(a => { a.onclick = e => { e.preventDefault(); filter("all"); document.getElementById("q" + a.dataset.q).scrollIntoView({ behavior: "smooth" }); }; });
  scrollTo(0, 0);
}
function reviewCard(r) {
  const { q, a } = r;
  const word = { correct: "✓ Correct", wrong: "✕ Wrong", skipped: "– Skipped" }[r.status];
  const answer = q.type === "nat"
    ? `<p>Your answer: <b>${isEmpty(a) ? "none" : esc(a)}</b><br>Correct answer: <b>${esc(q.key)}</b></p>`
    : `<ul class="ropts">${q.opts.map((o, k) => {
        const right = q.ans.includes(k), mine = !isEmpty(a) && a.includes(k);
        return `<li class="${right ? "right" : mine ? "bad" : ""}"><b>${letter(k)}.</b><span>${o}</span><em>${[right && "✓ Correct", mine && "Your choice"].filter(Boolean).join(", ")}</em></li>`;
      }).join("")}</ul>`;
  return `<article id="q${q.i}" data-status="${r.status}"><header><b>Q${q.n}</b><span class="st ${r.status}">${word}</span><span>${r.score > 0 ? "+" : ""}${num(r.score)} of ${q.marks}</span><span class="dim">${TYPE_NAME[q.type]}, ${esc(SECTIONS[q.si].name)}: ${esc(q.topic)}, ${q.level}, ${shortTime(r.time)}${q.source ? `. Adapted from ${esc(q.source)}` : ""}</span></header>
    <div class="stem">${q.q}</div>${answer}<div class="why"><b>Why:</b> ${q.why}</div></article>`;
}

/* ---------- open the right page ---------- */
function route() {
  const m = location.hash.match(/^#result=([\w-]+)$/);
  if (m) {
    const shared = decodeResult(m[1]);
    const id = resultPaper(m[1]);
    const old = !shared && id && PAPERS.find(p => p.earlier?.id === id);
    if (old) return location.replace(old.earlier.path + location.hash);
    if (shared) { clearInterval(ticker); return resultPage(shared, true); }
    toast("This result link is incomplete. Ask for it again.");
  }
  homePage();
}
addEventListener("hashchange", () => { if (location.hash.startsWith("#result=")) route(); });
addEventListener("pagehide", () => { if (state && !state.done) { addTime(); store(state); } });
route();

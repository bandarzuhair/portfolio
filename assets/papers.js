// The papers demo. Claude's answers are saved in the page, exactly as Claude gave them.
// Everything after that is ordinary code: adding up the lines, noticing a paper that came twice,
// filling the table and writing the file. Without JavaScript the page shows the finished table.

import { excelFile } from "./excel.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => values[name]);
const cents = (amount) => Math.round(amount * 100);
const money = (amountInCents) => (amountInCents / 100).toLocaleString("en", { minimumFractionDigits: 2 });

function make(tag, className, ...content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...content);
  return element;
}

// Claude copies what a paper says, mistakes included. They are noticed here.
function findProblem(answer, rows, words) {
  const twin = rows.findIndex((row) => row && answer.number && row.answer.number?.value === answer.number.value && row.answer.total.value === answer.total.value);
  if (twin >= 0) return { field: "number", text: fill(words.twice, { number: answer.number.value, row: twin + 1 }) };
  const sum = [...answer.lines, answer.tax].reduce((all, line) => all + cents(line?.value ?? 0), 0);
  const total = cents(answer.total.value);
  if (answer.lines.length && sum !== total) return { field: "total", text: fill(words.sum, { sum: money(sum), total: money(total) }) };
  return null;
}

function start(box) {
  const words = box.dataset;
  const answers = JSON.parse(box.querySelector("[data-answers]").textContent);
  const find = (name) => box.querySelector(`[data-${name}]`);
  const links = [...box.querySelectorAll(".tray a")];
  const papers = [...box.querySelectorAll(".paper")];
  const body = box.querySelector("tbody");
  const foot = box.querySelector("tfoot");
  const totalLabel = foot.querySelector("th").textContent;
  const currencies = JSON.parse(words.currencies ?? "{}");
  const nameOf = (currency) => currencies[currency] ?? currency;
  const day = new Intl.DateTimeFormat(words.locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const rows = answers.map(() => null);
  let run = 0;

  const isReady = (row) => row && (!row.problem || row.choice === "keep");
  const stateOf = (row) => (row.problem ? row.choice ?? "odd" : "fits");
  // An email that only names an amount has no lines to add up, so nobody may think it was checked.
  const checkOf = ({ answer, problem, choice }) => (problem ? words[choice ?? "odd"] : answer.lines.length ? words.fits : words.alone);
  const lineOf = (i) => body.querySelectorAll("tr:not(.why)")[i];

  function rowCells(i) {
    const row = rows[i];
    const link = make("a", "", String(i + 1));
    link.href = `#${papers[i].id}`;
    link.setAttribute("aria-label", fill(words.open, { row: i + 1 }));
    if (!row) return [make("td", "no", link), ...["date", "from", "what", "kind", "sum", "money", "check"].map((name) => make("td", name))];
    const { answer } = row;
    return [
      make("td", "no", link),
      make("td", "date", day.format(new Date(answer.date.value))),
      make("td", "from", answer.from.value),
      make("td", "what", answer.what ?? ""),
      make("td", "kind", answer.category),
      make("td", "sum", money(cents(answer.total.value))),
      make("td", "money", nameOf(answer.currency)),
      make("td", "check", checkOf(row)),
    ];
  }

  function draw(i) {
    const row = rows[i];
    const line = make("tr", row ? stateOf(row) : "blank", ...rowCells(i));
    line.id = `row-${i + 1}`;
    const old = lineOf(i);
    if (old.hasAttribute("aria-current")) line.setAttribute("aria-current", "true");
    if (old.nextElementSibling?.matches(".why")) old.nextElementSibling.remove();
    old.replaceWith(line);
    if (!row?.problem) return;
    const choices = [["keep", words.keepIt], ["drop", words.dropIt]].map(([choice, label], n) => {
      const button = make("button", "button", label);
      button.type = "button";
      button.setAttribute("aria-pressed", String(row.choice === choice));
      button.addEventListener("click", () => {
        row.choice = row.choice === choice ? undefined : choice;
        draw(i);
        update();
        if (papers[i].matches(".on")) show(i);
        lineOf(i).nextElementSibling.querySelectorAll("button")[n].focus();
      });
      return button;
    });
    const reason = make("td", "", make("p", "", row.problem.text), make("p", "choices", ...choices));
    reason.colSpan = 7;
    line.after(make("tr", `why ${stateOf(row)}`, make("td", "no"), reason));
  }

  function update() {
    const read = rows.filter(Boolean);
    const totals = new Map();
    for (const { answer } of rows.filter(isReady)) totals.set(answer.currency, (totals.get(answer.currency) ?? 0) + cents(answer.total.value));
    foot.replaceChildren(...[...totals].map(([currency, sum], n) => {
      const label = make("th", "", n ? "" : totalLabel);
      label.colSpan = 5;
      label.scope = "row";
      return make("tr", "", label, make("td", "sum", money(sum)), make("td", "money", nameOf(currency)), make("td", "check"));
    }));
    const open = read.filter((row) => row.problem && !row.choice).length;
    find("state").textContent = fill(words.state, { read: read.length, all: rows.length, open });
    find("all").hidden = read.length === rows.length;
    const ready = rows.filter(isReady).length;
    find("save").textContent = fill(words.save, { ready, all: rows.length });
    find("save").disabled = !ready;
    find("save").classList.toggle("main", read.length === rows.length);
  }

  function show(i) {
    for (const [n, paper] of papers.entries()) {
      paper.classList.toggle("on", n === i);
      if (n === i) links[n].setAttribute("aria-current", "true");
      else links[n].removeAttribute("aria-current");
    }
    for (const [n, line] of body.querySelectorAll("tr:not(.why)").entries()) {
      if (n === i) line.setAttribute("aria-current", "true");
      else line.removeAttribute("aria-current");
    }
    // What became of the paper, right under it. On a phone the table is far below.
    const row = rows[i];
    const outcome = find("outcome");
    outcome.hidden = !row;
    if (row) {
      const link = make("a", "", fill(words.row, { row: i + 1 }));
      link.href = `#row-${i + 1}`;
      outcome.className = `outcome ${stateOf(row)}`;
      outcome.replaceChildren(link, make("span", "", `${money(cents(row.answer.total.value))} ${nameOf(row.answer.currency)}`), make("b", "", checkOf(row)), ...(row.problem ? [make("small", "", row.problem.text)] : []));
    }
    papers[i].append(outcome, find("raw").parentElement);
    find("raw").textContent = `{\n${Object.entries(answers[i]).map(([name, value]) => `  "${name}": ${JSON.stringify(value)}`).join(",\n")}\n}`;
  }

  function read(i) {
    if (!rows[i]) {
      rows[i] = { answer: answers[i] };
      papers[i].classList.add("read");
      // Every row is checked against the rows above it, so the order of reading makes no difference.
      for (const [n, row] of rows.entries()) {
        if (!row) continue;
        const problem = findProblem(row.answer, rows.slice(0, n), words);
        if (n !== i && problem?.text === row.problem?.text) continue;
        rows[n] = { answer: row.answer, problem };
        for (const mark of papers[n].querySelectorAll(".page i")) mark.classList.toggle("odd", mark.dataset.field === problem?.field);
        draw(n);
        lineOf(n).classList.add("new");
      }
      update();
    }
    show(i);
  }

  box.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const i = papers.findIndex((paper) => `#${paper.id}` === link.hash);
    if (i < 0) return;
    event.preventDefault();
    run += 1;
    const fromTable = body.contains(link);
    // The paper on display was read before, so the marks run once more as an answer to the click.
    if (papers[i].matches(".on.read")) for (const sweep of papers[i].getAnimations({ subtree: true })) sweep.play();
    read(i);
    if (fromTable) lineOf(i).querySelector("a").focus({ preventScroll: true });
    papers[i].scrollIntoView({ block: "nearest" });
  });

  find("all").addEventListener("click", async () => {
    run += 1;
    const mine = run;
    for (const i of rows.keys()) {
      if (rows[i]) continue;
      read(i);
      if (!calm.matches) await wait(1100);
      if (mine !== run) return;
    }
    if (document.activeElement === document.body) find("save").focus({ preventScroll: true });
  });

  find("save").addEventListener("click", () => {
    const names = [...box.querySelectorAll("thead th")].slice(1).map((cell) => cell.textContent.trim());
    const lines = rows.filter(isReady).map((row) => {
      const { answer, problem } = row;
      return [new Date(answer.date.value), answer.from.value, answer.what, answer.category, answer.total.value, answer.currency, problem ? `${checkOf(row)}: ${problem.text}` : checkOf(row)];
    });
    const link = make("a");
    link.href = URL.createObjectURL(excelFile({ name: words.sheet, rows: [names, ...lines], rightToLeft: getComputedStyle(box).direction === "rtl" }));
    link.download = words.file;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });

  box.classList.add("live");
  for (const part of box.querySelectorAll("[data-live]")) part.hidden = false;
  body.replaceChildren(...rows.map(() => make("tr")));
  for (const i of rows.keys()) draw(i);
  show(0);
  update();
  // The first paper is read when the visitor gets here, so the yellow marks are not missed.
  const arrival = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    arrival.disconnect();
    if (!rows.some(Boolean)) read(0);
  }, { rootMargin: "-25% 0px" });
  arrival.observe(papers[0].parentElement);
}

for (const box of document.querySelectorAll("[data-papers]")) start(box);

import { node, element, api, convert, button, link, field, status, say, action, anchor, plannerLink, getSession } from "../app-shared.js";
import { marksTable } from "../marks-display.js";

export function wireDashboard() {
  const start = link(1525, "marksheet.html");
  link(1530, "marksheet.html");
  link(1535, "chat.html");
  const heading = node(1521).querySelector("p");
  heading.textContent = "Welcome to your dashboard";
  node(1519).querySelector("p").textContent = "Your academic workspace";
  node(1523).querySelector("p").textContent = "Turn your latest marks into a focused study plan.";
  node(1523).classList.remove("whitespace-nowrap");
  const nextTitle = node(1547).querySelector("p");
  const nextText = node(1549).querySelector("p");
  node(1549).classList.remove("whitespace-nowrap");
  nextTitle.textContent = "Your next step";
  nextText.textContent = "Loading saved results…";
  node(1550).hidden = true;

  const sidebar = node(1822);
  const advisor = node(1873);
  const quick = convert(node(1895), "form");
  const query = field(1896, "Quick advisor question", { required: true, maxLength: 1000 });
  const send = convert(node(1899), "button");
  send.type = "submit";
  send.setAttribute("aria-label", "Ask advisor");
  for (const id of [1888, 1890, 1892]) {
    button(id, () => { query.value = node(id).textContent.trim(); query.focus(); });
  }
  quick.addEventListener("submit", event => {
    event.preventDefault();
    const value = query.value.trim();
    if (value) location.assign("chat.html?" + new URLSearchParams({ question: value }));
    else query.focus();
  });

  const metrics = node(1556);
  metrics.replaceChildren();
  const saved = element("section", null, "app-card");
  saved.id = "saved-results";
  const rows = element("div", null, "app-stack");
  saved.append(element("h2", "Saved results"), rows);
  const line = status(saved);
  node(1638).replaceChildren(saved);

  const progress = element("section", null, "app-card");
  const currentMarks = element("div", null, "app-stack");
  progress.append(element("h2", "Progress by subject"), currentMarks);
  sidebar.replaceChildren(progress, advisor);

  const number = (label, value) => {
    const card = element("article", null, "app-card dashboard-stat");
    card.append(element("h2", label), element("p", String(value)));
    return card;
  };

  function drawRecords(records) {
    rows.replaceChildren();
    currentMarks.replaceChildren();
    const study = records.find(record => record.kind === "study");
    const career = records.find(record => record.kind === "career");
    const subjects = study?.details.subjects || [];
    const lowest = [...subjects].sort((a, b) => a.marks - b.marks)[0];
    const average = subjects.length
      ? Math.round(subjects.reduce((sum, item) => sum + item.marks, 0) / subjects.length * 10) / 10 + "%"
      : "—";
    metrics.replaceChildren(
      number("Latest marks average", average),
      number("Subjects below 50%", subjects.filter(item => item.marks < 50).length),
      number("Recent saved results", records.length),
      number("Latest career match", career?.details.matches[0] || "—")
    );

    start.href = study ? plannerLink(study.id) : "marksheet.html";
    start.querySelector("p").textContent = study ? "Build my study plan" : "Analyze my marks";
    nextText.textContent = lowest
      ? "Start with " + lowest.subject + " (" + lowest.marks + "% on your latest marksheet)."
      : "Add your marks to see a subject breakdown and build your first timetable.";
    if (!subjects.length) {
      currentMarks.append(element("p", "Save a marksheet to see your actual scores here."));
    }
    for (const item of [...subjects].sort((a, b) => a.marks - b.marks)) {
      const wrapper = element("div", null, "app-stack");
      const meter = element("div", null, "app-meter");
      meter.setAttribute("aria-hidden", "true");
      const fill = element("i");
      fill.style.width = item.marks + "%";
      meter.append(fill);
      wrapper.append(element("p", item.subject + " · " + item.marks + "%"), meter);
      currentMarks.append(wrapper);
    }

    if (!records.length) rows.append(element("p", "No saved results yet."));
    for (const record of records) {
      const item = element("details", null, "app-card");
      item.append(element("summary", (record.kind === "study" ? "Marksheet · " : "Career · ") + record.summary),
        element("p", new Date(record.created_at).toLocaleString()));
      const actions = element("div", null, "app-actions");
      if (record.kind === "study") {
        item.append(marksTable(record.details.subjects));
        actions.append(anchor("Build a study plan", plannerLink(record.id), "app-button"));
      } else {
        item.append(element("p", record.details.matches.join(" · ")));
        actions.append(anchor("Explore career guidance", "career_ai.html"));
      }
      const remove = action("Delete result", async () => {
        if (!confirm("Delete this saved result?")) return;
        remove.disabled = true;
        try {
          await api("records/" + record.id, "DELETE");
          if (await refresh()) say(line, "Result deleted.");
        } catch (error) {
          say(line, error.message, true);
          remove.disabled = false;
        }
      }, "app-action");
      actions.append(remove);
      item.append(actions);
      rows.append(item);
    }
  }

  async function refresh() {
    try {
      drawRecords((await api("records")).records);
      return true;
    } catch (error) {
      nextText.textContent = "Could not load your dashboard data.";
      say(line, error.message, true);
      line.append(" ", action("Retry", async () => {
        say(line, "Loading saved results…");
        if (await refresh()) say(line, "");
      }, "app-action"));
      return false;
    }
  }

  getSession().then(({ identifier }) => {
    if (!identifier) return;
    heading.textContent = "Welcome back, " + identifier.split("@")[0] + "!";
  }).catch(error => say(line, error.message, true));
  refresh();
}

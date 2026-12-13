import { node, element, api, button, field, status, say, anchor } from "../app-shared.js";
import { revisionTip } from "../marks-display.js";

function download(name, type, contents) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const control = anchor("", url);
  control.download = name;
  control.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function wirePlanner() {
  const settings = node(319);
  const filters = [
    ["Target exam", ["College Entrance", "School Finals", "Semester Exams"]],
    ["Daily capacity", ["4.5 hours", "1 hour", "2 hours", "3 hours", "6 hours"]],
    ["Difficulty weighting", ["Focus on challenging subjects", "Even balance"]],
    ["Active recall cycle", ["Days 1, 3 and 7", "Every day", "Twice a week"]]
  ];
  for (const [index, [label, values]] of filters.entries()) {
    const slot = settings.children[index];
    if (!slot) continue;
    const wrapper = element("label", label, "app-field");
    const select = element("select");
    for (const value of values) select.append(element("option", value));
    wrapper.append(select);
    slot.replaceChildren(wrapper);
  }
  const line = status(node(302));
  const selectedRecord = new URLSearchParams(location.search).get("record");
  const grid = node(378);
  const live = element("div", null, "app-stack");
  live.hidden = true;
  grid.children[0].after(live);
  const sample = [...grid.children].slice(2);
  const sampleNotice = element("p", "Example timetable. Generate a plan from your latest saved marksheet.", "app-sample");
  live.after(sampleNotice);
  const actual = sample.filter(item => item !== sampleNotice);
  let todayOnly = false;
  let schedule = [];
  let profileKey = "guest";

  function render() {
    if (!schedule.length) return;
    live.replaceChildren();
    const days = todayOnly ? schedule.slice(0, 1) : schedule;
    for (const day of days) {
      const panel = element("article", null, "app-card");
      panel.append(element("h3", day.label), element("p", day.blocks.reduce((sum, block) => sum + block.minutes, 0) + " planned minutes"));
      const blocks = element("div", null, "app-grid");
      for (const block of day.blocks) {
        const card = element("section", null, "app-card");
        card.append(element("h4", block.name), element("p", block.minutes + " min · " + revisionTip(block.mark)));
        blocks.append(card);
      }
      panel.append(blocks);
      live.append(panel);
    }
    live.hidden = false;
    actual.forEach(item => { item.hidden = true; });
    sampleNotice.hidden = true;
    node(615).hidden = true;
    node(652).hidden = true;
  }

  button(381, () => { todayOnly = false; render(); });
  button(383, () => { todayOnly = true; render(); });
  const generate = button(371, async () => {
    generate.disabled = true;
    try {
      const record = selectedRecord
        ? (await api("records/" + encodeURIComponent(selectedRecord))).record
        : (await api("records")).records.find(item => item.kind === "study");
      if (record?.kind !== "study") {
        line.replaceChildren(document.createTextNode("Save a marksheet first. "), anchor("Open Marksheet Analysis", "marksheet.html"));
        return;
      }
      const selects = [...settings.querySelectorAll("select")];
      const minutes = Math.round(parseFloat(selects[1].value) * 60);
      const balanced = selects[2].selectedIndex === 1;
      const dayCount = selects[3].selectedIndex === 0 ? 3 : selects[3].selectedIndex === 1 ? 7 : 2;
      const interval = dayCount === 3 ? [1, 3, 7] : dayCount === 2 ? [1, 4] : [1, 2, 3, 4, 5, 6, 7];
      const ranked = [...record.details.subjects].sort((a, b) => a.marks - b.marks);
      schedule = interval.map((day, index) => {
        const picks = ranked.slice(0, Math.min(3, ranked.length));
        if (ranked.length > 3 && index > 0) picks[2] = ranked[2 + (index % (ranked.length - 2))];
        const weights = picks.map(item => balanced ? 1 : Math.max(20, 100 - item.marks));
        const total = weights.reduce((sum, weight) => sum + weight, 0);
        let allocated = 0;
        const blocks = picks.map((item, i) => {
          const amount = i === picks.length - 1 ? minutes - allocated : Math.floor(minutes * weights[i] / total);
          allocated += amount;
          return { name: item.subject, mark: item.marks, minutes: amount };
        });
        return { label: "Day " + day + " · " + selects[0].value, day, blocks };
      });
      render();
      say(line, "Timetable generated from your saved marksheet.");
      const discuss = anchor("Ask Gemini about this plan", "chat.html?fromPlan=1");
      discuss.addEventListener("click", () => {
        const firstDay = schedule[0].blocks.map(block => block.name + " (" + block.minutes + " minutes)").join(", ");
        try {
          sessionStorage.setItem("smartpath-plan-question", ("My first revision session includes " + firstDay + ". How should I use these study blocks?").slice(0, 1000));
        } catch {
          // The chat page offers a general prompt if storage is unavailable.
        }
      });
      line.append(" ", discuss);
    } catch (error) {
      say(line, error.message, true);
      if (selectedRecord) line.append(" ", anchor("Open the latest marksheet", "study_planner.html"));
    } finally {
      generate.disabled = false;
    }
  });
  const exportLabel = node(725).querySelector("p");
  if (exportLabel) exportLabel.textContent = "Download calendar file";
  button(725, () => {
    if (!schedule.length) return say(line, "Generate a timetable first.", true);
    const stamp = date => date.toISOString().replace(/[-:]|\.\d{3}/g, "");
    const content = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SmartPath AI//Study Planner//EN"];
    for (const day of schedule) {
      const from = new Date();
      from.setDate(from.getDate() + day.day - 1);
      from.setHours(17, 0, 0, 0);
      for (const block of day.blocks) {
        const until = new Date(from.getTime() + block.minutes * 60_000);
        const subject = block.name.replace(/[\r\n,;\\]+/g, " ");
        content.push("BEGIN:VEVENT", "UID:" + crypto.randomUUID() + "@smartpath.local",
          "DTSTAMP:" + stamp(new Date()), "DTSTART:" + stamp(from), "DTEND:" + stamp(until),
          "SUMMARY:Review " + subject, "END:VEVENT");
        from.setTime(until.getTime());
      }
    }
    content.push("END:VCALENDAR", "");
    download("smartpath-study-plan.ics", "text/calendar", content.join("\r\n"));
  });
  button(730, () => schedule.length ? window.print() : say(line, "Generate a timetable first.", true));
  function goals() {
    for (const id of [688, 695, 702, 709]) {
      const before = node(id);
      const check = element("input", null, "app-check");
      check.type = "checkbox";
      check.setAttribute("aria-label", before.parentElement.parentElement.textContent.trim());
      const key = "smartpath-goal:" + profileKey + ":" + id;
      check.checked = localStorage.getItem(key) === "true";
      check.addEventListener("change", () => localStorage.setItem(key, String(check.checked)));
      before.replaceWith(check);
    }
  }
  api("session").then(session => { profileKey = session.identifier || "guest"; }).catch(() => {}).finally(goals);
  if (selectedRecord) generate.click();
}

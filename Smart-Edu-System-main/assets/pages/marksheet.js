import { node, element, api, button, link, field, status, say, action, anchor, plannerLink, saveControl } from "../app-shared.js";
import { MAX_MARKSHEET_BYTES, marksheetAnalysis, validateSubjects } from "../validation.js";
import { grade, marksTable } from "../marks-display.js";

function scoreRows(rows) {
  if (!Array.isArray(rows)) return validateSubjects(rows);
  return validateSubjects(rows.map(row => {
    const value = typeof row?.marks === "string" ? row.marks.trim() : row?.marks;
    return { subject: row?.subject, marks: typeof value === "string" && /^\d{1,3}$/.test(value) ? Number(value) : value };
  }));
}

async function parseMarksheet(file) {
  const text = (await file.text()).replace(/^\uFEFF/, "");
  if (/\.json$/i.test(file.name)) {
    let data;
    try { data = JSON.parse(text); }
    catch { throw new Error("The file does not contain valid JSON."); }
    return scoreRows(Array.isArray(data) ? data : data?.subjects);
  }
  if (!/\.csv$/i.test(file.name)) throw new Error("Use a CSV, JSON, JPG, or PNG marksheet, or enter marks manually.");
  const lines = text.split(/\r?\n/).map((line, index) => ({ text: line.trim(), number: index + 1 })).filter(line => line.text);
  if (/^subject\s*,\s*marks$/i.test(lines[0]?.text || "")) lines.shift();
  if (lines.length > 100) throw new Error("Provide between 1 and 100 subjects.");
  const rows = lines.map(line => {
    const cells = /^(?:"((?:[^"]|"")*)"|([^",]+))\s*,\s*([^,]+)$/.exec(line.text);
    if (!cells) throw new Error("CSV line " + line.number + ": expected Subject,Marks.");
    return { subject: cells[1]?.replaceAll('""', '"') ?? cells[2], marks: cells[3] };
  });
  try {
    return scoreRows(rows);
  } catch (error) {
    const match = /^Row (\d+): (.*)$/.exec(error.message);
    if (match) throw new Error("CSV line " + lines[Number(match[1]) - 1].number + ": " + match[2]);
    throw error;
  }
}

export function wireMarksheet() {
  const upload = node(2121);
  const file = element("input");
  file.type = "file";
  file.accept = ".csv,.json,.jpg,.jpeg,.png,text/csv,application/json,image/jpeg,image/png";
  file.hidden = true;
  upload.parentElement.append(file);
  const editor = element("form", null, "app-card");
  editor.hidden = true;
  editor.noValidate = true;
  const rows = element("div", null, "app-stack");
  const actions = element("div", null, "app-actions");
  const add = action("Add subject", () => addRow(), "app-action");
  const submit = element("button", "Run analysis", "app-button");
  submit.type = "submit";
  actions.append(add, submit);
  editor.append(element("h2", "Enter marks"), rows, actions);
  node(2064).after(editor);
  const feedback = status(editor.parentElement);
  editor.after(feedback);
  const output = element("section", null, "app-stack");
  output.hidden = true;
  output.tabIndex = -1;
  node(2140).before(output);
  const sample = [node(2140), node(2347), node(2438)];
  const caption = element("p", "Example report. Enter or import your marks to see your own results.", "app-sample");
  node(2140).before(caption);
  let importRevision = 0;

  function addRow(subject = "", marks = "") {
    if (rows.children.length >= 100) return say(feedback, "You can enter up to 100 subjects.", true);
    const row = element("div", null, "app-row");
    const subjectLabel = element("label", "Subject", "app-field");
    const name = element("input");
    Object.assign(name, { value: subject, maxLength: 100, name: "subject", required: true });
    subjectLabel.append(name);
    const marksLabel = element("label", "Marks (0–100)", "app-field");
    const value = element("input");
    Object.assign(value, { value: String(marks), name: "marks", required: true, inputMode: "numeric", maxLength: 3 });
    marksLabel.append(value);
    row.append(subjectLabel, marksLabel, action("Remove", () => {
      if (rows.children.length > 1) row.remove();
      else { name.value = ""; value.value = ""; name.focus(); }
    }, "app-action"));
    rows.append(row);
  }

  function showEditor() {
    editor.hidden = false;
    if (!rows.children.length) addRow();
    rows.querySelector("input").focus();
  }

  function analyze(event) {
    event?.preventDefault();
    if (editor.hidden) return showEditor();
    try {
      const subjects = scoreRows([...rows.children].map(row => ({
        subject: row.querySelector('[name="subject"]').value,
        marks: row.querySelector('[name="marks"]').value
      })));
      const { average, highest, focusCount, recommendations } = marksheetAnalysis(subjects);
      const first = recommendations[0];
      const summary = element("article", null, "app-card");
      summary.append(element("h2", "Your marksheet analysis"),
        element("p", average + "% overall · Indicative grade " + grade(average) + " · " + subjects.length +
          (subjects.length === 1 ? " subject" : " subjects")),
        element("p", "Highest score: " + highest.subject + " (" + highest.marks + "%). " +
          (focusCount ? focusCount + (focusCount === 1 ? " subject is" : " subjects are") + " below 50%." : "All subjects are at or above 50%.")),
        marksTable(recommendations));
      const roadmap = element("article", null, "app-card");
      roadmap.append(element("h2", "Recommended next steps"),
        element("p", first.target === null
          ? "All scores are 80% or higher. Maintain your progress with short reviews, starting with " + first.subject + "."
          : "Start with " + first.subject + " (" + first.marks + "%). Review your mistakes before moving on to the next subject."));
      for (const [index, item] of recommendations.entries()) {
        const suggestion = element("details", null, "app-card");
        suggestion.open = index === 0;
        suggestion.append(
          element("summary", item.subject + " · " + item.marks + "% · " + item.priority),
          element("p", item.advice)
        );
        if (item.target !== null) suggestion.append(element("p", "Practice target: " + item.target + "% on your next short quiz."));
        roadmap.append(suggestion);
      }
      saveControl(roadmap, { kind: "study", subjects }, ({ id }) => {
        roadmap.append(anchor("Build my study plan", plannerLink(id), "app-button"));
      });
      output.replaceChildren(summary, roadmap);
      output.hidden = false;
      sample.forEach(item => { item.hidden = true; });
      caption.hidden = true;
      say(feedback, subjects.length + " subjects analyzed.");
      output.focus();
    } catch (error) {
      output.hidden = true;
      say(feedback, error.message, true);
    }
  }

  async function loadFile(selected) {
    if (!selected) return;
    const revision = ++importRevision;
    try {
      if (selected.size > MAX_MARKSHEET_BYTES) throw new Error("Select a file up to 5 MB.");
      const imageType = /\.png$/i.test(selected.name) ? "image/png" : /\.jpe?g$/i.test(selected.name) ? "image/jpeg" : "";
      if (imageType && !window.confirm("Send this image to Google Gemini to extract subject marks? Crop out names, student IDs, and other personal details before sharing.")) {
        say(feedback, "Image import canceled. Your existing entries were kept.");
        return;
      }
      if (imageType) say(feedback, "Reading subject marks from your image…");
      const subjects = imageType
        ? (await api("marksheet/image", "POST", selected.slice(0, selected.size, imageType))).subjects
        : await parseMarksheet(selected);
      if (revision !== importRevision) return;
      rows.replaceChildren();
      for (const subject of subjects) addRow(subject.subject, subject.marks);
      showEditor();
      say(feedback, imageType
        ? subjects.length + " subjects extracted. Compare the marks with your image and correct any errors before running the analysis."
        : subjects.length + " rows imported. Review your marks and run the analysis.");
    } catch (error) {
      if (revision === importRevision) say(feedback, error.message + " Existing entries were kept.", true);
    } finally {
      if (revision === importRevision) file.value = "";
    }
  }

  editor.addEventListener("submit", analyze);
  file.addEventListener("change", () => loadFile(file.files[0]));
  const drop = upload.closest("[data-name*='Drop']") || upload.parentElement.parentElement;
  drop.addEventListener("dragover", event => event.preventDefault());
  drop.addEventListener("drop", event => {
    event.preventDefault();
    loadFile(event.dataTransfer.files[0]);
  });
  button(2121, () => file.click());
  button(2125, showEditor);
  button(2042, analyze);
  button(2037, () => output.hidden ? say(feedback, "Run an analysis first.", true) : window.print());
  button(2062, showEditor);
  button(2355, () => say(feedback, "Save your analyzed report to make it available in the Study Planner."));
  link(2428, "chat.html");
  link(2533, "career_ai.html");
  for (const id of [2284, 2436]) button(id, () => (output.hidden ? editor : output).scrollIntoView({ block: "start" }));
}

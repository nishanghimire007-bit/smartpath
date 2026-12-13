import { node, element, api, convert, button, field, status, say, dialog, saveControl } from "../app-shared.js";

export function wireCareer() {
  const form = convert(node(20), "form");
  const interest = field(42, "Primary interest", { required: true, maxLength: 100 });
  const strength = field(57, "Strong subject", { required: true, maxLength: 100 });
  const skills = field(69, "Skills, separated by commas", { required: true, maxLength: 400 });
  const line = status(form);
  const submit = convert(node(94), "button");
  submit.type = "submit";
  for (const id of [78, 80, 82, 84, 86]) {
    button(id, event => {
      const suggestion = event.currentTarget.textContent.trim().replace(/^\+\s*/, "");
      const selected = skills.value.split(",").map(value => value.trim()).filter(Boolean);
      if (!selected.some(value => value.toLowerCase() === suggestion.toLowerCase())) selected.push(suggestion);
      if (selected.join(", ").length <= skills.maxLength) skills.value = selected.join(", ");
      skills.focus();
    });
  }
  for (const id of [154, 192, 230]) {
    button(id, () => {
      const card = node(id).parentElement.parentElement;
      dialog("Example pathway", card.textContent.trim().replace(/\s+/g, " "));
    });
  }
  const results = element("div", null, "app-grid");
  results.hidden = true;
  results.tabIndex = -1;
  node(110).prepend(results);
  const sample = [...node(110).children].filter(child => child !== results);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const profile = { interest: interest.value.trim(), strength: strength.value.trim(), skills: skills.value.trim() };
    submit.disabled = true;
    say(line, "Finding career matches…");
    try {
      const data = await api("career", "POST", profile);
      results.replaceChildren();
      for (const card of sample) card.hidden = true;
      results.hidden = false;
      if (!data.results.length) {
        results.append(element("p", "No supported match. Try a more specific interest or skill.", "app-card"));
      } else {
        for (const match of data.results) {
          const card = element("article", null, "app-card");
          card.append(element("h3", match.title), element("p", match.reasons.join(" · ")));
          const roadmap = element("ol");
          for (const step of match.roadmap) roadmap.append(element("li", step));
          card.append(roadmap);
          if (match.nextSkills.length) card.append(element("p", "Skills to develop: " + match.nextSkills.join(", ")));
          results.append(card);
        }
        const controls = element("div", null, "app-card");
        saveControl(controls, { kind: "career", ...profile });
        results.append(controls);
      }
      say(line, data.results.length + " career matches found.");
      results.focus();
    } catch (error) {
      say(line, error.message, true);
    } finally {
      submit.disabled = false;
    }
  });
}

import { node, link, anchor } from "../app-shared.js";

export function wireHome() {
  link(1464, "login.html#register");
  for (const line of node(1243).querySelectorAll("p")) {
    const match = [
      [/View Sample/, "career_ai.html"], [/Generate Sample/, "study_planner.html"],
      [/Marksheet Demo/, "marksheet.html"], [/Start Instant/, "chat.html"]
    ].find(([pattern]) => pattern.test(line.textContent));
    if (!match) continue;
    line.replaceChildren(anchor(line.textContent, match[1], "feature-link"));
  }
}

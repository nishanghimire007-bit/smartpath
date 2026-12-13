import { node, element, api, convert, button, field, status, say, action, dialog } from "../app-shared.js";

export function wireChat() {
  const arena = node(872);
  const form = convert(node(1049), "form");
  const message = field(1056, "Academic question", { maxLength: 1000, required: true });
  const send = convert(node(1061), "button");
  send.type = "submit";
  send.setAttribute("aria-label", "Send message");
  const workspaceLabel = element("label", null, "app-chat-option");
  const includeWorkspace = element("input");
  includeWorkspace.type = "checkbox";
  workspaceLabel.append(includeWorkspace, "Include my latest saved marks and career matches in the Gemini request");
  form.append(workspaceLabel);
  const line = status(form);
  const transcript = element("div", null, "app-chat-log");
  transcript.setAttribute("role", "log");
  transcript.hidden = true;
  node(1048).before(transcript);
  const demo = [...arena.children].filter(child => ![node(873), node(1048), transcript].includes(child));
  const sample = element("p", "Example conversation. Send a message to start your own.", "app-sample");
  node(873).after(sample);
  let pending = null;
  let previous = [];
  let failedMessage;
  includeWorkspace.addEventListener("change", () => { previous = []; });

  function openChat(clear) {
    demo.forEach(item => { item.hidden = true; });
    sample.hidden = true;
    transcript.hidden = false;
    if (clear) {
      pending?.abort();
      pending = null;
      previous = [];
      failedMessage = undefined;
      form.removeAttribute("aria-busy");
      send.disabled = false;
      includeWorkspace.disabled = false;
      includeWorkspace.checked = false;
      transcript.replaceChildren(element("p", "Ask about a subject, revision, or career paths. To use your saved results, select the option below.", "app-message"));
      message.value = "";
      say(line, "");
    }
  }

  button(775, () => { openChat(true); message.focus(); });
  button(897, () => dialog("Conversation", "Choose New Conversation to clear the current chat."));
  for (const [id, prompt] of [[833, "Help me build an exam strategy"], [840, "What subject should I revise first?"], [848, "Which career should I explore?"], [856, "Help me build a study plan"]]) {
    button(id, () => { message.value = prompt; message.focus(); });
  }
  for (const id of [788, 796, 804, 812, 820]) {
    button(id, () => { message.value = node(id).querySelector("p")?.textContent || "Help me study"; message.focus(); });
  }
  for (const id of [1051, 1053, 1059]) {
    button(id, () => say(line, "The advisor accepts text questions. Upload marks in Marksheet Analysis."));
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (pending) return;
    const query = message.value.trim();
    if (!query) return say(line, "Enter a question.", true);
    openChat(false);
    const request = new AbortController();
    pending = request;
    send.disabled = true;
    includeWorkspace.disabled = true;
    form.setAttribute("aria-busy", "true");
    if (failedMessage !== query) transcript.append(element("p", query, "app-message user"));
    failedMessage = undefined;
    message.value = "";
    say(line, "Preparing a reply…");
    try {
      const { reply } = await api("chat", "POST", {
        message: query, previous, includeWorkspace: includeWorkspace.checked
      }, request.signal);
      if (pending !== request) return;
      previous = [...previous, { role: "user", content: query }, { role: "assistant", content: reply.slice(0, 1500) }].slice(-6);
      const followReply = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 64;
      transcript.append(element("p", reply, "app-message"));
      if (followReply) transcript.scrollTo({
        top: transcript.scrollHeight,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
      });
      say(line, "");
    } catch (error) {
      if (pending !== request) return;
      failedMessage = query;
      say(line, error.message, true);
      message.value ||= query;
      line.append(" ", action("Retry", () => {
        message.value = query;
        form.requestSubmit(send);
      }, "app-action"));
    } finally {
      if (pending === request) {
        pending = null;
        send.disabled = false;
        includeWorkspace.disabled = false;
        form.removeAttribute("aria-busy");
      }
    }
  });
  const params = new URLSearchParams(location.search);
  if (params.get("question") || params.has("fromPlan")) {
    openChat(true);
    let draft = params.get("question") || "Help me follow the study plan I just generated.";
    if (params.has("fromPlan")) {
      try {
        draft = sessionStorage.getItem("smartpath-plan-question") || draft;
        sessionStorage.removeItem("smartpath-plan-question");
      } catch {
        // Keep the general prompt.
      }
    }
    message.value = draft.slice(0, 1000);
    message.focus();
  }
}

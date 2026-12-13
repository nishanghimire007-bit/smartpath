async function api(path, { method = "GET", body, signal } = {}) {
  let response;
  try {
    response = await fetch("/api/" + path, {
      method, signal,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Could not reach SmartPath. Check that the local server is running.");
  }
  const result = await response.json().catch(() => null);
  if (!result) throw new Error("The local server did not return a valid response.");
  if (!response.ok) throw new Error(result.error || "Request failed.");
  return result;
}

function addText(parent, tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  parent.append(element);
  return element;
}

window.addSaveResult = function (target, record) {
  const controls = document.createElement("div");
  controls.className = "save-result";
  const button = addText(controls, "button", "Save to dashboard", "primary");
  button.type = "button";
  const status = addText(controls, "p", "");
  status.setAttribute("role", "status");
  button.addEventListener("click", async () => {
    button.disabled = true;
    status.textContent = "Saving…";
    try {
      await api("records", { method: "POST", body: record });
      button.textContent = "Saved";
      status.textContent = "Available on your dashboard.";
    } catch (error) {
      status.textContent = error.message || "Could not save. Start the local server and try again.";
      button.disabled = false;
    }
  });
  target.append(controls);
};

const quiz = document.querySelector("#quick-quiz");
quiz?.addEventListener("submit", event => {
  event.preventDefault();
  const data = new FormData(quiz);
  const goal = data.get("goal");
  const confidence = data.get("confidence");
  const career = goal === "career" || goal === "both" && confidence === "high";
  const result = document.querySelector("#quiz-result");
  result.replaceChildren(document.createTextNode("Start with "));
  const link = addText(result, "a", career ? "Career Guidance" : "Study Planner");
  link.href = career ? "career_ai.html" : "study_planner.html";
  result.hidden = false;
});

const historyList = document.querySelector("#history");
if (historyList) {
  const status = document.querySelector("#history-status");
  const refresh = document.querySelector("#refresh-records");
  async function loadHistory() {
    refresh.disabled = true;
    status.textContent = "Loading results…";
    try {
      const { records } = await api("records");
      historyList.replaceChildren();
      status.textContent = records.length ? "" : "No saved results yet. Generate a result in either tool, then choose Save to dashboard.";
      for (const row of records) {
        const article = document.createElement("article");
        article.className = "record";
        const info = document.createElement("div");
        addText(info, "h3", row.kind === "study" ? "Study report" : "Career matches");
        addText(info, "p", row.summary);
        const date = addText(info, "time", new Date(row.created_at).toLocaleString());
        date.dateTime = row.created_at;
        article.append(info);
        const button = addText(article, "button", "Delete", "secondary");
        button.type = "button";
        button.setAttribute("aria-label", "Delete " + row.summary);
        button.addEventListener("click", async () => {
          if (!window.confirm("Delete this saved result?")) return;
          button.disabled = true;
          try {
            await api("records/" + row.id, { method: "DELETE" });
            article.remove();
            status.textContent = historyList.children.length ? "Result deleted." : "No saved results yet.";
          } catch (error) {
            status.textContent = error.message;
            button.disabled = false;
          }
        });
        const details = document.createElement("details");
        addText(details, "summary", "View details");
        if (row.kind === "study") {
          const list = document.createElement("ul");
          for (const subject of row.details.subjects) addText(list, "li", subject.subject + " · " + subject.marks + "%");
          details.append(list);
        } else {
          addText(details, "p", "Interest: " + row.details.interest + " · Strongest subject: " + row.details.strength);
          addText(details, "p", "Skills: " + row.details.skills);
          const list = document.createElement("ol");
          for (const match of row.details.matches) addText(list, "li", match);
          details.append(list);
        }
        article.append(details);
        historyList.append(article);
      }
    } catch (error) {
      status.textContent = error.message || "Could not load saved results.";
    } finally {
      refresh.disabled = false;
    }
  }
  refresh.addEventListener("click", loadHistory);
  loadHistory();
}

const chatForm = document.querySelector("#local-chat");
if (chatForm) {
  const transcript = document.querySelector("#transcript");
  const status = document.querySelector("#chat-status");
  const input = chatForm.elements.message;
  const send = chatForm.querySelector("button");
  let active = null;
  chatForm.addEventListener("submit", async event => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message || active) return;
    const request = new AbortController();
    active = request;
    send.disabled = true;
    addText(transcript, "p", message, "message user");
    input.value = "";
    status.textContent = "Preparing a reply…";
    try {
      const result = await api("chat", { method: "POST", body: { message }, signal: request.signal });
      if (active === request) {
        addText(transcript, "p", result.reply, "message");
        status.textContent = "";
      }
    } catch (error) {
      if (active === request) {
        status.textContent = error.message || "Could not get a reply.";
        if (!input.value) input.value = message;
      }
    } finally {
      if (active === request) {
        active = null;
        send.disabled = false;
      }
    }
  });
  document.querySelector("#clear-chat").addEventListener("click", () => {
    active?.abort();
    active = null;
    send.disabled = false;
    transcript.replaceChildren();
    status.textContent = "Conversation cleared.";
    input.value = "";
    input.focus();
  });
}

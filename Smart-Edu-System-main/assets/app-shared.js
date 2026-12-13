function node(id) {
  // The exported layout still uses numeric Figma IDs in some places.
  if (typeof id === "number") return document.querySelector('[data-node-id="1:' + id + '"]');
  return document.getElementById(id);
}

function element(tag, text, className) {
  const result = document.createElement(tag);
  if (text != null) result.textContent = text;
  if (className) result.className = className;
  return result;
}

async function api(route, method = "GET", body, signal) {
  const image = body instanceof Blob;
  let response;
  try {
    response = await fetch("/api/" + route, {
      method, signal,
      headers: body === undefined ? undefined : { "Content-Type": image ? body.type : "application/json" },
      body: image || body === undefined ? body : JSON.stringify(body)
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Could not reach the SmartPath local server.");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || "The local server could not complete this request.");
  return result;
}

function convert(target, tag) {
  if (target.tagName.toLowerCase() === tag) return target;
  const result = document.createElement(tag);
  for (const attribute of target.attributes) result.setAttribute(attribute.name, attribute.value);
  result.append(...target.childNodes);
  target.replaceWith(result);
  return result;
}

function button(id, action, label) {
  const result = convert(node(id), "button");
  result.type = "button";
  if (label) result.setAttribute("aria-label", label);
  result.addEventListener("click", action);
  return result;
}

function link(id, path, label) {
  const result = convert(node(id), "a");
  result.href = path;
  if (label) result.setAttribute("aria-label", label);
  return result;
}

function field(id, label, settings = {}) {
  const slot = node(id);
  const input = element("input", null, "live-input");
  input.setAttribute("aria-label", label);
  input.placeholder = slot.querySelector("p")?.textContent?.trim() || label;
  Object.assign(input, settings);
  if (slot.firstElementChild) slot.firstElementChild.replaceWith(input);
  else slot.append(input);
  slot.classList.add("input-active");
  return input;
}

function status(container) {
  const line = element("p", "", "app-status");
  line.setAttribute("role", "status");
  container.append(line);
  return line;
}

function say(line, message, error = false) {
  line.textContent = message;
  line.classList.toggle("error", error);
}

function action(label, callback, className = "app-button") {
  const control = element("button", label, className);
  control.type = "button";
  control.addEventListener("click", callback);
  return control;
}

function anchor(label, href, className = "app-action") {
  const control = element("a", label, className);
  control.href = href;
  return control;
}

const plannerLink = id => "study_planner.html?record=" + encodeURIComponent(id);

function dialog(title, content) {
  const panel = element("dialog");
  panel.append(element("h2", title), element("p", content), action("Close", () => panel.close(), "app-action"));
  panel.addEventListener("close", () => panel.remove(), { once: true });
  document.body.append(panel);
  panel.showModal();
}

function saveControl(container, record, onSave) {
  const line = status(container);
  const save = action("Save to dashboard", async () => {
    save.disabled = true;
    try {
      const result = await api("records", "POST", record);
      save.textContent = "Saved";
      say(line, "Available in your dashboard.");
      onSave?.(result);
    } catch (error) {
      say(line, error.message, true);
      save.disabled = false;
    }
  });
  container.insertBefore(save, line);
}

let sessionRequest;
function getSession() {
  sessionRequest ??= api("session");
  return sessionRequest;
}

export { node, element, api, convert, button, link, field, status, say, action, anchor, plannerLink, dialog, saveControl, getSession };

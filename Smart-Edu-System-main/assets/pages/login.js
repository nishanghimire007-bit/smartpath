import { node, element, api, convert, button, field, status, say } from "../app-shared.js";

export function wireLogin() {
  const form = convert(node("login-form"), "form");
  const identifier = field("login-identifier", "Email or student ID", { required: true, maxLength: 100, autocomplete: "username" });
  const password = field("login-password", "Password", { required: true, minLength: 8, maxLength: 128, type: "password", autocomplete: "current-password" });
  const remember = element("input", null, "app-check");
  remember.type = "checkbox";
  remember.setAttribute("aria-label", "Remember me");
  node(2676).replaceWith(remember);
  const submit = convert(node("login-submit"), "button");
  submit.type = "submit";
  const primaryLabel = submit.querySelector("p");
  const line = status(form);
  const title = node(2646).querySelector("p");
  const signupPrompt = document.getElementById("login-signup-prompt");
  const modeLink = document.getElementById("login-mode-link");
  let register = false;
  const setMode = enabled => {
    register = enabled;
    title.textContent = enabled ? "Create your account" : "Sign In";
    primaryLabel.textContent = enabled ? "Create SmartPath AI account" : "Sign In to SmartPath AI";
    password.autocomplete = enabled ? "new-password" : "current-password";
    signupPrompt.hidden = enabled;
    modeLink.textContent = enabled ? "Back to sign in" : "Create a free account";
    modeLink.href = enabled ? "#signin" : "#register";
    say(line, "");
  };
  setMode(location.hash === "#register");
  window.addEventListener("hashchange", () => setMode(location.hash === "#register"));
  button(2672, event => {
    password.type = password.type === "password" ? "text" : "password";
    event.currentTarget.setAttribute("aria-pressed", String(password.type === "text"));
  }, "Show or hide password");
  button(2679, () => say(line, "This local installation has no email-based password reset."));
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      await api(register ? "register" : "login", "POST", {
        identifier: identifier.value, password: password.value, remember: remember.checked
      });
      location.assign("dashboard.html");
    } catch (error) {
      say(line, error.message, true);
    } finally {
      submit.disabled = false;
    }
  });
}

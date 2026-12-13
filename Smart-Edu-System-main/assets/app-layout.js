import { api, convert, button, action, dialog, getSession } from "./app-shared.js";

const routes = {
  home: "index.html", dashboard: "dashboard.html", "ai career guidance": "career_ai.html",
  "career guidance": "career_ai.html", "ai study planner": "study_planner.html",
  "learning pathways": "study_planner.html", "ai chat advisor": "chat.html", "marksheet analysis": "marksheet.html"
};

export function setupLayout(screen) {
  for (const header of document.querySelectorAll("body>div>[data-name^='Header']")) {
    header.setAttribute("role", "banner");
    const logo = header.querySelector('[data-name="SmartPath AI Logo"]');
    const wordmark = logo?.nextElementSibling;
    if (logo && wordmark && !logo.hasChildNodes()) {
      logo.className = wordmark.className;
      logo.append(...wordmark.childNodes);
      wordmark.remove();
    }
    for (const slot of header.querySelectorAll("[data-name='Link'],[data-name*='Logo'],[data-name='Button - Profile'],[data-name='Trailing Primary Action → Link']")) {
      const label = slot.textContent.trim().toLowerCase();
      const target = routes[label] || (slot.dataset.name.includes("Logo") ? "index.html" : "login.html");
      const item = convert(slot, "a");
      item.href = target;
      if (!label) item.setAttribute("aria-label", "Account");
      if (target === screen + ".html") item.setAttribute("aria-current", "page");
      if (item.dataset.name === "Button - Profile") {
        getSession().then(({ identifier }) => {
          if (!identifier) return;
          const logout = action("Log out", async () => {
            logout.disabled = true;
            try {
              await api("logout", "POST");
              location.replace("login.html");
            } catch (error) {
              logout.disabled = false;
              dialog("Could not log out", error.message);
            }
          }, "header-logout");
          item.replaceWith(logout);
        }).catch(() => {});
      }
    }
  }
  const main = [...document.querySelector("body>div").children].find(item => item.dataset.name?.startsWith("Main"));
  if (main) {
    main.id = "main-content";
    main.setAttribute("role", "main");
  }
  const footerCopy = {
    "about us": "SmartPath AI is a local academic planning and career exploration workspace.",
    "contact support": "For setup and troubleshooting, open README.md in the application folder.",
    contact: "For setup and troubleshooting, open README.md in the application folder.",
    "help center": "Start with Marksheet Analysis to save your marks, then build a timetable or ask the advisor for a next step.",
    "privacy policy": "Saved results and local accounts are stored in MariaDB on this computer. Advisor messages and recent replies are sent to Gemini when you ask a question. Your latest saved marks and career match names are included only when you choose to share them.",
    "terms of service": "Study and career guidance is for personal planning. Review important academic and career decisions with a qualified advisor."
  };
  for (const slot of document.querySelectorAll("body>div>[data-name='Footer'] [data-name='Link']")) {
    const label = slot.textContent.trim();
    const id = Number(slot.dataset.nodeId.split(":")[1]);
    button(id, () => dialog(label, footerCopy[label.toLowerCase()] || footerCopy["about us"]));
  }
  return main;
}

export function revealSections(main) {
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  if (main && "IntersectionObserver" in window && !reduceMotion.matches) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        entry.target.setAttribute("data-revealed", "");
      }
    }, { threshold: .12 });
    const sections = '[data-name^="Section "], [data-name*="Card"], [data-name^="Stat "]';
    for (const section of main.querySelectorAll(sections)) {
      if (!section.parentElement.closest(sections) && section.getBoundingClientRect().top >= innerHeight) {
        observer.observe(section);
      }
    }
  }
}

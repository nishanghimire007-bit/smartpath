import { setupLayout, revealSections } from "./app-layout.js";
import { wireHome } from "./pages/home.js";
import { wireCareer } from "./pages/career.js";
import { wireLogin } from "./pages/login.js";
import { wireMarksheet } from "./pages/marksheet.js";
import { wirePlanner } from "./pages/planner.js";
import { wireChat } from "./pages/chat.js";
import { wireDashboard } from "./pages/dashboard.js";

const screen = document.body.dataset.screen;
const main = setupLayout(screen);

const setup = {
  index: wireHome, career_ai: wireCareer, login: wireLogin, marksheet: wireMarksheet,
  study_planner: wirePlanner, chat: wireChat, dashboard: wireDashboard
};
setup[screen]?.();
revealSections(main);

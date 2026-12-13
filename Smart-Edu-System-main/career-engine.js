const normalize = (s) => (s || "").trim().toLowerCase();
export const splitSkills = (s) =>
  normalize(s)
    .split(",")
    .map(x => x.trim())
    .filter(Boolean);

// Small keyword helpers
const hasAny = (arr, keywords) => keywords.some(k => arr.includes(k));
const containsAny = (text, keywords) => {
  const words = " " + text.replace(/[^a-z0-9]+/g, " ").trim() + " ";
  return keywords.some(keyword => words.includes(" " + keyword + " "));
};

export function recommendCareers({interest, strength, skills}) {
  const I = normalize(interest);
  const S = normalize(strength);
  const K = skills.map(normalize);

  // Career library with scoring rules + roadmaps
  const careers = [
    {
      key: "software",
      title: "Software Developer",
      tags: ["it", "coding", "apps", "web"],
      base: 40,
      rules: [
        { when: () => containsAny(I, ["it","tech","technology","computer","software","programming"]), add: 35, why: "Strong match with your interest." },
        { when: () => containsAny(S, ["math","mathematics","computer","physics","logic"]), add: 20, why: "Your strong subject supports problem-solving." },
        { when: () => hasAny(K, ["coding","programming","java","c","c++","javascript","python"]), add: 30, why: "You already have coding-related skills." },
        { when: () => hasAny(K, ["problem solving","logic","debugging"]), add: 15, why: "Great engineering mindset." }
      ],
      roadmap: [
        "Pick one track: Web (HTML/CSS/JS) or Backend (Java/Python) or Mobile.",
        "Build 2 small projects (calculator, to-do app, portfolio site).",
        "Learn Git + GitHub properly (push, pull, branches, PR).",
        "Apply for internships + contribute to open-source."
      ],
      roles: ["Frontend Developer", "Backend Developer", "Full-stack Developer"]
    },
    {
      key: "data",
      title: "Data Analyst",
      tags: ["data","it","analysis","stats"],
      base: 35,
      rules: [
        { when: () => containsAny(I, ["it","data","analytics","ai","ml","statistics"]), add: 30, why: "Matches interest in analytics/IT." },
        { when: () => containsAny(S, ["math","mathematics","statistics","accounts","accounting","economics"]), add: 25, why: "Strong subject fits analytics work." },
        { when: () => hasAny(K, ["excel","power bi","tableau","sql","python"]), add: 35, why: "You already listed useful analytics tools." },
        { when: () => hasAny(K, ["critical thinking","communication","presentation"]), add: 15, why: "Analysts must explain insights clearly." }
      ],
      roadmap: [
        "Learn Excel well (formulas, pivot tables) + basics of statistics.",
        "Learn SQL (SELECT, JOIN, GROUP BY) + practice on datasets.",
        "Build 1 dashboard project (Power BI/Tableau) + 1 SQL project.",
        "Make a GitHub portfolio repo with your dashboards + reports."
      ],
      roles: ["Business/Data Analyst", "BI Analyst", "Reporting Analyst"]
    },
    {
      key: "ai",
      title: "AI / ML Engineer (Starter Path)",
      tags: ["ai","ml","it"],
      base: 25,
      rules: [
        { when: () => containsAny(I, ["ai","ml","machine learning","deep learning"]), add: 40, why: "Direct interest match." },
        { when: () => containsAny(S, ["math","mathematics","statistics","physics"]), add: 25, why: "Math/stats are core for ML." },
        { when: () => hasAny(K, ["python","sql"]), add: 20, why: "Python + SQL are strong foundations." },
        { when: () => hasAny(K, ["problem solving","logic"]), add: 10, why: "Helps with ML experimentation." }
      ],
      roadmap: [
        "Learn Python fundamentals + NumPy/Pandas.",
        "Learn core ML concepts (regression, classification).",
        "Build 1 simple ML project (house price prediction / spam classifier).",
        "Share results on GitHub with a clean README and screenshots."
      ],
      roles: ["ML Intern", "Junior ML Engineer", "AI Developer"]
    },
    {
      key: "health",
      title: "Health / Biomedical Path",
      tags: ["science","biology","health"],
      base: 30,
      rules: [
        { when: () => containsAny(I, ["science","medical","health","biology"]), add: 35, why: "Strong match with your interest." },
        { when: () => containsAny(S, ["biology","chemistry","science"]), add: 30, why: "Your strong subject fits health science." },
        { when: () => hasAny(K, ["research","lab","observation"]), add: 15, why: "Helpful skills for biomedical work." }
      ],
      roadmap: [
        "Pick a target: medicine, lab tech, public health, research.",
        "Strengthen Biology + Chemistry basics with consistent practice.",
        "Do small research reading + summaries to build understanding.",
        "Seek internships/volunteer opportunities in labs/hospitals (if available)."
      ],
      roles: ["Lab Technician", "Research Assistant", "Public Health Assistant"]
    },
    {
      key: "business",
      title: "Business Analyst",
      tags: ["management","business","analysis"],
      base: 35,
      rules: [
        { when: () => containsAny(I, ["management","business","commerce","entrepreneur","entrepreneurship"]), add: 35, why: "Matches your interest area." },
        { when: () => containsAny(S, ["accounts","economics","math","mathematics","management"]), add: 25, why: "Strong subject supports BA work." },
        { when: () => hasAny(K, ["communication","presentation","excel","research"]), add: 25, why: "BA needs communication + tools." }
      ],
      roadmap: [
        "Learn Excel + basic SQL (helps with reporting).",
        "Practice requirement writing + problem statements.",
        "Build 2 case studies (improve a process / analyze a small business).",
        "Create a portfolio deck + GitHub repo for case studies."
      ],
      roles: ["Business Analyst", "Product Analyst", "Operations Analyst"]
    },
    {
      key: "design",
      title: "UI/UX Designer",
      tags: ["design","creative","ui","ux"],
      base: 25,
      rules: [
        { when: () => containsAny(I, ["design","ui","ux","creative"]), add: 45, why: "Direct match with design interest." },
        { when: () => hasAny(K, ["figma","design","creativity","writing","communication"]), add: 30, why: "These skills support UX work." },
        { when: () => containsAny(S, ["english","psychology"]), add: 15, why: "Great for user understanding and communication." }
      ],
      roadmap: [
        "Learn Figma + basic UX principles (usability, hierarchy).",
        "Redesign 2 real apps (case studies with before/after).",
        "Create a portfolio (Behance / Notion / simple website).",
        "Collaborate with a developer to ship one small project."
      ],
      roles: ["UI Designer", "UX Designer", "Product Designer (Junior)"]
    }
  ];

  const scored = careers.map(c => {
    let score = c.base;
    const reasons = [];

    for (const r of c.rules) {
      if (r.when()) {
        score += r.add;
        reasons.push(`+${r.add}: ${r.why}`);
      }
    }

    // Skill gap suggestion (simple heuristic)
    const nextSkills = [];
    if (c.key === "software") {
      if (!hasAny(K, ["javascript"])) nextSkills.push("JavaScript");
      if (!hasAny(K, ["git"])) nextSkills.push("Git/GitHub");
      if (!hasAny(K, ["problem solving"])) nextSkills.push("Problem Solving");
    }
    if (c.key === "data") {
      if (!hasAny(K, ["sql"])) nextSkills.push("SQL");
      if (!hasAny(K, ["excel"])) nextSkills.push("Excel (Pivot/Charts)");
      if (!hasAny(K, ["power bi","tableau"])) nextSkills.push("Power BI / Tableau");
    }
    if (c.key === "ai") {
      if (!hasAny(K, ["python"])) nextSkills.push("Python");
      if (!containsAny(S, ["math","mathematics","statistics"])) nextSkills.push("Statistics");
    }

    return { ...c, score, reasons, nextSkills };
  }).sort((a,b) => b.score - a.score);

  return scored.filter(career => career.reasons.length > 0).slice(0, 3).map(({rules, ...result}) => result);
}


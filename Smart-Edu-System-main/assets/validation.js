export const MAX_MARKSHEET_BYTES = 5_000_000;

export function validateSubjects(subjects) {
  if (!Array.isArray(subjects) || subjects.length < 1 || subjects.length > 100) {
    throw new Error("Provide between 1 and 100 subjects.");
  }

  const names = new Set();
  return subjects.map((item, index) => {
    const prefix = "Row " + (index + 1) + ": ";
    const subject = typeof item?.subject === "string" ? item.subject.trim() : "";
    if (!subject || subject.length > 100) {
      throw new Error(prefix + "enter a subject name up to 100 characters.");
    }
    if (names.has(subject.toLowerCase())) {
      throw new Error(prefix + "each subject must appear only once.");
    }
    if (!Number.isInteger(item.marks) || item.marks < 0 || item.marks > 100) {
      throw new Error(prefix + "marks must be a whole number from 0 to 100.");
    }
    names.add(subject.toLowerCase());
    return { subject, marks: item.marks };
  });
}

export function marksheetPriority(marks) {
  if (marks < 50) return "Focus first";
  if (marks < 80) return "Build consistency";
  return "Maintain";
}

export function marksheetAnalysis(subjects) {
  const ranked = validateSubjects(subjects).sort((a, b) => a.marks - b.marks);
  const average = Math.round(ranked.reduce((sum, item) => sum + item.marks, 0) / ranked.length * 10) / 10;
  const recommendations = ranked.map(item => {
    const priority = marksheetPriority(item.marks);
    if (item.marks < 50) {
      return {
        ...item, priority, target: Math.min(50, item.marks + 10),
        advice: "Redo three questions you missed. Note what caused each mistake, review that concept, then try three similar questions without notes."
      };
    }
    if (item.marks < 80) {
      return {
        ...item, priority, target: Math.min(80, item.marks + 5),
        advice: "Choose a topic where you lost marks. Do a 20-minute timed practice set, then check your answers and repeat the hardest question after two days."
      };
    }
    return {
      ...item, priority, target: null,
      advice: "Do a short recall review this week, then try one harder question under timed conditions."
    };
  });
  return {
    average,
    focusCount: ranked.filter(item => item.marks < 50).length,
    highest: ranked[ranked.length - 1],
    recommendations
  };
}

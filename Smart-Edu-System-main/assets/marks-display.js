import { element } from "./app-shared.js";
import { marksheetPriority } from "./validation.js";

function grade(mark) {
  return [[90,"A+"],[80,"A"],[70,"B+"],[60,"B"],[50,"C+"],[40,"C"],[0,"F"]]
    .find(([threshold]) => mark >= threshold)[1];
}

function revisionTip(mark) {
  return mark < 50 ? "Review fundamentals, then practise missed question types." : "Use retrieval practice and a short timed review.";
}

function marksTable(subjects) {
  const table = element("table", null, "app-table");
  const head = table.createTHead().insertRow();
  for (const name of ["Subject", "Score", "Grade", "Priority"]) head.append(element("th", name));
  const body = table.createTBody();
  for (const subject of subjects) {
    const row = body.insertRow();
    for (const value of [subject.subject, subject.marks + "%", grade(subject.marks), marksheetPriority(subject.marks)]) {
      row.insertCell().textContent = value;
    }
  }
  return table;
}

export { grade, revisionTip, marksTable };

import { FIELDS } from "./rules.js";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function getConfirmedLabel(item) {
  if (!isPlainObject(item) || item.status !== "confirmed") {
    return "";
  }
  if (typeof item.label !== "string") {
    return "";
  }
  return item.label.trim();
}

// Build the brief lines and matching checklist using ONLY items with status === "confirmed".
export function buildBrief(items, _fieldStatus) {
  const safeItems = Array.isArray(items) ? items : [];
  const confirmedByField = new Map();
  const confirmedOther = [];

  for (const item of safeItems) {
    const label = getConfirmedLabel(item);
    if (label.length === 0) {
      continue;
    }

    if (item.field === "other") {
      confirmedOther.push(label);
      continue;
    }

    if (typeof item.field === "string") {
      if (!confirmedByField.has(item.field)) {
        confirmedByField.set(item.field, []);
      }
      confirmedByField.get(item.field).push(label);
    }
  }

  const lines = [];

  for (const { field, label } of FIELDS) {
    const confirmedLabels = confirmedByField.get(field) || [];
    if (confirmedLabels.length === 0) {
      lines.push({
        field,
        text: `${label}: To be confirmed`,
        state: "to_be_confirmed",
      });
    } else {
      for (const confirmedText of confirmedLabels) {
        lines.push({
          field,
          text: confirmedText,
          state: "confirmed",
        });
      }
    }
  }

  for (const otherText of confirmedOther) {
    lines.push({
      field: "other",
      text: otherText,
      state: "confirmed",
    });
  }

  const checklist = lines.map((line) => ({
    text: line.text,
    state: line.state,
  }));

  return { lines, checklist };
}

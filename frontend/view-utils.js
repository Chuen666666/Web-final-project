const htmlCharacters = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => htmlCharacters[character]);
}

export function route(params = {}) {
  const values = Object.entries(params).filter(([, value]) => value !== undefined && value !== "");
  return "?" + new URLSearchParams(values);
}

export function link(params) {
  return escapeHtml(route(params));
}

export function webUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

export function returnUrl(value) {
  if (!value?.startsWith("?")) return "?";
  const params = new URLSearchParams(value);
  if (!["search", "categories", null].includes(params.get("view"))) return "?";
  return "?" + params.toString();
}

const dateFormatter = new Intl.DateTimeFormat("zh-TW", {
  dateStyle: "medium",
  timeZone: "Asia/Taipei",
});
const timeFormatter = new Intl.DateTimeFormat("zh-TW", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Taipei",
});

export function dateText(value, precision = "date") {
  const date = new Date(value ?? "");
  if (Number.isNaN(date.getTime())) return "";
  const formatter = precision === "time" && value.includes("T") ? timeFormatter : dateFormatter;
  return formatter.format(date);
}

export function timeTag(value, precision) {
  const formatted = dateText(value, precision);
  return formatted ? `<time datetime="${escapeHtml(value)}">${escapeHtml(formatted)}</time>` : "";
}

export function selectOptions(items, selected, first) {
  return [
    first ? `<option value="">${escapeHtml(first)}</option>` : "",
    ...items.map(({ id, name }) => (
      `<option value="${escapeHtml(id)}"${id === selected ? " selected" : ""}>${escapeHtml(name)}</option>`
    )),
  ].join("");
}

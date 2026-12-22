export const esc = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

// Match the original text so query parameters and escaped HTML stay distinct.
export function linkify(text: string) {
  const links = /\b(?:https?:\/\/|www\.)[^\s<>"'«»“”‘’]+/gi;
  let html = "";
  let offset = 0;
  for (const match of text.matchAll(links)) {
    let label = match[0].replace(/[.,;:!?…\]}]+$/u, "");
    // Keep balanced parentheses in paths, e.g. /wiki/City_(country).
    let balance = 0;
    for (const char of label) {
      if (char === "(") balance++;
      if (char === ")") balance--;
    }
    while (balance < 0 && label.endsWith(")")) {
      label = label.slice(0, -1);
      balance++;
    }
    const href = /^www\./i.test(label) ? "https://" + label : label;
    let url: URL;
    try {
      url = new URL(href);
    } catch {
      continue;
    }
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      continue;
    html += esc(text.slice(offset, match.index));
    html += `<a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
    offset = match.index + label.length;
  }
  return html + esc(text.slice(offset));
}

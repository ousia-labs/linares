import { readFile } from "node:fs/promises";

export const languages = [
  { code: "en", name: "English", path: "/", socialLocale: "en_GB" },
  { code: "es", name: "Español", path: "/es/", socialLocale: "es_ES" },
  { code: "ca", name: "Català", path: "/ca/", socialLocale: "ca_ES" },
  { code: "de", name: "Deutsch", path: "/de/", socialLocale: "de_DE" },
  { code: "fr", name: "Français", path: "/fr/", socialLocale: "fr_FR" },
  { code: "it", name: "Italiano", path: "/it/", socialLocale: "it_IT" },
  { code: "pt", name: "Português", path: "/pt/", socialLocale: "pt_PT" },
];

export function validateCatalogues(catalogues) {
  const keys = Object.keys(catalogues.en ?? {}).sort();
  if (!keys.length) throw new Error("English catalogue is empty");
  for (const { code } of languages) {
    const catalogue = catalogues[code];
    if (!catalogue || JSON.stringify(Object.keys(catalogue).sort()) !== JSON.stringify(keys)) {
      throw new Error(`Catalogue keys do not match: ${code}`);
    }
    for (const key of keys) {
      if (typeof catalogue[key] !== "string" || !catalogue[key].trim()) {
        throw new Error(`Empty or invalid translation: ${code}.${key}`);
      }
    }
  }
  return catalogues;
}

export async function loadCatalogues(directory = "locales") {
  return validateCatalogues(Object.fromEntries(await Promise.all(languages.map(async ({ code }) => [
    code, JSON.parse(await readFile(new URL(`../${directory}/${code}.json`, import.meta.url), "utf8")),
  ]))));
}

export const escapeHtml = (value) => value.replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

export function renderTemplate(template, copy, markup = {}) {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (_, token) => {
    if (Object.hasOwn(markup, token)) return markup[token];
    if (Object.hasOwn(copy, token)) return escapeHtml(copy[token]);
    throw new Error(`Unknown template token: ${token}`);
  });
}

export function languageMenu(current, label, page = "") {
  const links = languages.map(({ code, name, path }) =>
    `<a href="${escapeHtml(path + page)}" lang="${code}" hreflang="${code}"${code === current.code ? ' aria-current="page"' : ""}>${name}</a>`
  ).join("\n          ");
  return `<details class="language-menu">
      <summary aria-label="${escapeHtml(label)}: ${current.name}" data-code="${current.code}"><span>${current.name}</span><svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m4 6 4 4 4-4"/></svg></summary>
      <nav aria-label="${escapeHtml(label)}">${links}</nav>
    </details>`;
}

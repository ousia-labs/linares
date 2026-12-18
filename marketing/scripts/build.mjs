import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { languages, loadCatalogues, escapeHtml, renderTemplate, languageMenu } from "./locales.mjs";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const output = join(root, "dist");
const text = (path) => readFile(join(root, path), "utf8");
// Keep the browser builds (including their license headers) in the same
// content-hashed, same-origin script as the home page.
async function homeBundle() {
  const scripts = await Promise.all([
    readFile(new URL(import.meta.resolve("gsap/dist/gsap.min.js")), "utf8"),
    readFile(new URL(import.meta.resolve("gsap/dist/ScrollTrigger.min.js")), "utf8"),
    readFile(new URL(import.meta.resolve("gsap/dist/ScrollSmoother.min.js")), "utf8"),
    text("home.js"),
  ]);
  return scripts.join("\n;\n");
}
const versioned = (path, contents) => path + "?v=" + createHash("sha256").update(contents).digest("hex").slice(0, 16);
const filmPreview = "assets/knight-play.jpg";
export const media = {
  "assets/linares.mp4": "video/mp4",
  "assets/knight.jpg": "image/jpeg",
  [filmPreview]: "image/jpeg",
  "assets/capture.webp": "image/webp",
  "assets/discover.webp": "image/webp",
  "assets/ask.webp": "image/webp",
};

export function validateSettings(settings) {
  const checked = {};
  for (const key of ["origin", "androidUrl", "androidGroupUrl", "iosUrl", "githubUrl"]) {
    const value = settings[key];
    if (value === null && key !== "androidGroupUrl") { checked[key] = null; continue; }
    if (typeof value !== "string" || value !== value.trim()) throw new Error(`${key} must be an HTTPS URL or null`);
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) throw new Error(`${key} must use credential-free HTTPS`);
    if (key === "origin" && (url.pathname !== "/" || url.search || url.hash)) throw new Error("origin must not contain a path, query or fragment");
    if (key === "githubUrl" && (url.hostname !== "github.com" || url.port || !/^\/[\w.-]+\/[\w.-]+\/?$/.test(url.pathname) || url.search || url.hash)) throw new Error("githubUrl must be a GitHub repository URL");
    checked[key] = key === "origin" ? url.origin : url.href;
  }
  const { contactName, contactEmail } = settings;
  if (contactName === null && contactEmail === null) return { ...checked, contactName, contactEmail };
  if (typeof contactName !== "string" || !contactName.trim() || contactName !== contactName.trim() || /[\r\n]/.test(contactName)) throw new Error("contactName must be a name with no surrounding whitespace");
  if (typeof contactEmail !== "string" || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(contactEmail)) throw new Error("contactEmail must be a valid public email address");
  checked.contactName = contactName;
  checked.contactEmail = contactEmail;
  return checked;
}

const phone = '<svg viewBox="0 0 24 28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="4" y="1" width="16" height="26" rx="4"/><path d="M9 4h6M10 24h4"/></svg>';

const betaDownload = (url, label, noticeId) => url
  ? `<a class="button primary" href="${escapeHtml(url)}">${escapeHtml(label)}</a>`
  : `<button class="button primary" type="button" disabled aria-describedby="${noticeId}">${escapeHtml(label)}</button>`;

export async function renderSite(rawSettings) {
  const settings = validateSettings(rawSettings);
  const [template, notFound, privacy, terms, android, ios, styles, logo, github, favicon, iconLicense, headers, catalogues] = await Promise.all([
    text("index.html"), text("404.html"), text("privacy.html"), text("terms.html"), text("android.html"), text("ios.html"), text("styles.css"), text("assets/linares.svg"),
    text("assets/github.svg"), text("assets/favicon.svg"), text("assets/OCTICONS-LICENSE.txt"), text("_headers"), loadCatalogues(),
  ]);
  const [homeStyles, homeScript, header, faq] = await Promise.all([
    text("home.css"), homeBundle(), text("header.html"), text("faq.html"),
  ]);
  const resources = {
    STYLESHEET: versioned("/styles.css", styles),
    HOME_STYLESHEET: versioned("/home.css", homeStyles),
    HOME_SCRIPT: versioned("/home.js", homeScript),
  };
  const pages = { "styles.css": styles, "home.css": homeStyles, "home.js": homeScript,
    "assets/favicon.svg": favicon, "assets/OCTICONS-LICENSE.txt": iconLicense, "_headers": headers,
    "robots.txt": settings.origin ? `User-agent: *\nAllow: /\nSitemap: ${settings.origin}/sitemap.xml\n` : "User-agent: *\nDisallow: /\n" };
  for (const file of Object.keys(media)) pages[file] = await readFile(join(root, file));
  resources.CONVERSATION_IMAGE = versioned("/assets/ask.webp", pages["assets/ask.webp"]);
  const previewUrl = settings.origin && versioned(settings.origin + "/" + filmPreview, pages[filmPreview]);
  for (const language of languages) {
    const copy = catalogues[language.code];
    const platforms = [{ name: "Android", page: "android/" }, { name: "iPhone", page: "ios/" }];
    const notice = !settings.androidUrl && !settings.iosUrl ? copy.NOTICE_ALL
      : !settings.androidUrl ? copy.NOTICE_ANDROID : !settings.iosUrl ? copy.NOTICE_IOS : "";
    const buttons = platforms.map(({ name, page }) =>
      `<a class="download" href="${language.path + page}">${phone}<span>${name}</span></a>`
    ).join("\n        ");
    const values = {
      ...copy, ...resources, LANG: language.code, HOME_PATH: language.path, SOCIAL_LOCALE: language.socialLocale,
      SOCIAL_DESCRIPTION: copy.HERO_TITLE.replace(/\s+/g, " "), ANDROID_GROUP_URL: settings.androidGroupUrl,
    };
    const markup = {
      LOGO: logo,
      FILM_PREVIEW: previewUrl ? [
        `<meta property="og:image" content="${escapeHtml(previewUrl)}">`,
        '<meta property="og:image:type" content="image/jpeg">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        `<meta property="og:image:alt" content="${escapeHtml(copy.FILM_PREVIEW_ALT)}">`,
        '<meta name="twitter:card" content="summary_large_image">',
      ].join("\n  ") : "",
      GITHUB_LINK: settings.githubUrl
        ? `<a class="github-link" href="${escapeHtml(settings.githubUrl)}" aria-label="${escapeHtml(copy.GITHUB_LABEL)}" title="${escapeHtml(copy.GITHUB_LABEL)}">${github}</a>`
        : `<span class="github-link" role="img" aria-label="${escapeHtml(copy.GITHUB_PENDING)}" title="${escapeHtml(copy.GITHUB_PENDING)}">${github}</span>`,
      CONTACT_DETAILS: settings.contactEmail
        ? `<p><!--email_off-->${escapeHtml(settings.contactName)} · <a href="mailto:${escapeHtml(encodeURIComponent(settings.contactEmail))}">${escapeHtml(settings.contactEmail)}</a><!--/email_off--></p>`
        : `<p>${escapeHtml(copy.CONTACT_PENDING)}</p>`,
      DOWNLOAD_BUTTONS: buttons,
      AVAILABILITY_NOTICE: notice ? `<p id="download-notice" class="availability-note">${escapeHtml(notice)}</p>` : "",
      ANDROID_DOWNLOAD: betaDownload(settings.androidUrl, copy.ANDROID_OPEN_PLAY, "android-availability"),
      ANDROID_NOTICE: settings.androidUrl ? "" : `<p id="android-availability" class="availability-note">${escapeHtml(copy.ANDROID_COMING_SOON)}</p>`,
      IOS_DOWNLOAD: betaDownload(settings.iosUrl, copy.IOS_JOIN_BETA, "ios-availability"),
      IOS_NOTICE: settings.iosUrl ? "" : `<p id="ios-availability" class="availability-note">${escapeHtml(copy.IOS_COMING_SOON)}</p>`,
    };
    for (const [page, source] of [["", template], ["faq/", faq], ["android/", android], ["ios/", ios], ["privacy/", privacy], ["terms/", terms], ["404.html", notFound]]) {
      const urlMetadata = settings.origin ? [
        `<link rel="canonical" href="${escapeHtml(settings.origin + language.path + page)}">`,
        `<meta property="og:url" content="${escapeHtml(settings.origin + language.path + page)}">`,
        ...[...languages, { code: "x-default", path: "/" }].map(({ code, path }) =>
          `<link rel="alternate" hreflang="${code}" href="${escapeHtml(settings.origin + path + page)}">`),
      ].join("\n  ") : "";
      const siteHeader = renderTemplate(header, { ...values, FAQ_CURRENT: page === "faq/" ? "page" : "false" }, {
        ...markup,
        LANGUAGE_MENU: languageMenu(language, copy.LANGUAGE_LABEL, page === "404.html" ? "" : page),
        BETA_LINK: page === "" || page === "faq/"
          ? `<a class="button primary" href="${page ? language.path : ""}#availability">${escapeHtml(copy.EXPLORE)}</a>` : "",
      });
      const footer = `<footer class="site-footer wrap"><nav aria-label="${escapeHtml(copy.LEGAL_NAV_LABEL)}">${[["privacy/", copy.PRIVACY_LABEL], ["terms/", copy.TERMS_LABEL]].map(([path, label]) =>
        `<a href="${language.path + path}"${path === page ? ' aria-current="page"' : ""}>${escapeHtml(label)}</a>`
      ).join("")}</nav></footer>`;
      const destination = language.path.slice(1) + (page === "404.html" ? page : page + "index.html");
      pages[destination] = renderTemplate(source, values, {
        ...markup, URL_METADATA: urlMetadata, HEADER: siteHeader, FOOTER: footer,
      });
    }
  }
  if (settings.origin) {
    const urls = Object.keys(pages).filter(file => file.endsWith("index.html"))
      .map(file => `<url><loc>${escapeHtml(settings.origin + "/" + file.replace(/index\.html$/, ""))}</loc></url>`);
    pages["sitemap.xml"] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  }
  return pages;
}

export async function build() {
  const pages = await renderSite(JSON.parse(await text("site.json")));
  for (const [file, contents] of Object.entries(pages)) {
    const destination = join(output, file);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, contents);
  }
  console.log(`Built ${Object.keys(pages).length} public files in marketing/dist/`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();

import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { renderSite, validateSettings } from "../scripts/build.mjs";
import { languages, loadCatalogues, validateCatalogues, renderTemplate } from "../scripts/locales.mjs";
import { previewServer } from "../scripts/preview.mjs";

const local = { origin: null, androidUrl: null, androidGroupUrl: "https://groups.google.com/g/example", iosUrl: null, githubUrl: null, contactName: null, contactEmail: null };
const routes = ["", "faq/", "android/", "ios/", "privacy/", "terms/"];

test("all supported catalogues render usable pages without invented destinations", async () => {
  const pages = await renderSite(local);
  const catalogues = await loadCatalogues();
  assert.equal(Object.keys(pages).filter(file => file.endsWith(".html")).length, (routes.length + 1) * languages.length);
  for (const {code, path} of languages) {
    const prefix = path.slice(1);
    const html = pages[prefix + "index.html"];
    assert.match(html, new RegExp(`<html lang="${code}">`));
    assert.ok(html.includes(catalogues[code].HERO_TITLE));
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
    assert.match(html, new RegExp(`class="download" href="/${prefix}android/"`));
    assert.match(html, new RegExp(`class="download" href="/${prefix}ios/"`));
    assert.match(html, /href="\/styles.css\?v=[a-f0-9]{16}"/);
    assert.match(html, /href="\/es\/" lang="es"/);
    assert.match(html, /href="\/ca\/" lang="ca"/);
    assert.doesNotMatch(html, /\{\{|rel="canonical"|href="#"|knightsandforks|testflight\.apple/);
    for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes(`id="${id}"`), id);
    assert.ok(pages[prefix + "404.html"].includes(catalogues[code].BACK_HOME));
    for (const page of routes) {
      const content = pages[prefix + page + "index.html"];
      assert.match(content, new RegExp(`<html lang="${code}">`));
      assert.equal((content.match(/<h1\b/g) ?? []).length, 1);
      assert.doesNotMatch(content, /\{\{|rel="canonical"|href="mailto:|href="https:\/\/github.com\//);
      const header = content.match(/<header class="site-header wrap">([\s\S]*?)<\/header>/)[1];
      assert.doesNotMatch(header, /github-link/);
      const current = page === "faq/" ? "page" : "false";
      assert.ok(header.includes(`class="faq-link" href="${path}faq/" aria-current="${current}">FAQs</a>`));
      for (const target of ["privacy/", "terms/"]) assert.ok(content.includes(`href="/${prefix}${target}"`));
      for (const target of languages) assert.ok(content.includes(`href="${target.path}${page}" lang="${target.code}"`));
      if (["privacy/", "terms/"].includes(page)) assert.ok(content.includes(`href="/${prefix}${page}" aria-current="page"`));
      const footer = content.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)[1];
      assert.equal((footer.match(/<a\b/g) ?? []).length, 2);
      assert.doesNotMatch(footer, /Linares|href="#main"/);
    }
  }
  const missing = structuredClone(catalogues);
  delete missing.es.INTRO;
  assert.throws(() => validateCatalogues(missing), /keys do not match/);
  const empty = structuredClone(catalogues);
  empty.ca.INTRO = " ";
  assert.throws(() => validateCatalogues(empty), /Empty or invalid/);
  assert.equal(renderTemplate("{{VALUE}}", { VALUE: '<script>"&' }), "&lt;script&gt;&quot;&amp;");
  assert.throws(() => renderTemplate("{{UNKNOWN}}", {}), /Unknown template/);
});

test("the film, illustrations and downloads are localized and self-contained", async () => {
  const pages = await renderSite(local);
  const catalogues = await loadCatalogues();
  for (const library of ["GSAP", "ScrollTrigger", "ScrollSmoother"]) {
    assert.ok(pages["home.js"].includes("* " + library + " "), "missing local " + library + " build");
  }
  for (const {code, path} of languages) {
    const html = pages[path.slice(1) + "index.html"];
    const copy = catalogues[code];
    assert.match(html, /href="\/home\.css\?v=[a-f0-9]{16}"/);
    assert.match(html, /<script src="\/home\.js\?v=[a-f0-9]{16}" defer><\/script>/);
    assert.equal((html.match(/<script\b/g) ?? []).length, 1);
    assert.match(html, /<div id="smooth-wrapper">\s*<div id="smooth-content">[\s\S]*<main id="main">/);
    assert.match(html, /<video controls playsinline preload="none" poster="\/assets\/knight\.jpg"/);
    assert.doesNotMatch(html, /<video[^>]*\b(?:autoplay|muted)\b|class="stop"/);
    assert.equal(html.match(/class="toggle"/g)?.length, 1);
    assert.ok(html.includes(renderTemplate('class="toggle" aria-label="{{FILM_PLAY_WITH_SOUND}}"', copy)));
    assert.match(html, /src="\/assets\/linares\.mp4"/);
    for (const [, file] of html.matchAll(/(?:src|poster)="\/([^"?]+)/g)) assert.ok(pages[file], file);
    assert.match(html, /href="#availability"/);
    assert.equal((html.match(/<img .*?\.webp(?:\?v=[a-f0-9]{16})?"/g) ?? []).length, 3);
    assert.match(html, /<li id="conversation" data-panel>\s*<img src="\/assets\/ask\.webp\?v=[a-f0-9]{16}"/);
    assert.doesNotMatch(html, /<dl>|id="faq"/);
    assert.match(html, /<header class="workflow-intro" data-panel>\s*<h2 id="workflow-title">[^<]+<\/h2>\s*<\/header>/);
    assert.deepEqual([...html.matchAll(/<(\w+)[^>]*\bdata-panel>/g)].map(match => match[1]),
      ["header", "li", "li", "li", "section"]);
    assert.match(html, /<section id="availability"[^>]+data-panel>[\s\S]*<\/section>\s*<\/main>/);
    for (const key of ["FILM_PLAY_WITH_SOUND", "PHOTO_TITLE", "EVALUATION_TITLE", "CONVERSATION_TITLE", "CONVERSATION_BODY", "OPEN_SOURCE_BODY"]) {
      assert.ok(html.includes(renderTemplate("{{" + key + "}}", copy)), code + " " + key);
    }
    assert.doesNotMatch(html, /127\.0\.0\.1|localhost|\.local\/|<summary>[^<]*<span class="disclosure"/);
    assert.match(html, /<p class="source-note">[^<]+<\/p>\s*<span class="github-link" role="img"/);
    for (const route of ["android", "ios", "terms", "privacy"]) {
      assert.doesNotMatch(pages[path.slice(1) + route + "/index.html"], /<script\b|<video\b/);
    }
  }
});

test("all seven homepages share the film card and keep their own destination", async () => {
  const origin = "https://example.test";
  const pages = await renderSite({ ...local, origin });
  const catalogues = await loadCatalogues();
  const images = new Set();
  for (const { code, path } of languages) {
    const head = pages[path.slice(1) + "index.html"].split("</head>")[0];
    assert.ok(head.includes(`<meta property="og:url" content="${origin + path}">`));
    assert.match(head, /property="og:title" content="Linares"/);
    const tagline = catalogues[code].HERO_TITLE.replaceAll("\n", " ");
    assert.ok(head.includes(renderTemplate('<meta property="og:description" content="{{TAGLINE}}">', { TAGLINE: tagline })));
    assert.ok(head.includes(renderTemplate('<meta property="og:image:alt" content="{{FILM_PREVIEW_ALT}}">', catalogues[code])));
    assert.match(head, /name="twitter:card" content="summary_large_image"/);
    const urls = [...head.matchAll(/property="og:image" content="([^"]+)"/g)];
    assert.equal(urls.length, 1);
    images.add(urls[0][1]);
    for (const route of routes.slice(1)) {
      assert.doesNotMatch(pages[path.slice(1) + route + "index.html"], /og:image|twitter:card/);
    }
  }
  assert.equal(images.size, 1);
  const [url] = images;
  assert.match(url, /^https:\/\/example\.test\/assets\/knight-play\.jpg\?v=[a-f0-9]{16}$/);
  const image = pages[new URL(url).pathname.slice(1)];
  assert.equal(image.readUInt16BE(0), 0xffd8);
  assert.ok(image.length < 600_000);
  assert.doesNotMatch((await renderSite(local))["index.html"], /og:image|twitter:card/);
});

test("FAQ answers are always visible on a separate localized page", async () => {
  const pages = await renderSite(local);
  const catalogues = await loadCatalogues();
  for (const {code, path} of languages) {
    const home = pages[path.slice(1) + "index.html"];
    const faq = pages[path.slice(1) + "faq/index.html"];
    const copy = catalogues[code];
    assert.ok(faq.includes(renderTemplate("<h1>{{FAQ_TITLE}}</h1>", copy)));
    assert.ok(faq.includes('href="' + path + '#availability"'));
    assert.doesNotMatch(faq, /<script\b|<video\b|home\.css|data-panel/);
    const main = faq.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
    assert.doesNotMatch(main, /<details\b|<button\b|\bhidden\b/);
    for (const key of ["OFFLINE", "ACCOUNT", "PHOTO"]) {
      const question = renderTemplate("{{" + key + "_QUESTION}}", copy);
      const answer = renderTemplate("{{" + key + "_ANSWER}}", copy);
      assert.ok(main.includes("<dt>" + question + "</dt>"));
      assert.ok(main.includes("<dd>" + answer + "</dd>"));
      assert.ok(!home.includes(question) && !home.includes(answer));
    }
  }
});

test("only configured HTTPS downloads become links; domains remain optional", async () => {
  const settings = { ...local, origin: "https://example.test", androidUrl: "https://example.test/android?a=1&b=2" };
  const pages = await renderSite(settings);
  assert.doesNotMatch(pages["android/index.html"], /disabled|id="android-availability"/);
  assert.match(pages["android/index.html"], /href="https:\/\/example.test\/android\?a=1&amp;b=2"/);
  assert.match(pages["ios/index.html"], /disabled aria-describedby="ios-availability"/);
  assert.match(pages["ca/index.html"], /rel="canonical" href="https:\/\/example.test\/ca\/"/);
  assert.match(pages["index.html"], /hreflang="x-default"/);
  assert.match(pages["ca/privacy/index.html"], /rel="canonical" href="https:\/\/example.test\/ca\/privacy\/"/);
  assert.match(pages["es/terms/index.html"], /hreflang="ca" href="https:\/\/example.test\/ca\/terms\/"/);
  const ready = await renderSite({ ...settings, iosUrl: "https://example.test/ios" });
  assert.doesNotMatch(ready["index.html"], /disabled|id="download-notice"/);
  assert.doesNotMatch(ready["ios/index.html"], /disabled|id="ios-availability"/);
  assert.match(ready["ios/index.html"], /href="https:\/\/example.test\/ios"/);
  for (const url of ["javascript:alert(1)", "http://example.test", "https://user:password@example.test", " https://example.test"]) {
    assert.throws(() => validateSettings({ ...local, androidUrl: url }));
    assert.throws(() => validateSettings({ ...local, androidGroupUrl: url }));
  }
  assert.throws(() => validateSettings({ ...local, origin: "https://example.test/path" }));
  assert.throws(() => validateSettings({ origin: null }));
});

test("beta onboarding keeps real first-step links and leaves missing downloads disabled", async () => {
  const pages = await renderSite(local);
  const catalogues = await loadCatalogues();
  for (const {code, path} of languages) {
    const prefix = path.slice(1);
    const android = pages[prefix + "android/index.html"];
    const ios = pages[prefix + "ios/index.html"];
    assert.ok(android.includes(catalogues[code].ANDROID_ACCOUNT_NOTE));
    assert.match(android, /href="https:\/\/groups.google.com\/g\/example" target="_blank" rel="noopener noreferrer"/);
    assert.match(ios, /href="https:\/\/apps.apple.com\/app\/testflight\/id899247664" target="_blank" rel="noopener noreferrer"/);
    for (const [platform, html] of [["android", android], ["ios", ios]]) {
      assert.equal((html.match(/<li>/g) ?? []).length, 2);
      assert.match(html, new RegExp(`disabled aria-describedby="${platform}-availability"`));
      assert.ok(html.includes(`id="${platform}-availability"`));
      assert.doesNotMatch(html, /href="(?:#|)"|play.google.com|testflight.apple.com|knightsandforks/);
      assert.match(html, new RegExp(`href="/ca/${platform}/" lang="ca"`));
    }
  }
  const publicPages = await renderSite({ ...local, origin: "https://example.test" });
  assert.match(publicPages["es/android/index.html"], /rel="canonical" href="https:\/\/example.test\/es\/android\/"/);
  assert.match(publicPages["ca/ios/index.html"], /hreflang="es" href="https:\/\/example.test\/es\/ios\/"/);
});

test("GitHub and public contact details are explicit, validated and escaped", async () => {
  const pages = await renderSite({ ...local, githubUrl: "https://github.com/example/linares", contactName: 'Robin & <Team>', contactEmail: 'contact+privacy@example.test' });
  for (const {path} of languages) {
    const home = pages[path.slice(1) + "index.html"];
    assert.equal(home.match(/class="github-link"/g)?.length, 1);
    assert.match(home, /<p class="source-note">[^<]+<\/p>\s*<a class="github-link" href="https:\/\/github\.com\/example\/linares" aria-label="[^"]+"/);
  }
  assert.match(pages["privacy/index.html"], /Robin &amp; &lt;Team&gt;/);
  assert.match(pages["terms/index.html"], /href="mailto:contact%2Bprivacy%40example.test"/);
  assert.doesNotMatch(pages["privacy/index.html"], /<Team>/);
  for (const githubUrl of ["https://example.test/a/b", "https://github.com/example", "https://github.com/example/repo?x=1", "https://github.com:444/example/repo", "javascript:alert(1)"]) {
    assert.throws(() => validateSettings({ ...local, githubUrl }));
  }
  for (const contact of [{ contactName: "Robin" }, { contactEmail: "a@example.test" }, { contactName: "", contactEmail: "a@example.test" }, { contactName: "Robin", contactEmail: "a@example.test?subject=secret" }, { contactName: "Robin", contactEmail: "a@example.test\nBcc: other@example.test" }]) {
    assert.throws(() => validateSettings({ ...local, ...contact }));
  }
});

test("publication includes a complete sitemap and security headers without exposing local configuration", async () => {
  const pages = await renderSite({ ...local, origin: "https://linares.app" });
  assert.match(pages["robots.txt"], /Allow: \/\nSitemap: https:\/\/linares.app\/sitemap.xml/);
  assert.equal((pages["sitemap.xml"].match(/<loc>/g) ?? []).length, routes.length * languages.length);
  for (const {path} of languages) {
    const prefix = path.slice(1);
    for (const page of routes) {
      assert.ok(pages["sitemap.xml"].includes(`<loc>https://linares.app/${prefix}${page}</loc>`));
    }
  }
  assert.doesNotMatch(pages["sitemap.xml"], /404|127\.0\.0\.1|pages\.dev/);
  assert.match(pages["_headers"], /Content-Security-Policy: default-src 'none'/);
  assert.match(pages["_headers"], /script-src 'self'; media-src 'self'/);
  assert.doesNotMatch(pages["_headers"], /unsafe-inline|unsafe-eval/);
  assert.match(pages["_headers"], /https:\/\/:project\.pages\.dev\/\*\n  X-Robots-Tag: noindex, nofollow/);
  assert.equal(pages["site.json"], undefined);
  const preview = await renderSite(local);
  assert.equal(preview["robots.txt"], "User-agent: *\nDisallow: /\n");
  assert.equal(preview["sitemap.xml"], undefined);
});

test("loopback preview serves public routes, correct 404s and no source files", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "linares-marketing-"));
  const pages = await renderSite({ ...local, origin: "https://linares.app" });
  for (const [name, content] of Object.entries(pages)) {
    await mkdir(dirname(join(directory, name)), { recursive: true });
    await writeFile(join(directory, name), content);
  }
  const server = previewServer(directory);
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(directory, { recursive: true, force: true }); });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const [file, type] of [["home.css", "text/css"], ["home.js", "text/javascript"], ["assets/knight.jpg", "image/jpeg"],
    ["assets/knight-play.jpg", "image/jpeg"], ["assets/capture.webp", "image/webp"], ["assets/discover.webp", "image/webp"], ["assets/ask.webp", "image/webp"]]) {
    const response = await fetch(base + "/" + file + "?v=test");
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type").split(";")[0], type);
    assert.ok(pages._headers.includes(response.headers.get("content-security-policy")));
  }
  const video = pages["assets/linares.mp4"];
  const clip = await fetch(base + "/assets/linares.mp4", {headers: {Range: "bytes=0-15"}});
  assert.equal(clip.status, 206);
  assert.equal(clip.headers.get("content-type"), "video/mp4");
  assert.equal(clip.headers.get("content-range"), "bytes 0-15/" + video.length);
  assert.equal(Buffer.from(await clip.arrayBuffer()).toString("ascii", 4, 8), "ftyp");
  assert.equal((await fetch(base + "/assets/linares.mp4", {headers: {Range: "bytes=" + video.length + "-"}})).status, 416);
  for (const path of ["/", "/es/", "/ca/", "/privacy/", "/terms/", "/es/privacy/", "/es/terms/", "/ca/privacy/", "/ca/terms/", "/styles.css?v=example", "/assets/favicon.svg", "/assets/OCTICONS-LICENSE.txt", "/robots.txt", "/sitemap.xml"]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow");
  }
  for (const {path: prefix, code} of languages) {
    for (const page of routes) {
      const response = await fetch(base + prefix + page);
      assert.equal(response.status, 200);
      assert.match(await response.text(), new RegExp(`<html lang="${code}">`));
    }
    const missing = await fetch(base + prefix + "missing");
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), new RegExp(`<html lang="${code}">`));
    if (prefix !== "/") {
      const redirect = await fetch(base + prefix.slice(0, -1) + "?ref=test", {redirect: "manual"});
      assert.equal(redirect.status, 308);
      assert.equal(redirect.headers.get("location"), prefix + "?ref=test");
    }
  }
  for (const path of ["/site.json", "/package.json", "/wrangler.jsonc", "/_headers", "/privacy.html", "/terms.html", "/.git/config", "/scripts/build.mjs", "/%2e%2e/README.md", "/not-found"]) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
  const missing = await fetch(base + "/es/missing");
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /Página no encontrada/);
  for (const [from, to] of [["/ca?ref=test", "/ca/?ref=test"], ["/privacy", "/privacy/"], ["/es/terms/index.html", "/es/terms/"], ["/ca/privacy?ref=test", "/ca/privacy/?ref=test"], ["/android", "/android/"], ["/es/ios/index.html", "/es/ios/"]]) {
    const redirect = await fetch(base + from, { redirect: "manual" });
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get("location"), to);
  }
  assert.equal((await fetch(base, { method: "POST" })).status, 405);
  assert.equal(await (await fetch(base, { method: "HEAD" })).text(), "");
});

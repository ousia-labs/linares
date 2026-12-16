import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { media, output } from "./build.mjs";
import { languages } from "./locales.mjs";

const routes = new Map([
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/home.css", ["home.css", "text/css; charset=utf-8"]],
  ["/home.js", ["home.js", "text/javascript; charset=utf-8"]],
  ...Object.entries(media).map(([file, type]) => ["/" + file, [file, type]]),
  ["/assets/favicon.svg", ["assets/favicon.svg", "image/svg+xml"]],
  ["/assets/OCTICONS-LICENSE.txt", ["assets/OCTICONS-LICENSE.txt", "text/plain; charset=utf-8"]],
  ["/robots.txt", ["robots.txt", "text/plain; charset=utf-8"]],
  ["/sitemap.xml", ["sitemap.xml", "application/xml; charset=utf-8"]],
]);
const redirects = new Map();
for (const { path } of languages) {
  for (const page of ["", "faq/", "android/", "ios/", "privacy/", "terms/"]) {
    const route = path + page;
    routes.set(route, [`${route.slice(1)}index.html`, "text/html; charset=utf-8"]);
    redirects.set(`${route}index.html`, route);
    if (route !== "/") redirects.set(route.slice(0, -1), route);
  }
  routes.set(`${path}404.html`, [`${path.slice(1)}404.html`, "text/html; charset=utf-8", 404]);
}

export function previewServer(directory = output) {
  let policy;
  return createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" }); res.end(); return;
    }
    try {
      policy ??= (await readFile(join(directory, "_headers"), "utf8")).match(/^ +Content-Security-Policy: (.+)$/m)[1];
      res.setHeader("Content-Security-Policy", policy);
      const url = new URL(req.url, "http://localhost");
      if (redirects.has(url.pathname)) {
        res.writeHead(308, { Location: redirects.get(url.pathname) + url.search }); res.end(); return;
      }
      const language = languages.find(({ path }) => path !== "/" && url.pathname.startsWith(path)) ?? languages[0];
      // Serve only the explicit public output; never resolve request paths against the repository.
      const [file, type, status = 200] = routes.get(url.pathname) ?? routes.get(`${language.path}404.html`);
      const body = await readFile(join(directory, file));
      if (type === "video/mp4") {
        res.setHeader("Accept-Ranges", "bytes");
        const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
        if (range && req.method === "GET") {
          const start = Number(range[1]);
          const end = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
          if (start > end) {
            res.writeHead(416, { "Content-Range": `bytes */${body.length}` });
            res.end();
            return;
          }
          res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${body.length}`,
            "Content-Length": end - start + 1 });
          res.end(body.subarray(start, end + 1));
          return;
        }
      }
      res.writeHead(status, { "Content-Type": type, "Content-Length": body.length });
      res.end(req.method === "HEAD" ? undefined : body);
    } catch {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Could not serve the preview. Run npm run build first.");
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const server = previewServer();
  server.listen(4176, "127.0.0.1", () => console.log("Local: http://127.0.0.1:4176/"));
  for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => server.close(() => process.exit(0)));
}

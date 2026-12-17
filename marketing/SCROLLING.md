# Build a scrolling marketing page for phones and desktops

Use this guide to build a landing page in a different repository. The example runs on its own with plain HTML, CSS and JavaScript. You can also use its markup and logic in an existing framework.

Start with a hero, a short introduction, one section per product benefit and a final call to action. Each section moves with the page and fades into the next. Scrolling back reverses the same transition. Use ordinary document flow for separate FAQ, support and legal pages.

## Choose who controls scrolling

| Input | Movement and stops | Fades |
| --- | --- | --- |
| Touch-first device | Browser momentum and CSS Scroll Snap | GSAP ScrollTrigger |
| Desktop mouse or trackpad | GSAP ScrollSmoother and ScrollTrigger snap | GSAP ScrollTrigger |
| Reduced motion or JavaScript unavailable | Normal document scrolling | Everything stays readable |

Choose by input capability with `ScrollTrigger.isTouch === 1`. A narrow desktop window still needs mouse behavior. Keep only one system in charge of settling each gesture. Touch smoothing makes the picture lag behind a finger, and an extra JavaScript snap can move the page again after a flick.

## 1. Set up a standalone example

In an empty directory with Node.js and npm installed, run the commands below. The example uses the GSAP version tested with this implementation. All browser files are served locally.

```sh
npm init --yes
npm install --save-exact gsap@3.15.1
mkdir -p site/vendor
cp node_modules/gsap/dist/gsap.min.js site/vendor/
cp node_modules/gsap/dist/ScrollTrigger.min.js site/vendor/
cp node_modules/gsap/dist/ScrollSmoother.min.js site/vendor/
```

Create the following three files. If the destination already has a bundler, use its package manager and import the three libraries in the client entry point instead of copying vendor files. Preserve the package license notices.

### `site/index.html`

Give each section a real heading. The hero and header share the first screen. Put `data-panel` on every subsequent stop, including the final action. Keep the two wrapper IDs for ScrollSmoother.

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Field journal</title>
  <link rel="stylesheet" href="home.css">
  <script defer src="vendor/gsap.min.js"></script>
  <script defer src="vendor/ScrollTrigger.min.js"></script>
  <script defer src="vendor/ScrollSmoother.min.js"></script>
  <script defer src="home.js"></script>
</head>
<body>
  <div id="smooth-wrapper">
    <div id="smooth-content">
      <header class="site-header" id="top">
        <strong>Field journal</strong>
        <a href="#action">Get the app</a>
      </header>
      <main>
        <section class="hero"><h1>Remember what you saw on the trail.</h1></section>
        <section data-panel id="how"><h2>How it works</h2></section>
        <section data-panel><h2>Take a photo.</h2><p>Save a sighting as you walk.</p></section>
        <section data-panel><h2>Add a note.</h2><p>Describe the call or the markings.</p></section>
        <section data-panel><h2>Revisit a place.</h2><p>Compare your sightings across seasons.</p></section>
        <section data-panel id="action">
          <h2>Start your journal.</h2>
          <a href="mailto:hello@example.com">Request an invitation</a>
        </section>
      </main>
      <footer class="site-footer"><a href="#top">Back to top</a></footer>
    </div>
  </div>
</body>
</html>
```

### `site/home.css`

Keep the base layout visible. Only enable full screens after the script starts and motion is allowed. Use `min-height` so long translations, zoomed text and short landscape screens can grow. Keep the document as the only vertical scroll container.

```css
* { box-sizing: border-box; }
body { margin: 0; font: 1.125rem/1.5 system-ui, sans-serif; color: #242623; background: #faf9f5; }
h1, h2, p { margin: 0; max-width: 32ch; text-wrap: balance; }
h1, h2 { font-size: clamp(2rem, 6vw, 5rem); line-height: 1.1; }
a { color: #006a70; padding-block: 12px; }
:root { --header: 80px; --footer: 80px; }
.site-header, .site-footer {
  display: flex; align-items: center; justify-content: space-between;
  padding-inline: 6vw; flex-wrap: wrap;
}
.site-header { min-height: var(--header); padding-top: env(safe-area-inset-top); }
.site-footer { min-height: var(--footer); padding-bottom: env(safe-area-inset-bottom); }
.hero, [data-panel] {
  display: grid; align-content: center; justify-items: center;
  text-align: center; gap: 1rem; padding: 3rem 6vw;
}

@media screen and (prefers-reduced-motion: no-preference) {
  html.guided-scroll {
    --screen: 100dvh;
    scroll-behavior: auto; scroll-padding-top: 0; overflow-anchor: none;
  }
  html.native-snap { --screen: 100svh; scroll-snap-type: y mandatory; }
  .native-snap :is(.site-header, [data-panel]) {
    scroll-snap-align: start;
    scroll-snap-stop: always;
  }
  .native-snap .site-footer { scroll-snap-align: end; }
  .guided-scroll .hero { min-height: calc(var(--screen) - var(--header)); }
  .guided-scroll [data-panel] { min-height: var(--screen); }
  .guided-scroll #action { min-height: calc(100dvh - var(--footer)); }
  .guided-scroll :is(.hero, [data-panel]) {
    opacity: min(var(--enter, 1), var(--leave, 1));
  }
}
```

Touch sections use `100svh` so the address bar can collapse without shifting each stop. The last section fills the remaining visible height using `100dvh`. The footer has its own end stop in case it wraps. Match the two height variables to the destination site's header and footer.

### `site/home.js`

Load this once the markup exists. Desktop snapping controls the document scroll position. A separate timeline for each pair of sections controls only their opacity. Both directions use the same timeline.

```js
function mountWalkthrough() {
  const root = document.documentElement;
  const hero = document.querySelector("main .hero");
  const panels = [...document.querySelectorAll("main [data-panel]")];
  if (!hero || !panels.length || !window.gsap || !window.ScrollTrigger || !window.ScrollSmoother) return;

  gsap.registerPlugin(ScrollTrigger, ScrollSmoother);
  const media = gsap.matchMedia();
  media.add("screen and (prefers-reduced-motion: no-preference)", () => {
    const touch = ScrollTrigger.isTouch === 1;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    root.classList.add("guided-scroll");

    if (touch) {
      root.classList.add("native-snap");
      // Recalculate the fades when a small resize changes the page layout.
      const layout = new ResizeObserver(() => ScrollTrigger.refresh(true));
      layout.observe(document.getElementById("smooth-content"));
      controller.signal.addEventListener("abort", () => layout.disconnect());
      // Back and Forward can restore the old scroll position at a new hash.
      window.addEventListener("hashchange", () => {
        document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "start" });
      }, options);
    } else {
      const smoother = ScrollSmoother.create({ smooth: 0.8 });
      smoother.wrapper().style.overflow = "clip";

      function followHash() {
        const target = document.getElementById(location.hash.slice(1));
        if (target) smoother.scrollTo(target, false, "top top");
      }
      window.addEventListener("load", followHash, options);
      window.addEventListener("hashchange", followHash, options);
      document.querySelectorAll('a[href^="#"]').forEach(link => {
        link.addEventListener("click", event => {
          if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
          const target = document.getElementById(link.hash.slice(1));
          if (!target) return;
          event.preventDefault();
          if (location.hash !== link.hash) history.pushState(null, "", link.hash);
          smoother.scrollTo(target, true, "top top");
        }, options);
      });
    }

    window.addEventListener("keydown", event => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || document.fullscreenElement ||
          event.target.closest("input, button, summary, select, textarea, [contenteditable]")) return;
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const stops = [0, ...panels.map(el => el.offsetTop), ScrollTrigger.maxScroll(window)];
      const y = event.key === "ArrowDown"
        ? stops.find(v => v > scrollY + 1)
        : stops.findLast(v => v < scrollY - 1);
      if (y === undefined) return;
      event.preventDefault();
      window.scrollTo({ top: y, behavior: "smooth" });
    }, options);

    function snapTo(progress, trigger) {
      const threshold = Math.min(0.32, 90 / innerHeight);
      return trigger.direction > 0 ? Number(progress >= threshold) : Number(progress > 1 - threshold);
    }

    let previous = hero;
    for (const panel of panels) {
      if (!touch) {
        ScrollTrigger.create({
          scroller: window,
          start: () => panel.offsetTop - innerHeight,
          end: () => panel.offsetTop,
          snap: { snapTo, inertia: false, delay: 0.08, duration: 0.46, ease: "sine.out" }
        });
      }
      const start = touch ? () => panel.offsetTop - panels[0].offsetHeight : "top bottom";
      const end = touch && panel === panels.at(-1) ? "clamp(top top)" : "top top";
      gsap.timeline({
        scrollTrigger: { trigger: panel, start, end, scrub: true },
        defaults: { ease: "sine.inOut", duration: 0.74 }
      })
        .fromTo(previous, { "--leave": 1 }, { "--leave": 0 }, 0)
        .fromTo(panel, { "--enter": 0 }, { "--enter": 1 }, 0.26);
      previous = panel;
    }

    return () => {
      controller.abort();
      root.classList.remove("guided-scroll", "native-snap");
    };
  });
  return () => media.revert();
}

mountWalkthrough();
```

## 2. Run it and adapt it

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory site
```

Open `http://127.0.0.1:4173/`. In an existing app, use its development server. For client-side routing, call `mountWalkthrough()` on page mount and call the returned cleanup function on unmount. If importing modules, replace the `window` library checks with the imported bindings.

- **Content.** Replace the product, copy, links, metadata and art. Make the first `data-panel` a short heading that fits one screen. Its measured height sets the touch fade distance. Add or remove later panels freely.
- **Layout.** Keep the wrapper, main and panel ancestors in normal flow so `offsetTop` is measured from the document. Put positioning, illustration transforms and decorative overflow on children. Put spacing inside the panels. For illustrated steps, pair art and copy side by side on wide screens and stack them on phones.
- **Media.** Reserve image dimensions or an aspect ratio before loading. For a hero film, provide a poster, inline muted playback, accessible controls and a play button when autoplay is unavailable. Skip autoplay for reduced motion. Refresh ScrollTrigger after any late layout changes.
- **Fades.** The previous section fades from 0% to 74% of the transition. The next fades from 26% to 100%. The overlap prevents a blank frame. The two CSS variables let each section enter and leave independently. Their values follow scroll progress, so a reversal works halfway through.
- **Gestures.** On desktop the snap threshold is the smaller of 90 pixels and 32% of the viewport. On touch the browser decides how far a gesture travels. Leave touch events alone and keep CSS snapping and GSAP snapping mutually exclusive.

## 3. Check before shipping

| Test | Expected result |
| --- | --- |
| Desktop wheel, trackpad and arrow keys | Each section is reachable. Reverse mid-transition and check for jumps or blank frames. |
| Quick finger flicks in both directions | Each normal swipe settles on the adjacent section. A short drag can settle back. Try a reversal before lifting your finger. |
| Real iPhone Safari and Android Chrome | Content follows the finger. Test with browser bars expanded and collapsed, then rotate. Emulation alone cannot confirm how touch feels. |
| Final fade on mobile | Scroll to the bottom. Change the viewport height slightly without changing its width. After it settles, the final panel should have opacity 1 without rotating the phone. Scroll back one panel and check that the final panel fades out. |
| Short screens, long copy and larger text | All text, the action and footer links remain reachable. Check a narrow portrait view and landscape. |
| Direct links and history | Open `/#how` and `/#action`, use the header link, then test Back and Forward. |
| Reduced motion and disabled JavaScript | All sections are visible in document order without fades or snapping. Check keyboard focus and media controls. |

To diagnose a phone that feels delayed, inspect `getComputedStyle(document.documentElement).scrollSnapType`. With motion enabled, expect `y mandatory` on touch and `none` on desktop. On touch, `ScrollSmoother.get()` should have no active instance and `ScrollTrigger.getAll().filter(t => t.vars.snap)` should be empty. Fade triggers should still exist.

Serve the destination site's own built assets with versioned URLs. Test a preview on a phone before publishing. Use that repository's hosting configuration and release process.

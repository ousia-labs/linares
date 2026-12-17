function startFilm() {
  const cinema = document.querySelector(".cinema");
  const video = cinema.querySelector("video");
  const audio = cinema.querySelector(".audio");
  const toggle = cinema.querySelector(".toggle");
  const full = cinema.querySelector(".full");
  const seek = cinema.querySelector("input");
  const copy = cinema.dataset;
  let fresh = true;
  let autoPaused = false;

  function sync() {
    cinema.classList.toggle("paused", video.paused);
    cinema.classList.toggle("ended", video.ended);
    // The film cuts from charcoal to the light title card at 27 seconds.
    cinema.classList.toggle("paper", video.currentTime >= 27);
    cinema.classList.toggle("fresh", fresh);
    cinema.classList.toggle("muted", video.muted);
    toggle.ariaLabel = video.ended ? copy.replay : video.paused ? copy.play : copy.pause;
    audio.ariaLabel = fresh ? audio.textContent.trim() : video.muted ? copy.sound : copy.mute;
    toggle.title = toggle.ariaLabel;
    audio.title = audio.ariaLabel;
    if (Number.isFinite(video.duration)) seek.max = video.duration;
    seek.value = video.currentTime;
    seek.style.setProperty("--progress", (video.currentTime / seek.max * 100) + "%");
  }

  function play() {
    video.play().catch(sync);
  }

  function togglePlayback() {
    if (!video.paused) return video.pause();
    if (fresh && video.currentTime === 0) {
      fresh = false;
      video.muted = false;
    }
    play();
  }

  toggle.onclick = video.onclick = togglePlayback;
  audio.onclick = () => {
    if (fresh || video.ended) {
      video.currentTime = 0;
      video.muted = false;
      fresh = false;
      play();
    } else {
      video.muted = !video.muted;
    }
    sync();
  };
  full.onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.fullscreenEnabled) cinema.requestFullscreen();
    else video.webkitEnterFullscreen?.();
  };
  if (!document.fullscreenEnabled && !video.webkitEnterFullscreen) full.remove();
  seek.oninput = () => { video.currentTime = Number(seek.value); };
  for (const event of ["loadedmetadata", "play", "playing", "pause", "timeupdate", "seeked", "volumechange", "ended"]) {
    video.addEventListener(event, sync);
  }

  // Keep the native controls until the custom player is ready.
  video.controls = false;
  cinema.querySelector(".bar").hidden = false;
  sync();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches && !navigator.connection?.saveData) play();

  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && !video.paused) {
      video.pause();
      autoPaused = true;
    } else if (entry.isIntersecting && autoPaused) {
      autoPaused = false;
      play();
    }
  }).observe(cinema);
}

function startWalkthrough() {
  gsap.registerPlugin(ScrollTrigger, ScrollSmoother);
  gsap.matchMedia().add("screen and (prefers-reduced-motion: no-preference)", () => {
    const root = document.documentElement;
    const panels = [...document.querySelectorAll("main [data-panel]")];
    const nativeSnap = ScrollTrigger.isTouch === 1;
    root.classList.add("guided-scroll");
    const events = new AbortController();
    const options = { signal: events.signal };

    if (nativeSnap) {
      // The browser handles the whole swipe, including momentum and settling.
      root.classList.add("native-snap");
      // Small height changes can move the panels without triggering a GSAP refresh.
      const layout = new ResizeObserver(() => ScrollTrigger.refresh(true));
      layout.observe(document.getElementById("smooth-content"));
      events.signal.addEventListener("abort", () => layout.disconnect());
    } else {
      const smoother = ScrollSmoother.create({ smooth: .8 });
      // Keep anchors on the document so the fixed wrapper can't scroll separately.
      smoother.wrapper().style.overflow = "clip";
      const followHash = () => {
        const target = document.getElementById(location.hash.slice(1));
        if (target) smoother.scrollTo(target, false, "top top");
      };
      window.addEventListener("load", followHash, options);
      window.addEventListener("hashchange", followHash, options);
      document.querySelector('a[href="#availability"]').addEventListener("click", event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (location.hash !== "#availability") history.pushState(null, "", "#availability");
        smoother.scrollTo("#availability", true, "top top");
      }, options);
    }

    // Arrow keys normally move only a few pixels, below the snap threshold.
    window.addEventListener("keydown", event => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || document.fullscreenElement
          || event.target.closest("input, button, summary, select, textarea, [contenteditable]")) return;
      const down = event.key === "ArrowDown";
      if (!down && event.key !== "ArrowUp") return;
      const stops = [0, ...panels.map(panel => panel.offsetTop), ScrollTrigger.maxScroll(window)];
      const top = down ? stops.find(y => y > scrollY + 1) : stops.findLast(y => y < scrollY - 1);
      if (top === undefined) return;
      event.preventDefault();
      window.scrollTo({ top, behavior: "smooth" });
    }, options);

    // Let a single mouse-wheel notch move a full page on a large display.
    function snapTo(progress, trigger) {
      const threshold = Math.min(.32, 90 / innerHeight);
      return trigger.direction > 0 ? Number(progress >= threshold) : Number(progress > 1 - threshold);
    }

    // Each boundary gets one reversible timeline. Start only once the bottom
    // of the previous panel is visible, including on short screens.
    let previous = document.querySelector(".film-wrap");
    for (const panel of panels) {
      if (!nativeSnap) {
        ScrollTrigger.create({
          scroller: window,
          start: () => panel.offsetTop - innerHeight,
          end: () => panel.offsetTop,
          snap: { snapTo, inertia: false, delay: .08, duration: .46, ease: "sine.out" },
        });
      }
      // The intro is one stable screen tall even when mobile browser bars hide.
      const start = nativeSnap ? () => panel.offsetTop - panels[0].offsetHeight : "top bottom";
      // The final fade must finish even if the page ends before the panel reaches the top.
      const end = nativeSnap && panel === panels.at(-1) ? "clamp(top top)" : "top top";
      gsap.timeline({
        scrollTrigger: { trigger: panel, start, end, scrub: true },
        defaults: { ease: "sine.inOut", duration: .74 },
      })
        .fromTo(previous, { "--leave": 1 }, { "--leave": 0 }, 0)
        .fromTo(panel, { "--enter": 0 }, { "--enter": 1 }, .26);
      previous = panel;
    }

    return () => {
      events.abort();
      root.classList.remove("guided-scroll", "native-snap");
    };
  });
}

startFilm();
startWalkthrough();

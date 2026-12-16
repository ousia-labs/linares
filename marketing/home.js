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
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches) return;

  const root = document.documentElement;
  const panels = [document.querySelector(".film-wrap"), ...document.querySelectorAll("main [data-panel]")];
  const events = new AbortController();
  const options = {passive: true, signal: events.signal};
  const breakpoint = .4;
  let current = 0;
  let advanceFrame = 0;
  let advancing = 0;
  let pendingScroll = 0;
  let touchStartY = 0;
  let lastWheel = -Infinity;
  let lastDelta = 0;

  root.classList.add("guided-scroll");
  for (const panel of panels.slice(1)) panel.classList.add("awaiting-reveal");

  // A tall panel has two resting positions. Read to the far edge before
  // starting a fade, and enter the adjacent panel at its nearest edge.
  function edge(index, direction) {
    if (direction < 0) return index === 0 ? 0 : panels[index].offsetTop;
    return index === panels.length - 1
      ? root.scrollHeight - root.clientHeight
      : panels[index + 1].offsetTop - innerHeight;
  }

  function ease(progress) {
    const t = Math.max(0, Math.min(1, progress));
    return t * t * (3 - 2 * t);
  }

  function update() {
    const y = scrollY;
    const previous = current;
    // Keep the outgoing panel until we land, even if a gesture reverses.
    while (panels[current + 1] && y >= edge(current + 1, -1) - 1) current++;
    while (current > 0 && y <= edge(current - 1, 1) + 1) current--;

    const offset = y - Math.max(edge(current, -1), Math.min(y, edge(current, 1)));
    const progress = Math.abs(offset) / innerHeight;
    const entering = progress >= breakpoint ? current + Math.sign(offset) : -1;
    panels.forEach((panel, index) => {
      const visible = index === current || index === entering;
      const hidden = panel.classList.contains("awaiting-reveal");
      if (visible && hidden) {
        panel.classList.toggle("from-above", index < previous);
        panel.classList.replace("awaiting-reveal", "revealed");
      } else if (!visible && !hidden) {
        panel.classList.remove("revealed", "from-above");
        panel.classList.add("awaiting-reveal");
      }
      panel.style.opacity = index === current && progress ? String(1 - ease(progress / .65)) : "";
    });
  }

  function cancelAdvance() {
    cancelAnimationFrame(advanceFrame);
    advanceFrame = advancing = pendingScroll = lastDelta = 0;
  }

  function crossesBreakpoint(delta) {
    const direction = Math.sign(delta);
    return panels[current + direction] &&
      (scrollY + delta - edge(current, direction)) * direction >= innerHeight * breakpoint;
  }

  function advance(direction) {
    const start = scrollY;
    const near = edge(current, -direction);
    const far = edge(current, direction);
    let top = far;
    if ((near - start) * direction > 1) {
      // A reversal during a glide returns to the panel we just left.
      top = near;
    } else if ((far - start) * direction > 16) {
      top = start + direction * Math.min(Math.abs(far - start), innerHeight * .8);
    } else if (panels[current + direction]) {
      top = edge(current + direction, -direction);
    }
    if (Math.abs(top - start) < 1) return;
    advancing = direction;
    const started = performance.now();
    function move(now) {
      const t = (now - started) / 860;
      const position = start + (top - start) * ease(t);
      // A touch fling can already be ahead of the glide.
      const y = direction > 0 ? Math.min(top, Math.max(scrollY, position))
        : Math.max(top, Math.min(scrollY, position));
      scrollTo({top: y, behavior: "instant"});
      if (t < 1) {
        advanceFrame = requestAnimationFrame(move);
        return;
      }
      advanceFrame = advancing = 0;
      update();
      if (pendingScroll) {
        const delta = pendingScroll;
        pendingScroll = 0;
        if (crossesBreakpoint(delta)) advance(Math.sign(delta));
        else scrollBy({top: delta, behavior: "instant"});
      }
    }
    advanceFrame = requestAnimationFrame(move);
  }

  window.addEventListener("scroll", update, options);
  window.addEventListener("resize", update, options);
  window.addEventListener("touchstart", event => {
    cancelAdvance();
    touchStartY = event.touches[0].clientY;
    root.classList.add("touch-scroll");
  }, options);
  window.addEventListener("touchend", event => {
    if (event.touches.length || document.fullscreenElement) return;
    // A swipe can pass our breakpoint but fall short of the browser's halfway snap.
    const travel = touchStartY - event.changedTouches[0].clientY;
    const direction = Math.sign(travel);
    if (Math.abs(travel) >= innerHeight * breakpoint - 1 && panels[current + direction]
        && (scrollY - edge(current, direction)) * direction > innerHeight * .3) {
      root.classList.remove("touch-scroll");
      advance(direction);
    }
  }, options);
  window.addEventListener("click", event => {
    if (event.target.closest("a")) cancelAdvance();
  }, options);
  update();

  // Let the page move with the wheel until the gesture crosses the breakpoint.
  window.addEventListener("wheel", event => {
    if (event.ctrlKey || event.metaKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)
        || document.fullscreenElement || event.target.closest(".language-menu nav")) return;
    root.classList.remove("touch-scroll");
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    const delta = event.deltaY * unit;
    const direction = Math.sign(delta);
    // Keep a second swipe, but ignore the shrinking tail of the first one.
    const paused = event.timeStamp - lastWheel > 140 || delta * lastDelta < 0;
    if (advancing && direction !== advancing) {
      cancelAdvance();
      advance(direction);
    } else if (advancing) {
      if (pendingScroll || paused || Math.abs(delta) > Math.abs(lastDelta) * 2) {
        pendingScroll = direction * Math.min(innerHeight, Math.abs(pendingScroll + delta));
      }
    } else if (crossesBreakpoint(delta)) {
      advance(direction);
    } else if (paused || Math.abs(delta) >= Math.abs(lastDelta)) {
      lastDelta = 0;
      return;
    }
    event.preventDefault();
    lastWheel = event.timeStamp;
    lastDelta = delta;
  }, {passive: false, signal: events.signal});

  window.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || document.fullscreenElement
        || event.target.closest("input, button, summary, select, textarea, [contenteditable]")) return;
    if (["Home", "End"].includes(event.key)) return cancelAdvance();
    const direction = event.key === " " ? (event.shiftKey ? -1 : 1)
      : ["ArrowUp", "PageUp"].includes(event.key) ? -1
      : ["ArrowDown", "PageDown"].includes(event.key) ? 1 : 0;
    if (!direction) return;
    event.preventDefault();
    if (advancing && advancing !== direction) cancelAdvance();
    if (!advancing) advance(direction);
    else if (!event.repeat) pendingScroll = direction * innerHeight;
  }, {signal: events.signal});

  motion.addEventListener("change", () => {
    cancelAdvance();
    events.abort();
    root.classList.remove("guided-scroll", "touch-scroll");
    for (const panel of panels) {
      panel.classList.remove("awaiting-reveal", "revealed", "from-above");
      panel.style.opacity = "";
    }
  }, options);
}

startFilm();
startWalkthrough();

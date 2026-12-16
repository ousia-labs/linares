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

// Only sections the reader has reached can join the continuous layout.
function startWalkthrough() {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches) return;

  const root = document.documentElement;
  const film = document.querySelector(".film-wrap");
  const list = document.querySelector(".illustrated-steps");
  const panels = [...list.children, document.getElementById("faq"), document.getElementById("availability")];
  const events = new AbortController();
  const options = {passive: true, signal: events.signal};
  // The reader scrolls the first 40% of the screen before the next scene takes over.
  const breakpoint = .4;
  let reached = 0;
  let reviewing = false;
  let previousY = scrollY;
  let advanceFrame = 0;
  let pendingScroll = 0;
  let touchStartY = 0;
  let lastWheel = -Infinity;
  let lastDelta = 0;

  root.classList.add("first-pass");
  for (const panel of panels) panel.classList.add("awaiting-reveal");

  function destination(panel) {
    return Math.min(panel.offsetTop, root.scrollHeight - root.clientHeight);
  }

  function ease(progress) {
    const t = Math.max(0, Math.min(1, progress));
    return t * t * (3 - 2 * t);
  }

  function revealNext(entering) {
    const next = panels[reached];
    if (!next) return;
    next.classList.toggle("awaiting-reveal", !entering);
    next.classList.toggle("revealed", entering);
  }

  function cancelAdvance() {
    cancelAnimationFrame(advanceFrame);
    advanceFrame = 0;
    pendingScroll = 0;
    lastDelta = 0;
  }

  function review(delta = 0) {
    const advancing = advanceFrame !== 0;
    cancelAdvance();
    revealNext(false);
    if (!motion.matches) {
      const next = panels[reached];
      // Reverse a move in progress before it can count as a visit.
      if (next && scrollY > destination(next) - innerHeight + 1 && advancing) {
        scrollTo({top: destination(next) - innerHeight, behavior: "smooth"});
        lastWheel = -Infinity;
        return;
      }
      if (reviewing || !reached) return;
    }
    const finished = motion.matches || reached === panels.length;
    (panels[reached - 1] ?? film).style.opacity = "";
    const anchor = panels[reached - 1]?.querySelector("img, dl, .availability-brand");
    const top = anchor?.getBoundingClientRect().top;

    reviewing = !finished;
    root.classList.toggle("reviewing", reviewing);
    root.classList.toggle("first-pass", !finished);
    panels.forEach((panel, index) => {
      panel.classList.remove("revealed");
      panel.classList.toggle("visited", !finished && index < reached);
      panel.classList.toggle("awaiting-reveal", !finished && index >= reached);
    });

    // Keep the current illustration in place when the preceding gaps collapse.
    if (anchor) scrollBy({top: anchor.getBoundingClientRect().top - top + delta, behavior: "instant"});
    previousY = scrollY;
    lastWheel = -Infinity;
    if (finished) events.abort();
  }

  function canAdvance() {
    if (scrollY + innerHeight >= root.scrollHeight - 1) return false;
    return !reviewing || panels[reached - 1].getBoundingClientRect().bottom <= innerHeight;
  }

  function crossesBreakpoint(delta) {
    const next = panels[reached];
    return next && canAdvance() && destination(next) - scrollY - delta <= innerHeight * (1 - breakpoint);
  }

  function advance() {
    if (advanceFrame) return;
    const next = panels[reached];
    // Allow room to read a tall section before advancing to the next one.
    const remaining = next && !reviewing ? destination(next) - innerHeight - scrollY : 0;
    const top = remaining > 16 ? scrollY + Math.min(remaining, innerHeight * .8)
      : next ? destination(next) : root.scrollHeight - innerHeight;
    // Keep the outgoing section onscreen through the fade, even on a large wheel tick.
    const start = scrollY;
    const started = performance.now();
    function move(now) {
      const t = (now - started) / 860;
      const position = start + (top - start) * ease(t);
      // Momentum may have carried the page a little farther since the last frame.
      scrollTo({top: Math.min(top, Math.max(scrollY, position)), behavior: "instant"});
      advanceFrame = t < 1 ? requestAnimationFrame(move) : 0;
      if (!advanceFrame && pendingScroll) {
        // Land before applying a second gesture, so it starts from the new section.
        const delta = pendingScroll;
        pendingScroll = 0;
        update();
        if (crossesBreakpoint(delta)) advance();
        else scrollBy({top: delta, behavior: "instant"});
      }
    }
    advanceFrame = requestAnimationFrame(move);
  }

  function update() {
    const y = scrollY;
    const down = y > previousY;
    previousY = y;
    if (!reviewing && reached && y < destination(panels[reached - 1]) - 12) {
      review();
      return;
    }

    // Only count a section once the scroll has landed, not as it first peeks in.
    while (reached < panels.length && destination(panels[reached]) <= y + 2) {
      if (reviewing) {
        reviewing = false;
        root.classList.remove("reviewing");
      }
      (panels[reached - 1] ?? film).style.opacity = "";
      panels[reached++].classList.replace("awaiting-reveal", "revealed");
    }
    const next = panels[reached];
    if (!next) return;
    const distance = destination(next) - y;
    // Fade as the content moves up, finishing while it is still visible.
    // Using scroll distance also reverses the fade when a swipe turns around.
    const outgoing = panels[reached - 1] ?? film;
    const fade = ease((1 - distance / innerHeight) / .65);
    outgoing.style.opacity = fade && (!reviewing || advanceFrame) ? String(1 - fade) : "";
    if (down && distance <= innerHeight * (1 - breakpoint)) {
      revealNext(true);
      if (reviewing) advance();
    } else if (distance > innerHeight * (1 - breakpoint) + 12) {
      revealNext(false);
    }
  }

  window.addEventListener("scroll", update, options);
  window.addEventListener("resize", update, options);
  window.addEventListener("touchstart", event => {
    cancelAdvance();
    touchStartY = event.touches[0].clientY;
    root.classList.add("touch-scroll");
  }, options);
  window.addEventListener("touchend", event => {
    const next = panels[reached];
    if (!next || reviewing || event.touches.length || document.fullscreenElement) return;
    // A swipe can pass our breakpoint but fall short of the browser's halfway snap.
    const travel = touchStartY - event.changedTouches[0].clientY;
    if (travel >= innerHeight * breakpoint - 1 && destination(next) - scrollY < innerHeight * .7) {
      root.classList.remove("touch-scroll");
      advance();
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
    if (delta < 0) {
      lastWheel = -Infinity;
      if (advanceFrame ||
          (!reviewing && reached && scrollY <= destination(panels[reached - 1]) + 2)) {
        event.preventDefault();
        review(delta);
      }
      return;
    }
    // Remember a second swipe during the glide. After landing, only a shrinking
    // tail is momentum: a steady stream of wheel ticks must keep moving.
    const paused = event.timeStamp - lastWheel > 140;
    if (advanceFrame) {
      if (pendingScroll || paused || delta > lastDelta * 2) {
        pendingScroll = Math.min(innerHeight, pendingScroll + delta);
      }
    } else if (crossesBreakpoint(delta)) {
      advance();
    } else if (paused || delta >= lastDelta) {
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
    if (["ArrowUp", "PageUp", "Home"].includes(event.key) || (event.shiftKey && event.key === " ")) {
      review();
    } else if (["ArrowDown", "PageDown", " "].includes(event.key) && canAdvance()) {
      event.preventDefault();
      if (!advanceFrame) advance();
      else if (!event.repeat) pendingScroll = innerHeight;
    }
  }, {signal: events.signal});
  motion.addEventListener("change", () => review(), options);
}

startFilm();
startWalkthrough();

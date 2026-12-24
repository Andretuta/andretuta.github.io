(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const player = $("#monitor"), film = $("#film"), watch = $(".watch");
  const toggle = $("#toggle"), sound = $("#sound"), cc = $("#cc"), zoom = $("#zoom");
  const position = $(".soundtrack input"), clock = $("#elapsed"), deck = $(".deck");
  const chapters = $(".chapters"), strip = $(".chapters ol");
  const shots = [...strip.querySelectorAll("button[data-start]")];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const menu = $("#menu"), sections = $("#sections"), replay = $(".replay");
  menu.hidden = false;
  const closeMenu = () => menu.setAttribute("aria-expanded", "false");
  menu.addEventListener("click", () => {
    menu.setAttribute("aria-expanded", String(menu.getAttribute("aria-expanded") !== "true"));
  });
  document.addEventListener("click", event => { if (!menu.contains(event.target)) closeMenu(); });
  document.addEventListener("focusin", event => {
    if (event.target !== menu && !sections.contains(event.target)) closeMenu();
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || menu.getAttribute("aria-expanded") !== "true") return;
    closeMenu();
    menu.focus();
  });
  matchMedia("(max-width: 54rem)").addEventListener("change", closeMenu);
  // A visitor arriving from Settings should stay on the same section after switching languages.
  function translateLinks() {
    const section = ["#use-cases", "#foilrush", "#formats", "#notes", "#update"].includes(location.hash) ? location.hash : "";
    for (const link of document.querySelectorAll("a[hreflang]")) link.hash = section;
  }
  window.addEventListener("hashchange", translateLinks);
  translateLinks();
  const saver = navigator.connection?.saveData;
  const pad = n => "0:" + String(Math.floor(n)).padStart(2, "0");
  const label = (button, text) => {
    button.setAttribute("aria-label", text);
    button.title = text;
  };

  // A blob URL lets the native caption renderer work in a downloaded file:// copy, too.
  function attachCaptions(video, template) {
    const track = video.querySelector("track");
    const body = template.content.textContent.trim() + "\n";
    track.src = URL.createObjectURL(new Blob([body], { type: "text/vtt" }));
    return track;
  }
  const track = attachCaptions(film, $("#subtitles"));
  function captions() {
    cc.setAttribute("aria-pressed", String(track.track.mode === "showing"));
  }
  cc.addEventListener("click", () => {
    track.track.mode = track.track.mode === "showing" ? "hidden" : "showing";
    captions();
  });
  film.textTracks.addEventListener("change", captions);

  const loading = $(".loading"), failure = $("#monitor .failure"), retry = $("#retry");
  let selected, following = false, delay;
  function ready() {
    clearTimeout(delay);
    loading.hidden = true;
  }
  function buffering() {
    ready();
    delay = setTimeout(() => {
      if (failure.hidden && (film.seeking || (!film.paused && film.readyState < 3))) loading.hidden = false;
    }, 450);
  }
  for (const name of ["waiting", "seeking"]) film.addEventListener(name, buffering);
  for (const name of ["playing", "canplay", "pause", "ended"]) film.addEventListener(name, ready);
  film.addEventListener("seeked", () => { if (film.paused || film.readyState >= 3) ready(); });

  // Stay with the cut on a narrow screen, unless someone is browsing other scenes.
  let browsing = false;
  for (const name of ["pointerdown", "wheel", "keydown"])
    chapters.addEventListener(name, () => { browsing = true; }, { passive: true });
  function followShot(active) {
    if (!active || browsing || reduce.matches || strip.scrollWidth <= strip.clientWidth) return;
    if (strip.matches(":focus-visible, :has(:focus-visible)")) return;
    const margin = active.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    if (margin < -1 || margin + active.offsetWidth > strip.clientWidth + 1)
      strip.scrollBy({ left: margin, behavior: "smooth" });
  }
  function sync() {
    const time = film.currentTime;
    position.value = time;
    position.setAttribute("aria-valuetext", pad(time) + " / 0:52");
    position.parentElement.style.setProperty("--playhead", position.valueAsNumber / 52 * 100 + "%");
    clock.textContent = pad(time);
    const active = shots.findLast(item => +item.dataset.start <= time);
    if (selected === active) return;
    selected?.removeAttribute("aria-current");
    selected = active;
    active?.setAttribute("aria-current", "true");
    followShot(active);
  }
  function controls() {
    const playing = !film.paused && !film.ended;
    const audible = !film.muted && film.volume > 0;
    player.classList.toggle("playing", playing);
    player.classList.toggle("audible", audible);
    label(toggle, playing ? toggle.dataset.pause : toggle.dataset.play);
    label(sound, audible ? sound.dataset.mute : sound.dataset.unmute);
    watch.classList.toggle("is-playing", audible && playing);
    watch.querySelector("span").textContent =
      !audible || film.ended ? watch.dataset.play : playing ? watch.dataset.pause : watch.dataset.resume;
  }
  function showControls() {
    film.controls = false;
    player.classList.add("ready");
    failure.hidden = true;
    deck.hidden = watch.hidden = chapters.hidden = replay.hidden = false;
    arrows();
  }
  function fail() {
    const refocus = player.contains(document.activeElement) || document.activeElement === watch;
    ready();
    film.pause();
    following = false;
    failure.hidden = false;
    deck.hidden = chapters.hidden = watch.hidden = replay.hidden = true;
    player.classList.remove("ready");
    if (refocus) retry.focus({ preventScroll: true });
  }
  retry.addEventListener("click", () => {
    film.load();
    showControls();
    toggle.focus({ preventScroll: true });
    play();
  });
  // A deliberate pause wins over returning to this tab or scrolling up.
  function play() {
    film.play().catch(error => {
      if (error.name === "NotSupportedError") fail();
      else if (error.name !== "AbortError") { following = false; controls(); }
    });
  }
  function togglePlay() {
    following = false;
    if (film.paused) play();
    else film.pause();
  }
  function enableSound() {
    if (!film.volume) film.volume = 1;
    film.muted = false;
  }
  watch.addEventListener("click", () => {
    // The invitation starts the complete score. The speaker changes only the sound.
    if (film.muted || film.volume === 0 || film.ended) {
      following = false;
      film.currentTime = 0;
      enableSound();
      play();
    } else togglePlay();
  });
  sound.addEventListener("click", () => {
    if (film.muted || !film.volume) enableSound();
    else film.muted = true;
  });
  film.addEventListener("click", togglePlay);
  toggle.addEventListener("click", togglePlay);
  position.addEventListener("input", () => { film.currentTime = position.valueAsNumber; sync(); });
  film.addEventListener("timeupdate", sync);
  film.addEventListener("seeked", sync);
  film.addEventListener("error", fail);
  for (const event of ["play", "pause", "volumechange", "ended"]) film.addEventListener(event, controls);

  if (document.fullscreenEnabled && player.requestFullscreen) {
    zoom.addEventListener("click", async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await player.requestFullscreen();
      } catch { zoom.hidden = !document.fullscreenElement; }
    });
    document.addEventListener("fullscreenchange", () => {
      label(zoom, document.fullscreenElement ? zoom.dataset.shrink : zoom.dataset.expand);
    });
  } else if (film.webkitEnterFullscreen) {
    zoom.addEventListener("click", () => {
      if (film.readyState) film.webkitEnterFullscreen();
      else {
        film.addEventListener("loadedmetadata", () => film.webkitEnterFullscreen(), { once: true });
        play();
      }
    });
  } else zoom.hidden = true;
  player.addEventListener("keydown", event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key.toLowerCase() === "m" && !event.repeat) sound.click();
    if (event.key === " " && !event.target.closest("button")) {
      event.preventDefault();
      if (!event.repeat) togglePlay();
    }
  });

  function arrows() {
    $("#prev").disabled = strip.scrollLeft <= 1;
    $("#next").disabled = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1;
  }
  function cue(start) {
    following = false;
    browsing = false;
    film.currentTime = start;
    sync();
    play();
    const bounds = player.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > innerHeight)
      player.scrollIntoView({ block: "center", behavior: reduce.matches ? "instant" : "smooth" });
  }
  for (const shot of shots) shot.addEventListener("click", () => cue(Number(shot.dataset.start)));
  replay.addEventListener("click", () => {
    player.focus({ preventScroll: true });
    cue(Number(shots.at(-1).dataset.start));
  });
  for (const [id, direction] of [["#prev", -1], ["#next", 1]]) {
    $(id).addEventListener("click", () => {
      // Keep one scene in view as a landmark when paging with the arrows.
      const stride = shots[1].getBoundingClientRect().x - shots[0].getBoundingClientRect().x;
      const delta = stride * Math.max(1, Math.floor(strip.clientWidth / stride) - 1);
      strip.scrollBy({ left: delta * direction, behavior: reduce.matches ? "instant" : "smooth" });
    });
  }
  strip.addEventListener("scroll", arrows, { passive: true });
  window.addEventListener("resize", arrows);

  // The case study loads on request. Native controls remain available on phones and without JS.
  function setupTrailer(trailer) {
    const roll = $(".roll"), links = $(".race-cuts"), error = $(".race-player .failure");
    const cuts = [...links.querySelectorAll("[data-cut]")];
    const retryTrailer = error.querySelector("button");
    attachCaptions(trailer, $("#race-subtitles"));
    function highlight() {
      const current = trailer.ended ? null : cuts.findLast(cut => Number(cut.dataset.cut) <= trailer.currentTime);
      for (const cut of cuts) {
        if (cut === current) cut.setAttribute("aria-current", "true");
        else cut.removeAttribute("aria-current");
      }
    }
    function unavailable() {
      const focus = document.activeElement === trailer || document.activeElement === roll;
      roll.hidden = links.hidden = true;
      error.hidden = false;
      trailer.controls = false;
      if (focus) retryTrailer.focus({ preventScroll: true });
    }
    function playTrailer(start, focus) {
      following = false;
      film.pause();
      if (trailer.error) trailer.load();
      error.hidden = roll.hidden = true;
      links.hidden = false;
      trailer.controls = true;
      if (focus) trailer.focus({ preventScroll: true });
      trailer.currentTime = start;
      trailer.play().catch(reason => {
        if (reason.name !== "AbortError") unavailable();
      });
      const box = trailer.getBoundingClientRect();
      if (box.top < 0 || box.bottom > innerHeight)
        trailer.scrollIntoView({ block: "center", behavior: reduce.matches ? "instant" : "smooth" });
    }
    roll.addEventListener("click", () => playTrailer(0, true));
    retryTrailer.addEventListener("click", () => playTrailer(0, true));
    for (const cut of cuts) cut.addEventListener("click", () => playTrailer(Number(cut.dataset.cut), false));
    trailer.addEventListener("error", unavailable);
    trailer.addEventListener("timeupdate", highlight);
    trailer.addEventListener("ended", highlight);
    trailer.addEventListener("play", () => {
      if (trailer.paused) return;
      following = false;
      film.pause();
      roll.hidden = true;
      trailer.controls = true;
    });
    film.addEventListener("play", () => { if (!film.paused) trailer.pause(); });
    document.addEventListener("visibilitychange", () => { if (document.hidden) trailer.pause(); });
    new IntersectionObserver(entries => {
      if (!entries.at(-1).isIntersecting && !document.fullscreenElement) trailer.pause();
    }).observe(trailer);
    trailer.controls = false;
    if (trailer.error) unavailable();
    else roll.hidden = links.hidden = false;
  }
  const trailer = $("#trailer");
  if (trailer) setupTrailer(trailer);

  // Enhance only after the handlers are ready. The HTML works with native controls on its own.
  controls();
  sync();
  captions();
  if (film.error) fail();
  else showControls();
  let visible = false;
  following = !reduce.matches && !saver && !film.error;
  function visibility() {
    if (document.hidden || !visible) {
      if (!film.paused) { following = true; film.pause(); }
    } else if (following) {
      following = false;
      play();
    }
  }
  document.addEventListener("visibilitychange", visibility);
  reduce.addEventListener("change", () => {
    if (reduce.matches) { following = false; film.pause(); }
  });
  // A busy page can deliver "left" and "came back" together, oldest first.
  const observer = new IntersectionObserver(entries => {
    visible = entries.at(-1).isIntersecting;
    visibility();
  });
  // Let the browser position inbound release-note anchors before starting the preview.
  if (location.hash && document.readyState !== "complete") {
    window.addEventListener("load", () => requestAnimationFrame(() => observer.observe(player)), { once: true });
  } else observer.observe(player);
  // Loop the silent preview. Leave a deliberately played soundtrack at the end.
  film.addEventListener("ended", () => {
    if (film.muted && visible && !document.hidden && !reduce.matches && !saver) play();
  });
})();

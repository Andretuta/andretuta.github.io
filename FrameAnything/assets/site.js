// Both pages load this first: menu, language links, copy buttons and the previews that play by themselves.
const previews = (() => {
  "use strict";
  const all = selector => [...document.querySelectorAll(selector)];
  const menu = document.getElementById("menu"), sections = document.getElementById("sections");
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

  // Section, category and style ids are the same in both languages, so a visitor keeps their place.
  function translateLinks() {
    const place = location.hash.slice(1);
    for (const link of all("a[hreflang]")) link.hash = place && document.getElementById(place) ? place : "";
  }
  window.addEventListener("hashchange", translateLinks);
  document.addEventListener("click", translateLinks, true);
  translateLinks();

  const said = document.getElementById("said");
  async function copy(button) {
    const ask = button.parentElement.querySelector(".ask"), text = button.querySelector("span");
    const before = text.textContent;
    getSelection().selectAllChildren(ask);
    // Without permission, the request stays selected for Ctrl+C.
    const done = await navigator.clipboard?.writeText(ask.textContent).then(() => true, () => false);
    if (!done && !document.execCommand("copy")) return;
    getSelection().removeAllRanges();
    if (button.classList.contains("done")) return;
    said.textContent = text.textContent = document.body.dataset.copied;
    button.classList.add("done");
    setTimeout(() => {
      said.textContent = "";
      text.textContent = before;
      button.classList.remove("done");
    }, 2000);
  }
  for (const button of all(".copy")) {
    button.hidden = false;
    button.addEventListener("click", () => copy(button));
  }

  // One preview plays at a time. Its still stays underneath until the first frame is ready.
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = reduce.matches || !!navigator.connection?.saveData;
  let live, video, timer;
  function stop() {
    if (!live) return;
    live.classList.remove("live");
    video.removeAttribute("src");
    video.load();
    video.remove();
    live = video = null;
  }
  function play(host) {
    if (paused || document.hidden) return stop();
    if (live !== host) {
      stop();
      const still = host.querySelector("img");
      live = host;
      video = document.createElement("video");
      video.muted = video.loop = video.playsInline = true;
      video.tabIndex = -1;
      video.setAttribute("aria-hidden", "true");
      video.src = still.src.replace(/\.webp$/, ".mp4");
      video.addEventListener("playing", ({ target }) => target.parentElement?.classList.add("live"), { once: true });
      still.after(video);
    }
    video.play().catch(() => {});
    return video;
  }

  // A reel brings one of its items forward and moves on by itself. Radios need no help: CSS shows the chosen one.
  function wall(element) {
    const grid = element.querySelector(".wall"), caption = element.querySelector(".caption"), label = caption.firstElementChild;
    const cells = [...grid.children], step = element.querySelector(".step");
    const hosts = cells.filter(cell => cell.dataset.stop).sort((a, b) => a.dataset.stop - b.dataset.stop);
    let typing;
    step.hidden = false;
    step.addEventListener("click", () => pick(reel, (reel.at + 1) % hosts.length));
    hosts.forEach((host, i) => host.addEventListener("click", () => pick(reel, i)));
    const reel = { element, hosts, guard: element.querySelector(".finder-bar"), show(host) {
      if (host.classList.contains("on")) return;
      grid.querySelector(".on").classList.remove("on");
      host.classList.add("on");
      const place = cells.indexOf(host), name = host.dataset.name;
      grid.style.setProperty("--column", place % 7);
      grid.style.setProperty("--row", Math.floor(place / 7));
      caption.hash = host.dataset.key;
      caption.setAttribute("aria-label", name);
      clearInterval(typing);
      let letters = reduce.matches ? name.length : 0;
      label.textContent = name.slice(0, letters);
      typing = setInterval(() => {
        label.textContent = name.slice(0, ++letters);
        if (letters >= name.length) clearInterval(typing);
      }, 32);
    } };
    return reel;
  }
  function mosaic(element) {
    const hosts = [...element.querySelectorAll("a")], marker = document.createElement("li");
    marker.className = "marker";
    marker.ariaHidden = "true";
    element.querySelector("ul").append(marker);
    let current = hosts[0];
    function show(host) {
      const tile = host.parentElement;
      current.classList.remove("on");
      current = host;
      host.classList.add("on");
      for (const [name, value] of [["left", tile.offsetLeft], ["top", tile.offsetTop], ["width", tile.offsetWidth], ["height", tile.offsetHeight]])
        marker.style[name] = value + "px";
    }
    new ResizeObserver(() => show(current)).observe(element);
    const reel = { element, hosts, show, seen: host => {
      const { top, height } = host.getBoundingClientRect(), middle = top + height / 2;
      return middle > 80 && middle < innerHeight;
    } };
    hosts.forEach((host, i) => {
      host.addEventListener("pointerenter", () => pick(reel, i));
      host.addEventListener("focus", () => pick(reel, i));
    });
    return reel;
  }
  function choice(element) {
    const radios = [...element.querySelectorAll("input")];
    const reel = { element, hosts: radios.map(radio => radio.parentElement.nextElementSibling), show(host) {
      radios[reel.hosts.indexOf(host)].checked = true;
      reel.progress(0);
    }, progress(done) { radios[reel.at].parentElement.style.setProperty("--done", done); } };
    radios.forEach((radio, i) => radio.addEventListener("change", () => pick(reel, i)));
    return reel;
  }
  const reels = all("[data-reel]").map(element =>
    Object.assign({ wall, mosaic, choice }[element.dataset.reel](element), { at: 0, height: 0, time: Number(element.dataset.time) }));

  function pick(reel, i) {
    reel.at = i;
    reel.show(reel.hosts[i]);
    run();
    // With nothing playing there is no time to show, so the line only marks the choice.
    if (!live) reel.progress?.(1);
  }
  // Pointing at a reel, or reaching it by keyboard, holds the current item.
  function advance(reel) {
    const { hosts, seen = () => true } = reel;
    if (!(reel.guard ?? reel.element).matches(":hover, :focus-within")) {
      const ahead = hosts.map((_, i) => (reel.at + 1 + i) % hosts.length).find(i => seen(hosts[i]));
      if (ahead !== undefined) return pick(reel, ahead);
    }
    run();
  }
  function run() {
    clearTimeout(timer);
    // A film someone is watching, or the largest reel on the screen, has the turn.
    const busy = all("video").some(item => item !== video && !item.paused);
    const reel = reels.filter(item => item.height > 120).sort((a, b) => b.height - a.height)[0];
    if (busy || !reel) return stop();
    if (reel.seen && !reel.seen(reel.hosts[reel.at])) {
      reel.at = Math.max(0, reel.hosts.findIndex(reel.seen));
      reel.show(reel.hosts[reel.at]);
    }
    const shot = play(reel.hosts[reel.at]);
    if (!shot) return;
    if (reel.time) timer = setTimeout(advance, reel.time, reel);
    else {
      shot.loop = false;
      shot.ontimeupdate = () => reel.progress(shot.currentTime / shot.duration || 0);
      shot.onended = () => advance(reel);
    }
  }
  const watcher = new IntersectionObserver(entries => {
    for (const entry of entries) reels.find(reel => reel.element === entry.target).height = entry.intersectionRect.height;
    run();
  }, { threshold: [0, .15, .3, .45, .6, .75, .9, 1], rootMargin: "-72px 0px 0px" });

  const switches = all(".hush");
  function setPaused(value) {
    paused = value;
    for (const button of switches) {
      button.hidden = false;
      button.classList.toggle("off", paused);
      button.title = button.querySelector("span").textContent = button.dataset[paused ? "play" : "pause"];
    }
    if (paused) stop();
    document.dispatchEvent(new Event("previews"));
  }
  for (const button of switches) button.addEventListener("click", () => { setPaused(!paused); run(); });
  reduce.addEventListener("change", () => setPaused(reduce.matches));
  setPaused(paused);
  // The page comes first. Previews start only after everything on the first screen has loaded.
  function start() {
    for (const reel of reels) watcher.observe(reel.element);
    document.addEventListener("visibilitychange", run);
    for (const name of ["play", "pause"]) document.addEventListener(name, event => { if (event.target !== video) run(); }, true);
  }
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
  return { play, stop, get paused() { return paused; } };
})();

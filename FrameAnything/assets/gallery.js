(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const shelf = $("#all"), search = $("#search"), count = $("#count"), nothing = $("#nothing"), dialog = $("#detail");
  const groups = [...shelf.querySelectorAll(".area")], cards = [...shelf.querySelectorAll(".cards > li")];
  const links = [...document.querySelectorAll(".filters nav a")];
  const plain = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const words = new Map(cards.map(card => [card, plain([card.id, card.textContent,
    card.closest(".area").querySelector("h2").firstChild.textContent].join(" "))]));
  let area = "", current;

  // Search looks inside the chosen category. Without results there, it says so and offers a way out.
  function filter() {
    const terms = plain(search.value).split(/\s+/).filter(Boolean);
    let total = 0;
    for (const group of groups) {
      let found = 0;
      for (const card of group.querySelectorAll(".cards > li")) {
        card.hidden = !!area && group.id !== area || !terms.every(term => words.get(card).includes(term));
        found += !card.hidden;
      }
      group.hidden = !found;
      group.querySelector("h2 sup").textContent = found;
      total += found;
    }
    for (const link of links) {
      const chosen = link.hash === "#" + (area || "all");
      // On a phone the categories are a strip, and it follows the choice.
      if (chosen && !link.ariaCurrent) link.scrollIntoView({ block: "nearest", inline: "center" });
      link.ariaCurrent = chosen ? "true" : null;
    }
    count.textContent = count.dataset[total === 1 ? "one" : "many"].replace("{count}", total);
    nothing.hidden = total > 0;
    const title = nothing.querySelector("h2");
    title.textContent = title.dataset.text.replace("{q}", () => search.value.trim());
  }

  const film = dialog.querySelector("video");
  function show(card) {
    const link = card.querySelector("a"), credit = card.querySelector("small a"), still = card.querySelector("img");
    current = card;
    previews.stop();
    dialog.classList.toggle("tall", card.classList.contains("tall"));
    film.poster = still.src;
    film.src = link.href;
    $("#detail-name").textContent = link.textContent;
    $("#detail-area").textContent = card.closest(".area").querySelector("h2").firstChild.textContent;
    $("#detail-about").textContent = card.querySelector("p").textContent;
    $("#detail-credit").textContent = credit.textContent;
    $("#detail-guide").href = credit.href;
    $("#detail-ask").textContent = card.dataset.request;
    $("#detail-colors").replaceChildren(...card.dataset.colors.split(" ").filter(Boolean).map(color => {
      const swatch = document.createElement("li");
      swatch.style.backgroundColor = color;
      return swatch;
    }));
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    if (!previews.paused) film.play().catch(() => {});
  }
  // The address keeps the open style or category, so either one can be shared.
  function route() {
    const place = document.getElementById(location.hash.slice(1));
    if (cards.includes(place)) {
      if (place.hidden) { area = search.value = ""; filter(); }
      return show(place);
    }
    dialog.close();
    if (place && place !== shelf && !groups.includes(place)) return;
    const chosen = place && place !== shelf ? place.id : "";
    if (chosen === area && place !== shelf) return;
    area = chosen;
    filter();
    shelf.scrollIntoView();
  }
  const address = hash => location.pathname + location.search + hash;
  dialog.addEventListener("close", () => {
    film.pause();
    film.removeAttribute("src");
    film.load();
    if (cards.some(card => "#" + card.id === location.hash)) history.replaceState(null, "", address(area && "#" + area));
    current?.querySelector("a").focus({ preventScroll: true });
    current?.scrollIntoView({ block: "nearest" });
  });
  dialog.addEventListener("click", event => {
    if (event.target === dialog || event.target.closest("[data-close]")) return dialog.close();
    const go = Number(event.target.closest("[data-go]")?.dataset.go);
    if (go) move(go);
  });
  dialog.addEventListener("keydown", event => {
    const go = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (go && event.target !== film) move(go);
  });
  function move(step) {
    const visible = cards.filter(card => !card.hidden);
    const card = visible[(visible.indexOf(current) + step + visible.length) % visible.length];
    history.replaceState(null, "", "#" + card.id);
    show(card);
  }
  shelf.addEventListener("click", event => {
    const link = event.target.closest(".cards a");
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    history.pushState(null, "", "#" + link.closest("li").id);
    show(link.closest("li"));
  });
  window.addEventListener("hashchange", route);
  search.addEventListener("input", filter);
  nothing.querySelector("button").addEventListener("click", () => {
    search.value = area = "";
    history.replaceState(null, "", address(""));
    filter();
    search.focus();
  });

  // With a mouse or keyboard the preview follows the pointer or the focus. On a touch screen, the card
  // nearest to the middle plays.
  const hosts = cards.map(card => card.querySelector("a"));
  let waiting;
  function near() {
    clearTimeout(waiting);
    waiting = setTimeout(() => {
      if (dialog.open) return;
      const middle = innerHeight / 2 + 60;
      const [best] = hosts.filter(host => host.offsetParent).map(host => ({ host, box: host.getBoundingClientRect() }))
        .filter(({ box }) => box.bottom > 160 && box.top < innerHeight)
        .sort((a, b) => Math.abs((a.box.top + a.box.bottom) / 2 - middle) - Math.abs((b.box.top + b.box.bottom) / 2 - middle));
      if (best) previews.play(best.host);
      else previews.stop();
    }, 180);
  }
  if (matchMedia("(hover: hover)").matches) {
    for (const host of hosts) {
      host.addEventListener("pointerenter", () => { waiting = setTimeout(() => previews.play(host), 90); });
      host.addEventListener("pointerleave", () => { clearTimeout(waiting); previews.stop(); });
      host.addEventListener("focus", () => { if (host.matches(":focus-visible")) previews.play(host); });
      host.addEventListener("blur", previews.stop);
    }
  } else {
    for (const name of ["scroll", "resize", "load"]) window.addEventListener(name, near, { passive: true });
    for (const name of ["previews", "visibilitychange"]) document.addEventListener(name, near);
    dialog.addEventListener("close", near);
  }

  search.closest("label").hidden = count.hidden = false;
  filter();
  if (location.hash) route();
})();

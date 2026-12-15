import { sb } from "./config.js";
import { initAdmin } from "./admin.js";

const $ = (id) => document.getElementById(id);
const h = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const pad = (n) => "#" + String(n).padStart(3, "0");
const eur = (n) => Number(n).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = { settings: null, prizes: [], people: [], winner: null, loaded: false };
const sigs = {};
let autoTried = false;

const admin = initAdmin({ state, h, pad, eur, reload: load });

// ---------- Rendu ----------
const changed = (key, value) => {
  const s = JSON.stringify(value);
  if (sigs[key] === s) return false;
  sigs[key] = s;
  return true;
};
const stagger = (container) => {
  [...container.children].forEach((el, i) => {
    el.classList.add("stagger");
    el.style.setProperty("--i", Math.min(i, 14));
  });
};

function renderHero() {
  const s = state.settings;
  $("raffleTitle").textContent = s.title;
  document.title = s.title;
  const d = new Date(s.draw_at);
  const t = $("drawDate");
  t.textContent = d.toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" });
  t.dateTime = d.toISOString();
  $("ticketPrice").textContent = eur(s.ticket_price);
  const tag = $("statusTag");
  tag.textContent = state.winner ? "Tirage · Terminé" : "Tirage · En cours";
  tag.dataset.state = state.winner ? "done" : "live";
}

function renderPrizes() {
  const list = $("prizeList");
  if (!changed("prizes", state.prizes)) return;
  if (!state.prizes.length) {
    list.replaceChildren(h("li", "prizes__empty", "Les lots seront annoncés bientôt."));
    return;
  }
  list.replaceChildren(...state.prizes.map((p) => {
    const li = h("li");
    li.append(h("span", "prizes__name", p.name));
    if (p.description) li.append(h("span", "prizes__desc", p.description));
    return li;
  }));
  stagger(list);
}

function renderTickets() {
  const max = state.settings.max_tickets;
  const used = state.people.reduce((m, p) => Math.max(m, p.ticket_start + p.tickets - 1), 0);
  const sold = state.people.reduce((s, p) => s + p.tickets, 0);
  const left = Math.max(0, max - used);
  const ratio = max ? Math.min(1, used / max) : 0;
  $("ticketsLeft").textContent = left;
  $("ticketsMax").textContent = max;
  $("ticketsSold").textContent = sold;
  $("gaugePct").textContent = Math.round(ratio * 100);
  $("gaugeTrack").setAttribute("aria-valuenow", Math.round(ratio * 100));
  requestAnimationFrame(() => { $("gaugeFill").style.transform = `scaleX(${ratio})`; });
}

function renderPeople() {
  const list = $("peopleList");
  const key = [state.people, state.winner && state.winner.ticket_number];
  if (!changed("people", key)) return;
  if (!state.people.length) {
    list.replaceChildren(h("li", "people__empty", "Aucun participant pour l’instant."));
    return;
  }
  const w = state.winner && state.winner.ticket_number;
  list.replaceChildren(...state.people.map((p) => {
    const end = p.ticket_start + p.tickets - 1;
    const li = h("li");
    if (w && w >= p.ticket_start && w <= end) li.classList.add("is-winner");
    const range = p.tickets > 1 ? `${pad(p.ticket_start)}–${pad(end)}` : pad(p.ticket_start);
    li.append(h("span", "people__ticket", range), h("span", "people__name", `${p.first_name} ${p.last_initial}`));
    return li;
  }));
  stagger(list);
}

function renderResult() {
  const box = $("result");
  const w = state.winner;
  box.dataset.state = w ? "done" : "pending";
  box.querySelector(".result__pending").hidden = !!w;
  box.querySelector(".result__winner").hidden = !w;
  if (w) {
    $("winTicket").textContent = pad(w.ticket_number);
    $("winName").textContent = `${w.first_name} ${w.last_initial}`;
  }
}

function renderAll() {
  renderHero();
  renderPrizes();
  renderTickets();
  renderPeople();
  renderResult();
  tick();
}

// ---------- Chargement et temps réel ----------
async function load() {
  try {
    const [s, p, pp, w] = await Promise.all([
      sb.from("raffle_settings").select("*").eq("id", 1).single(),
      sb.from("prizes").select("*").order("position").order("id"),
      sb.from("participants_public").select("*"),
      sb.from("winner_public").select("*").order("drawn_at", { ascending: false }).limit(1),
    ]);
    if (s.error) throw s.error;
    const prevWinner = state.winner;
    const prevDraw = state.settings && state.settings.draw_at;
    state.settings = s.data;
    state.prizes = p.data || [];
    state.people = pp.data || [];
    state.winner = (w.data && w.data[0]) || null;
    if (prevDraw && prevDraw !== s.data.draw_at) autoTried = false;
    renderAll();
    if (state.winner && !prevWinner && state.loaded) playDraw(state.winner);
    state.loaded = true;
    admin.onData();
  } catch (e) {
    console.error("Chargement impossible :", e);
  }
}

["raffle_settings", "prizes", "winners"].reduce(
  (ch, table) => ch.on("postgres_changes", { event: "*", schema: "public", table }, load),
  sb.channel("raffle")
).subscribe();

setInterval(load, 10000); // la table participants n'est pas publique : on rafraîchit les vues
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });

// ---------- Compte à rebours ----------
const cells = {};
document.querySelectorAll("[data-unit]").forEach((el) => { cells[el.dataset.unit] = el; });

function setCell(el, value) {
  const t = String(value).padStart(2, "0");
  if (el.textContent === t) return;
  el.textContent = t;
  el.classList.remove("tick");
  void el.offsetWidth;
  el.classList.add("tick");
}

function tick() {
  if (!state.settings) return;
  const diff = Math.max(0, Math.floor((new Date(state.settings.draw_at) - Date.now()) / 1000));
  setCell(cells.d, Math.floor(diff / 86400));
  setCell(cells.h, Math.floor((diff % 86400) / 3600));
  setCell(cells.m, Math.floor((diff % 3600) / 60));
  setCell(cells.s, diff % 60);
  // Tirage automatique : uniquement si l'organisateur est connecté sur cette page
  if (diff === 0 && !state.winner && !autoTried && state.people.length && admin.isAdmin()) {
    autoTried = true;
    admin.draw({ auto: true }).catch((e) => console.error(e));
  }
}
setInterval(tick, 1000);

// ---------- Animation du tirage ----------
async function playDraw(w) {
  const stage = $("stage");
  const reel = $("stageReel");
  const close = $("stageClose");
  stage.classList.remove("is-final");
  close.hidden = true;
  $("stageLabel").textContent = "Tirage en cours";
  $("stageSub").textContent = "";
  stage.hidden = false;

  const pool = state.people.length ? state.people : [w];
  const names = [];
  for (let i = 0; i < 45; i++) {
    const p = pool[Math.floor(Math.random() * pool.length)];
    names.push(`${p.first_name} ${p.last_initial}`);
  }
  names.push(`${w.first_name} ${w.last_initial}`);
  reel.replaceChildren(...names.map((n) => h("div", "stage__item", n)));

  const itemH = reel.firstElementChild.offsetHeight;
  const dist = itemH * (names.length - 1);
  const max = state.settings ? state.settings.max_tickets : 50;
  const flicker = setInterval(() => {
    $("stageSub").textContent = "Ticket " + pad(Math.floor(Math.random() * max) + 1);
  }, 90);

  const anim = reel.animate(
    [{ transform: "translateY(0)" }, { transform: `translateY(-${dist}px)` }],
    { duration: reduceMotion ? 1 : 6500, easing: "cubic-bezier(.12,.8,.12,1)", fill: "forwards" }
  );
  await anim.finished;
  clearInterval(flicker);
  stage.classList.add("is-final");
  $("stageLabel").textContent = "Gagnant";
  $("stageSub").textContent = "Ticket " + pad(w.ticket_number);
  close.hidden = false;
  close.focus();
}
$("stageClose").addEventListener("click", () => {
  $("stage").hidden = true;
  $("result").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
});

// ---------- Progression de lecture ----------
const bar = $("progressBar");
const label = $("progressLabel");
let ticking = false;
function updateProgress() {
  const max = document.documentElement.scrollHeight - innerHeight;
  const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
  bar.style.transform = `scaleX(${p})`;
  label.textContent = Math.round(p * 100) + "%";
  ticking = false;
}
addEventListener("scroll", () => {
  if (!ticking) { ticking = true; requestAnimationFrame(updateProgress); }
}, { passive: true });
addEventListener("resize", updateProgress);
updateProgress();

// ---------- Apparition au défilement ----------
const io = new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
  });
}, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

load();

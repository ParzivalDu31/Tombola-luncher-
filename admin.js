import { sb } from "./config.js";

const $ = (id) => document.getElementById(id);

// Entier aléatoire uniforme dans [0, n[ via crypto.getRandomValues (rejection sampling, sans biais)
function randomInt(n) {
  const buf = new Uint32Array(1);
  const limit = Math.floor(2 ** 32 / n) * n;
  do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
  return buf[0] % n;
}

const toLocalInput = (iso) => {
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

export function initAdmin({ state, h, pad, eur, reload }) {
  const dlg = $("adminDialog");
  const loginForm = $("loginForm");
  const dash = $("dash");
  let isAdmin = false;
  let people = [];

  const msg = (el, text, ok = false) => {
    el.textContent = text || "";
    el.classList.toggle("ok", ok);
  };
  const errText = (e) => (e && e.message) || "Erreur inattendue.";

  // ---------- Ouverture / fermeture ----------
  $("openAdmin").addEventListener("click", async () => {
    dlg.showModal();
    await refreshAuth();
  });
  $("adminClose").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  // ---------- Authentification ----------
  async function refreshAuth() {
    const { data } = await sb.auth.getSession();
    isAdmin = false;
    if (data.session) {
      const r = await sb.rpc("raffle_is_admin");
      isAdmin = r.data === true;
      if (!isAdmin) await sb.auth.signOut();
    }
    loginForm.hidden = isAdmin;
    dash.hidden = !isAdmin;
    if (isAdmin) {
      await loadAdmin();
      fillSettings();
    }
    return isAdmin;
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const out = $("loginMsg");
    msg(out, "Connexion…");
    const { error } = await sb.auth.signInWithPassword({
      email: $("loginEmail").value.trim(),
      password: $("loginPass").value,
    });
    if (error) return msg(out, "Email ou code d’accès incorrect.");
    const ok = await refreshAuth();
    msg(out, ok ? "" : "Ce compte n’a pas accès à l’espace organisateur.");
    if (ok) $("loginPass").value = "";
  });

  $("logoutBtn").addEventListener("click", async () => {
    await sb.auth.signOut();
    isAdmin = false;
    dash.hidden = true;
    loginForm.hidden = false;
  });

  // ---------- Chargement et rendu ----------
  async function loadAdmin() {
    const { data, error } = await sb.from("participants").select("*").order("ticket_start");
    if (error) return;
    people = data || [];
    renderAdmin();
  }

  function renderAdmin() {
    const price = Number(state.settings?.ticket_price ?? 1);
    const tickets = people.reduce((s, p) => s + p.tickets, 0);
    $("cashTotal").textContent = (tickets * price).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    $("cashTickets").textContent = tickets;
    $("cashPeople").textContent = people.length;

    const pl = $("adminPeople");
    pl.replaceChildren(...people.map((p) => {
      const li = h("li");
      const box = h("div", null, `${p.first_name} ${p.last_name}`);
      const range = p.tickets > 1 ? `${pad(p.ticket_start)}–${pad(p.ticket_start + p.tickets - 1)}` : pad(p.ticket_start);
      box.append(h("small", null, `${range} · ${p.tickets} ticket${p.tickets > 1 ? "s" : ""} · ${eur(p.tickets * price)}${p.phone ? " · " + p.phone : ""}`));
      const del = h("button", "link", "Supprimer");
      del.type = "button";
      del.addEventListener("click", async () => {
        if (!confirm(`Supprimer ${p.first_name} ${p.last_name} ?`)) return;
        const { error } = await sb.from("participants").delete().eq("id", p.id);
        if (error) return alert(errText(error));
        await reload();
      });
      li.append(box, del);
      return li;
    }));
    if (!people.length) pl.replaceChildren(h("li", null, "Aucun participant."));

    const pr = $("adminPrizes");
    pr.replaceChildren(...state.prizes.map((z) => {
      const li = h("li");
      const box = h("div", null, z.name);
      if (z.description) box.append(h("small", null, z.description));
      const del = h("button", "link", "Supprimer");
      del.type = "button";
      del.addEventListener("click", async () => {
        const { error } = await sb.from("prizes").delete().eq("id", z.id);
        if (error) return alert(errText(error));
        await reload();
      });
      li.append(box, del);
      return li;
    }));
    if (!state.prizes.length) pr.replaceChildren(h("li", null, "Aucun lot."));

    const info = $("drawInfo");
    const btn = $("drawBtn");
    if (state.winner) {
      info.textContent = `Tirage effectué : ${state.winner.first_name} ${state.winner.last_initial} (ticket ${pad(state.winner.ticket_number)}).`;
      btn.disabled = true;
    } else if (!tickets) {
      info.textContent = "Ajoute au moins un participant pour lancer le tirage.";
      btn.disabled = true;
    } else {
      info.textContent = `${tickets} ticket${tickets > 1 ? "s" : ""} dans le tirage, une chance égale chacun.`;
      btn.disabled = false;
    }
  }

  function fillSettings() {
    const s = state.settings;
    if (!s) return;
    $("setTitle").value = s.title;
    $("setDraw").value = toLocalInput(s.draw_at);
    $("setMax").value = s.max_tickets;
  }

  // ---------- Ajout d'un participant ----------
  $("addForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const out = $("addMsg");
    const qty = parseInt($("addQty").value, 10);
    if (!(qty >= 1)) return msg(out, "Le nombre de tickets doit être au moins 1.");
    msg(out, "Enregistrement…");
    const { error } = await sb.from("participants").insert({
      first_name: $("addFirst").value.trim(),
      last_name: $("addLast").value.trim(),
      phone: $("addPhone").value.trim() || null,
      tickets: qty,
    });
    if (error) return msg(out, errText(error));
    $("addForm").reset();
    $("addQty").value = 1;
    msg(out, "Participant enregistré.", true);
    await reload();
    $("addFirst").focus();
  });

  // ---------- Réglages ----------
  $("settingsForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const out = $("setMsg");
    const max = parseInt($("setMax").value, 10);
    const used = people.reduce((m, p) => Math.max(m, p.ticket_start + p.tickets - 1), 0);
    if (max < used) return msg(out, `Impossible : ${used} tickets sont déjà attribués.`);
    const draw = new Date($("setDraw").value);
    if (isNaN(draw)) return msg(out, "Date de tirage invalide.");
    const { error } = await sb.from("raffle_settings").update({
      title: $("setTitle").value.trim(),
      draw_at: draw.toISOString(),
      max_tickets: max,
    }).eq("id", 1);
    if (error) return msg(out, errText(error));
    msg(out, "Réglages enregistrés.", true);
    await reload();
    fillSettings();
  });

  // ---------- Lots ----------
  $("prizeForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const { error } = await sb.from("prizes").insert({
      name: $("prizeName").value.trim(),
      description: $("prizeDesc").value.trim(),
      position: state.prizes.length + 1,
    });
    if (error) return alert(errText(error));
    $("prizeForm").reset();
    await reload();
  });

  // ---------- Tirage au sort (crypto.getRandomValues) ----------
  async function draw({ auto = false } = {}) {
    if (!isAdmin) throw new Error("Accès refusé.");
    const existing = await sb.from("winners").select("id", { count: "exact", head: true });
    if (existing.error) throw existing.error;
    if (existing.count > 0) return;

    const { data, error } = await sb.from("participants").select("id,tickets,ticket_start").order("ticket_start");
    if (error) throw error;
    if (!data.length) throw new Error("Aucun participant.");

    // Un numéro par ticket vendu : 3 tickets = 3 chances
    const numbers = [];
    const owners = [];
    for (const p of data) {
      for (let i = 0; i < p.tickets; i++) {
        numbers.push(p.ticket_start + i);
        owners.push(p.id);
      }
    }
    const k = randomInt(numbers.length);
    const ins = await sb.from("winners").insert({ participant_id: owners[k], ticket_number: numbers[k] });
    if (ins.error) throw ins.error;
    await reload();
  }

  $("drawBtn").addEventListener("click", async () => {
    if (!confirm("Lancer le tirage officiel ? Le résultat sera définitif et visible par tous.")) return;
    try {
      await draw();
      dlg.close();
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
    } catch (e) {
      $("drawInfo").textContent = errText(e);
    }
  });

  // ---------- Nouvelle tombola ----------
  $("resetBtn").addEventListener("click", async () => {
    if (!confirm("Supprimer tous les participants et le gagnant ? Cette action est définitive.")) return;
    const w = await sb.from("winners").delete().neq("id", 0);
    if (w.error) return alert(errText(w.error));
    const p = await sb.from("participants").delete().neq("id", 0);
    if (p.error) return alert(errText(p.error));
    await reload();
  });

  return {
    isAdmin: () => isAdmin,
    draw,
    onData: () => { if (isAdmin && dlg.open) loadAdmin(); },
  };
}

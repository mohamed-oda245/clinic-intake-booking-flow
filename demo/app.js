let S = newState(), who = "A";
const $ = id => document.getElementById(id);
function chipsFor() {
  const c = S.convs[who] || { step: null, draft: {} };
  if (c.step === "service") return ["1", "2", "3"];
  if (c.step === "slot") return c.draft.offer.map((t, i) => String(i + 1));
  if (c.step === "confirm") return ["yes", "no"];
  return ["How much?", "Opening hours?", "book", "My tooth hurts", "احجز"];
}
function statusOf(t) {
  const a = S.appts.find(x => x.slot === t && ["booked", "attended", "no_show"].includes(x.status));
  if (a) return { cls: a.pre ? "pre" : a.status, label: a.pre ? "booked (other)" : a.status.replace("_", "-") + " " + a.name, a };
  const h = S.holds.find(x => x.slot === t); if (h) return { cls: "held", label: "held " + h.name };
  return { cls: "free", label: "free" };
}
function render() {
  $("clock").textContent = fmt(S.now) + " (sample time)";
  const m = $("msgs"); m.innerHTML = "";
  S.chat.filter(c => c.who === who).forEach(c => { const d = document.createElement("div"); d.className = "m " + c.from; d.textContent = c.text; m.appendChild(d); });
  m.scrollTop = m.scrollHeight;
  const ch = $("chips"); ch.innerHTML = "";
  chipsFor().forEach(t => { const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.textContent = t; b.onclick = () => userSay(t === "How much?" ? "How much is a check-up?" : t === "Opening hours?" ? "What are your opening hours?" : t); ch.appendChild(b); });
  const st = stats(S); $("stats").textContent = ""; [["Booked", st.booked], ["Attended", st.attended], ["No-shows", st.noShows], ["Cancelled", st.cancelled], ["Reminders prepared", st.reminders]].forEach(([k, v]) => { const sp = document.createElement("span"); sp.textContent = `${k}: ${v}`; $("stats").appendChild(sp); });
  const cal = $("cal"); cal.innerHTML = "";
  [0, 1, 2].forEach(d => {
    const day = document.createElement("div"); day.className = "day"; const h = document.createElement("h3"); h.textContent = fmt(Date.UTC(2026, 11, 13 + d)).slice(0, 10); day.appendChild(h);
    S.slots.filter(t => Math.floor((t - Date.UTC(2026, 11, 13)) / 86400000) === d).forEach(t => {
      const s = statusOf(t), r = document.createElement("div"); r.className = "slot " + s.cls; r.dataset.slot = t;
      const sp = document.createElement("span"); sp.textContent = fmt(t).slice(-5) + " " + s.label; r.appendChild(sp);
      if (s.cls === "booked") { const b = document.createElement("button"); b.type = "button"; b.textContent = "Arrived"; b.title = "Front desk marks the patient as arrived"; b.onclick = () => { checkIn(S, s.a.id); render(); }; r.appendChild(b); }
      day.appendChild(r);
    }); cal.appendChild(day);
  });
  const fill = (id, items, f) => { const u = $(id); u.innerHTML = ""; if (!items.length) { const l = document.createElement("li"); l.textContent = "None yet."; u.appendChild(l); } items.forEach(x => { const l = document.createElement("li"); f(l, x); u.appendChild(l); }); };
  fill("queue", S.reminders.slice().sort((a, b) => a.at - b.at), (l, r) => { const a = S.appts.find(x => x.id === r.appt); l.textContent = `${fmt(r.at)}: ${r.hrs} h reminder for ${a.name} (visit ${fmt(a.slot)})`; });
  fill("outbox", S.outbox, (l, o) => { l.textContent = `${fmt(o.at)} to ${o.to}: ${o.text}`; });
  fill("log", S.log, (l, e) => { l.className = "k-" + e.kind; l.textContent = `${fmt(e.at)}  ${e.text}`; });
}
function userSay(text) { receive(S, text, who); render(); }
$("send").addEventListener("submit", e => { e.preventDefault(); const v = $("txt").value; $("txt").value = ""; if (v.trim()) userSay(v); });
document.querySelectorAll("[data-adv]").forEach(b => b.addEventListener("click", () => { advance(S, Number(b.dataset.adv)); render(); }));
document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => { who = b.dataset.who; document.querySelectorAll(".tab").forEach(x => x.classList.toggle("on", x === b)); render(); }));
$("reset").addEventListener("click", () => { S = newState(); render(); });
$("story").addEventListener("click", () => { S = runStory({ newState, receive, advance, checkIn }); render(); });
render();

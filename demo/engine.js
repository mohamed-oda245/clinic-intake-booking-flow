// Clinic intake join: message in -> bot answers -> slot held -> booked -> reminders -> no-show logged.
// Everything is invented and simulated. Nothing is sent anywhere: "outbox" entries are messages that WOULD be sent.
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const CLINIC = {
  name: "Nile Smile Dental (sample clinic)",
  services: [
    { id: "check", en: "Check-up and cleaning", ar: "كشف وتنظيف", price: 400 },
    { id: "filling", en: "Filling", ar: "حشو", price: 600 },
    { id: "whitening", en: "Whitening", ar: "تبييض", price: 1500 }
  ],
  hours: [10, 11, 12, 13, 14, 15, 16],   // slot start hours, local sample time
  holdMinutes: 15, graceMinutes: 15, remindHours: [24, 2], offerCount: 6
};
const START = Date.UTC(2026, 11, 13, 9, 0);   // Sunday 13 Dec 2026, 09:00 sample time
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const pad = n => String(n).padStart(2, "0");
function fmt(ms) { const d = new Date(ms); return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} Dec ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; }
const isAr = t => /[\u0600-\u06FF]/.test(t);

function newState() {
  const s = { now: START, appts: [], holds: [], log: [], outbox: [], reminders: [], convs: {}, nextId: 1, chat: [] };
  s.slots = [];
  for (let d = 0; d < 3; d++) {                       // Sun, Mon, Tue
    const day = Date.UTC(2026, 11, 13 + d, 0, 0);
    for (const h of CLINIC.hours) s.slots.push(day + h * HOUR);
  }
  // invented, already-taken slots so the calendar looks lived in
  for (const t of [Date.UTC(2026, 11, 13, 11), Date.UTC(2026, 11, 14, 10), Date.UTC(2026, 11, 14, 13)]) s.appts.push({ id: "pre" + t, slot: t, name: "(already booked)", service: "check", status: "booked", confirmed: false, pre: true });
  return s;
}
const taken = (s, t) => s.appts.some(a => a.slot === t && ["booked", "attended"].includes(a.status)) || s.holds.some(h => h.slot === t);
const freeSlots = s => s.slots.filter(t => t > s.now + 30 * MIN && !taken(s, t));
// Offer the first two free times on each of the three days, so a patient can choose a later day.
function offer(s) { const out = [], seen = {}; for (const t of freeSlots(s)) { const d = Math.floor(t / DAY); seen[d] = (seen[d] || 0) + 1; if (seen[d] <= 2) out.push(t); } return out; }
const svcName = (id, lang) => CLINIC.services.find(x => x.id === id)[lang];
function log(s, kind, text) { s.log.push({ at: s.now, kind, text }); }

const T = {
  en: {
    hello: "Hello, this is the Nile Smile Dental assistant (a demo). I can answer prices and hours and book you a visit. What do you need?",
    prices: "Sample prices: " + CLINIC.services.map(x => `${x.en} ${x.price} EGP`).join(", ") + ". These are invented figures.",
    hours: "Open Saturday to Thursday, 10:00 to 20:00. Closed Friday. (Sample hours.)",
    urgent: "I cannot give medical advice. I have noted your message for the doctor to call you back. If it is an emergency, go to the nearest hospital.",
    askService: "Which service? Reply 1, 2 or 3:\n" + CLINIC.services.map((x, i) => `${i + 1}. ${x.en}`).join("\n"),
    askSlot: l => "Free times:\n" + l.map((t, i) => `${i + 1}. ${fmt(t)}`).join("\n") + "\nReply with a number.",
    noSlots: "No free times in the next three days. A person will call you.",
    askName: "Your name, please?",
    held: (t, m) => `I am holding ${fmt(t)} for you for ${m} minutes. Reply yes to confirm or no to release it.`,
    booked: (t, n) => `Booked: ${n}, ${fmt(t)}. I will send a reminder 24 hours and 2 hours before.`,
    released: "Released. Tell me if you want another time.",
    expired: "That hold ran out and the time was released. Say book to pick again.",
    badNum: "Please reply with one of the numbers shown.",
    fallback: "I can answer prices and hours, or book a visit. Say book to start.",
    remind: (t, svc) => `Reminder from Nile Smile Dental (sample): your ${svc} visit is ${fmt(t)}. Reply 1 to confirm, 2 to cancel.`,
    confirmed: "Thank you, confirmed.", cancelled: "Cancelled. The time is free again.",
    noshow: "We missed you today. Reply book to choose a new time."
  },
  ar: {
    hello: "أهلًا، أنا مساعد نايل سمايل لطب الأسنان (نسخة تجريبية). أرد على الأسعار والمواعيد وأحجز لك زيارة. تحب إيه؟",
    prices: "أسعار تجريبية: " + CLINIC.services.map(x => `${x.ar} ${x.price} جنيه`).join("، ") + ". الأرقام مختلقة.",
    hours: "نعمل من السبت للخميس، من 10:00 إلى 20:00. الجمعة إجازة. (مواعيد تجريبية.)",
    urgent: "مش بقدر أدي نصيحة طبية. سجلت رسالتك والدكتور هيتصل بك. لو حالة طارئة اذهب لأقرب مستشفى.",
    askService: "أي خدمة؟ اكتب 1 أو 2 أو 3:\n" + CLINIC.services.map((x, i) => `${i + 1}. ${x.ar}`).join("\n"),
    askSlot: l => "المواعيد المتاحة:\n" + l.map((t, i) => `${i + 1}. ${fmt(t)}`).join("\n") + "\nاكتب رقم.",
    noSlots: "مفيش مواعيد في الثلاثة أيام الجاية. هيتصل بك شخص.",
    askName: "ممكن اسمك؟",
    held: (t, m) => `حجزت لك ${fmt(t)} لمدة ${m} دقيقة. اكتب نعم للتأكيد أو لا للإلغاء.`,
    booked: (t, n) => `تم الحجز: ${n}، ${fmt(t)}. هبعتلك تذكير قبلها بـ 24 ساعة وساعتين.`,
    released: "تم الإلغاء. قولي لو عايز ميعاد تاني.",
    expired: "انتهت مهلة الحجز واتفك الميعاد. اكتب احجز لتختار من جديد.",
    badNum: "من فضلك اكتب رقم من الأرقام المعروضة.",
    fallback: "أرد على الأسعار والمواعيد، أو أحجز لك زيارة. اكتب احجز للبدء.",
    remind: (t, svc) => `تذكير من نايل سمايل (تجريبي): زيارة ${svc} يوم ${fmt(t)}. اكتب 1 للتأكيد أو 2 للإلغاء.`,
    confirmed: "شكرًا، تم التأكيد.", cancelled: "تم الإلغاء. الميعاد متاح من جديد.",
    noshow: "افتقدناك اليوم. اكتب احجز لاختيار ميعاد جديد."
  }
};
const has = (t, words) => words.some(w => t.includes(w));
const URGENT = ["pain", "bleeding", "swelling", "emergency", "urgent", "ألم", "وجع", "نزيف", "ورم", "طوارئ", "عاجل"];
const YES = ["yes", "y", "ok", "okay", "confirm", "نعم", "ايوه", "أيوه", "تمام", "اه", "أه"];
const NO = ["no", "n", "cancel", "لا", "الغاء", "إلغاء"];

let CUR = "A";
function reply(s, text) { s.chat.push({ from: "bot", who: CUR, text, at: s.now }); return text; }
function say(s, from, text, who) { s.chat.push({ from, who: who || CUR, text, at: s.now }); }

function receive(s, raw, who) {
  CUR = who || "A"; const text = String(raw).trim(); if (!text) return;
  const c = (s.convs[CUR] = s.convs[CUR] || { step: null, draft: {}, lang: "en" });
  // Language follows the patient: Arabic letters switch to Arabic, Latin words switch to English, digits and "yes" keep the current one.
  if (c.step === "name") {} else if (isAr(text)) c.lang = "ar"; else if (/[a-z]{2,}/i.test(text) && !YES.includes(text.toLowerCase())) c.lang = "en";
  const L = T[c.lang], t = text.toLowerCase().replace(/[.!؟?،,]/g, "").trim();
  say(s, "patient", text);
  if (has(t, URGENT)) { log(s, "callback", `Callback needed (urgent or pain message, no advice given): "${text.slice(0, 60)}"`); c.step = null; c.draft = {}; return reply(s, L.urgent); }
  // reply to a reminder: only when no booking flow is open
  if (!c.step && (t === "1" || t === "2")) {
    const a = s.appts.filter(x => !x.pre && x.who === CUR && x.status === "booked" && x.reminded).sort((p, q) => p.slot - q.slot)[0];
    if (a) {
      if (t === "1") { a.confirmed = true; log(s, "confirm", `${a.name} confirmed ${fmt(a.slot)} from the reminder.`); return reply(s, L.confirmed); }
      a.status = "cancelled"; log(s, "cancel", `${a.name} cancelled ${fmt(a.slot)} from the reminder. Slot is free again.`); return reply(s, L.cancelled);
    }
  }
  if (c.step === "service") {
    const i = Number(t) - 1, hit = CLINIC.services.findIndex(x => x.en.toLowerCase().split(/[ -]/).some(w => w.length > 3 && t.includes(w)) || t.includes(x.ar.split(" ")[0]));
    const idx = Number.isInteger(i) && i >= 0 && i < 3 ? i : hit;
    if (idx < 0) return reply(s, L.badNum);
    c.draft.service = CLINIC.services[idx].id; const l = offer(s);
    if (!l.length) { c.step = null; log(s, "callback", "No free slots in the next three days. Callback needed."); return reply(s, L.noSlots); }
    c.draft.offer = l; c.step = "slot"; return reply(s, L.askSlot(l));
  }
  if (c.step === "slot") {
    const i = Number(t) - 1;
    if (!Number.isInteger(i) || i < 0 || i >= c.draft.offer.length) return reply(s, L.badNum);
    const slot = c.draft.offer[i];
    if (taken(s, slot)) { const l = offer(s); c.draft.offer = l; return reply(s, L.askSlot(l)); }
    c.draft.slot = slot; c.step = "name"; return reply(s, L.askName);
  }
  if (c.step === "name") {
    if (text.length > 40) return reply(s, L.askName);
    c.draft.name = text; const h = { who: CUR, slot: c.draft.slot, until: s.now + CLINIC.holdMinutes * MIN, name: text, service: c.draft.service };
    if (taken(s, h.slot)) { c.step = "slot"; const l = offer(s); c.draft.offer = l; return reply(s, L.askSlot(l)); }
    s.holds.push(h); c.step = "confirm"; log(s, "hold", `Slot ${fmt(h.slot)} held for ${text} until ${fmt(h.until)}.`); return reply(s, L.held(h.slot, CLINIC.holdMinutes));
  }
  if (c.step === "confirm") {
    const h = s.holds.find(x => x.who === CUR && x.slot === c.draft.slot && x.name === c.draft.name);
    if (!h) { c.step = null; c.draft = {}; return reply(s, L.expired); }
    if (has(t, YES) && !NO.includes(t)) {
      s.holds = s.holds.filter(x => x !== h);
      const a = { id: "a" + s.nextId++, who: CUR, slot: h.slot, name: h.name, service: h.service, status: "booked", confirmed: false, reminded: false };
      s.appts.push(a); log(s, "book", `Booked ${a.name}, ${svcName(a.service, "en")}, ${fmt(a.slot)}.`);
      for (const hrs of CLINIC.remindHours) { const at = a.slot - hrs * HOUR; if (at > s.now) s.reminders.push({ at, appt: a.id, hrs }); else log(s, "skip", `Reminder ${hrs} h before ${fmt(a.slot)} skipped: that time has already passed.`); }
      c.step = null; c.draft = {}; return reply(s, L.booked(a.slot, a.name));
    }
    if (has(t, NO)) { s.holds = s.holds.filter(x => x !== h); log(s, "release", `Hold on ${fmt(h.slot)} released by the patient.`); c.step = null; c.draft = {}; return reply(s, L.released); }
    return reply(s, L.held(h.slot, CLINIC.holdMinutes));
  }
  if (has(t, ["book", "appointment", "احجز", "حجز", "موعد", "ميعاد"])) { c.step = "service"; c.draft = {}; return reply(s, L.askService); }
  if (has(t, ["price", "cost", "how much", "سعر", "اسعار", "أسعار", "بكام", "كام"])) return reply(s, L.prices);
  if (has(t, ["hour", "open", "when", "مواعيد العمل", "بتفتحوا", "ساعات"])) return reply(s, L.hours);
  if (has(t, ["hello", "hi", "hey", "salam", "مرحبا", "اهلا", "أهلا", "السلام"])) return reply(s, L.hello);
  return reply(s, L.fallback);
}

// Move the simulated clock forward, handling every event at its own time, in order.
function advance(s, minutes) {
  const target = s.now + minutes * MIN;
  for (;;) {
    const ev = [];
    s.holds.forEach(h => ev.push({ at: h.until, k: "hold", h }));
    s.reminders.forEach(r => ev.push({ at: r.at, k: "rem", r }));
    s.appts.filter(a => !a.pre && a.status === "booked").forEach(a => ev.push({ at: a.slot + CLINIC.graceMinutes * MIN, k: "ns", a }));
    const next = ev.filter(e => e.at <= target && e.at >= s.now).sort((x, y) => x.at - y.at)[0];
    if (!next) break;
    s.now = next.at;
    if (next.k === "hold") { s.holds = s.holds.filter(h => h !== next.h); log(s, "expire", `Hold on ${fmt(next.h.slot)} for ${next.h.name} ran out. Slot is free again.`); }
    if (next.k === "rem") {
      s.reminders = s.reminders.filter(r => r !== next.r); const a = s.appts.find(x => x.id === next.r.appt);
      if (a && a.status === "booked") { a.reminded = true; const lg = (s.convs[a.who] || {}).lang || "en", text = T[lg].remind(a.slot, svcName(a.service, lg)); s.outbox.push({ kind: "reminder", at: s.now, to: a.name, text, sent: false }); log(s, "reminder", `Reminder (${next.r.hrs} h before) for ${a.name} prepared. NOT sent: this is a demo.`); say(s, "bot", text, a.who); }
    }
    if (next.k === "ns") {
      const a = next.a; if (a.status === "booked") {
        a.status = "no_show"; log(s, "no_show", `NO-SHOW: ${a.name}, ${fmt(a.slot)}. Nobody checked in within ${CLINIC.graceMinutes} minutes. Slot not refilled. No charge made.`);
        const lg = (s.convs[a.who] || {}).lang || "en"; s.outbox.push({ kind: "noshow", at: s.now, to: a.name, text: T[lg].noshow, sent: false }); say(s, "bot", T[lg].noshow, a.who);
      }
    }
  }
  s.now = target;
}
function checkIn(s, id) {
  const a = s.appts.find(x => x.id === id);
  if (!a || a.status !== "booked") return false;
  a.status = "attended"; log(s, "attended", `${a.name} checked in for ${fmt(a.slot)}.`);
  s.reminders = s.reminders.filter(r => r.appt !== id); return true;
}
const stats = s => ({ booked: s.appts.filter(a => !a.pre && a.status === "booked").length, attended: s.appts.filter(a => a.status === "attended" && !a.pre).length, noShows: s.appts.filter(a => a.status === "no_show").length, cancelled: s.appts.filter(a => a.status === "cancelled").length, reminders: s.outbox.filter(o => o.kind === "reminder").length });
if (typeof module !== "undefined") module.exports = { CLINIC, START, MIN, HOUR, DAY, fmt, newState, receive, advance, checkIn, freeSlots, offer, stats };

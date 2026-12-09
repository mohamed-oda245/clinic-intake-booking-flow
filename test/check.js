// Run: node test/check.js   (no dependencies). Drives the real engine with a simulated clock.
const fs = require("fs"), path = require("path");
const E = require("../demo/engine.js"), { runStory } = require("../demo/story.js");
let n = 0, fail = 0;
const check = (name, ok, detail) => { n++; if (!ok) fail++; console.log((ok ? "PASS " : "FAIL ") + name + (ok || detail === undefined ? "" : " -> " + detail)); };
const last = (s, who) => [...s.chat].reverse().find(c => c.who === who && c.from === "bot").text;
const pick = (s, who, label) => { const l = last(s, who).split("\n").find(x => x.includes(label)); return l ? l.split(".")[0] : null; };
function book(s, who, svc, label, name, lang) { E.receive(s, lang === "ar" ? "احجز" : "book", who); E.receive(s, svc, who); E.receive(s, pick(s, who, label), who); E.receive(s, name, who); }

let s = E.newState();
E.receive(s, "hello"); check("greeting is answered and says it is a demo", /demo/.test(last(s, "A")));
E.receive(s, "how much is whitening"); check("price question lists the sample prices and says they are invented", /1500/.test(last(s, "A")) && /invented/.test(last(s, "A")));
E.receive(s, "what are your opening hours"); check("hours question answered", /10:00 to 20:00/.test(last(s, "A")));
E.receive(s, "what is the weather"); check("off-script question gets the fallback, not an invented answer", /prices and hours, or book/.test(last(s, "A")));
E.receive(s, "I have terrible pain"); check("pain message: no advice, callback logged", /cannot give medical advice/.test(last(s, "A")) && s.log.some(l => l.kind === "callback"));
E.receive(s, "عندي وجع شديد"); check("Arabic pain message: safe reply, second callback logged", /نصيحة طبية/.test(last(s, "A")) && s.log.filter(l => l.kind === "callback").length === 2);

s = E.newState(); const free0 = E.freeSlots(s).length;
book(s, "A", "1", "Tue 15 Dec 11:00", "Sara");
check("choosing a slot and giving a name holds it", s.holds.length === 1 && /holding Tue 15 Dec 11:00/.test(last(s, "A")));
check("a held slot is no longer free", E.freeSlots(s).length === free0 - 1 && !E.offer(s).includes(s.holds[0].slot));
E.receive(s, "yes"); check("yes books it: appointment exists, hold is gone", s.appts.some(a => a.name === "Sara" && a.status === "booked") && s.holds.length === 0);
check("two reminders queued (24 h and 2 h before)", s.reminders.length === 2 && s.reminders.map(r => r.hrs).sort().join() === "2,24");

s = E.newState(); book(s, "A", "2", "Mon 14 Dec 12:00", "Omar"); E.advance(s, 14); check("hold survives 14 minutes", s.holds.length === 1);
E.advance(s, 2); check("hold expires after 15 minutes and the slot is free again", s.holds.length === 0 && s.log.some(l => l.kind === "expire") && E.freeSlots(s).some(t => fmt(t) === "Mon 14 Dec 12:00"));
function fmt(t) { return E.fmt(t); }
E.receive(s, "yes"); check("saying yes after the hold ran out does not book", !s.appts.some(a => a.name === "Omar") && /ran out/.test(last(s, "A")));

s = E.newState(); book(s, "A", "1", "Mon 14 Dec 12:00", "Sara"); E.receive(s, "no");
check("no releases the hold and nothing is booked", s.holds.length === 0 && !s.appts.some(a => a.name === "Sara") && s.log.some(l => l.kind === "release"));

s = E.newState(); book(s, "A", "1", "Tue 15 Dec 11:00", "Sara");     // A holds 11:00
E.receive(s, "book", "B"); E.receive(s, "1", "B"); check("while A holds a slot, B is not offered it", !/Tue 15 Dec 11:00/.test(last(s, "B")));

s = E.newState(); book(s, "A", "1", "Tue 15 Dec 11:00", "Sara"); E.receive(s, "yes"); E.advance(s, 24 * 60 + 60);   // Mon 10:00
check("24 h reminder is prepared at exactly 24 h before (Mon 11:00), not earlier", s.outbox.length === 0); E.advance(s, 60);
check("24 h reminder prepared at Mon 11:00 and marked NOT sent", s.outbox.length === 1 && s.outbox[0].sent === false && s.outbox[0].at === E.START + 26 * E.HOUR);
E.receive(s, "1"); check("reply 1 to the reminder confirms the booking", s.appts.find(a => a.name === "Sara").confirmed === true && /confirmed/.test(last(s, "A")));

s = E.newState(); book(s, "A", "1", "Tue 15 Dec 11:00", "Sara"); E.receive(s, "yes"); E.advance(s, 26 * 60); E.receive(s, "2");
check("reply 2 cancels and frees the slot", s.appts.find(a => a.name === "Sara").status === "cancelled" && E.freeSlots(s).some(t => fmt(t) === "Tue 15 Dec 11:00"));

s = E.newState(); book(s, "A", "1", "Tue 15 Dec 11:00", "Sara"); E.receive(s, "yes"); E.advance(s, 2 * 24 * 60 + 2 * 60 + 14);   // Tue 11:14
check("no no-show is logged before the 15 minute grace ends", !s.log.some(l => l.kind === "no_show"));
E.advance(s, 1); check("no-show logged at 15 minutes after the slot, with no charge and a prepared (unsent) follow-up", s.log.some(l => l.kind === "no_show" && /No charge/.test(l.text)) && s.appts.find(a => a.name === "Sara").status === "no_show" && s.outbox.some(o => /missed you/.test(o.text) && o.sent === false));
check("the no-show time stamp is Tue 11:15", E.fmt(s.log.find(l => l.kind === "no_show").at) === "Tue 15 Dec 11:15");

s = E.newState(); book(s, "A", "1", "Tue 15 Dec 11:00", "Sara"); E.receive(s, "yes"); E.advance(s, 2 * 24 * 60 + 2 * 60 + 5);
check("front desk check-in marks attended and prevents a no-show", E.checkIn(s, s.appts.find(a => a.name === "Sara").id) && (E.advance(s, 120), !s.log.some(l => l.kind === "no_show")));

s = E.newState(); book(s, "A", "1", "Sun 13 Dec 12:00", "Sara"); E.receive(s, "yes");
check("booking inside 24 h skips the 24 h reminder and says so in the log", s.reminders.length === 1 && s.log.some(l => l.kind === "skip"));

s = E.newState(); E.receive(s, "book"); E.receive(s, "9"); check("a number that is not an option is refused, flow stays on the same step", /one of the numbers/.test(last(s, "A")) && s.convs.A.step === "service");
E.receive(s, "3"); E.receive(s, "99"); check("a bad slot number is refused", /one of the numbers/.test(last(s, "A")) && s.convs.A.step === "slot");
s = E.newState(); E.receive(s, "book"); E.receive(s, "1"); E.receive(s, E.offer(s).length ? "1" : "1"); E.receive(s, "x".repeat(60)); check("an over-long name is not accepted", s.convs.A.step === "name");

s = E.newState(); book(s, "B", "2", "Mon 14 Dec 12:00", "Omar", "ar"); E.receive(s, "نعم", "B");
check("Arabic booking flow works and stays in Arabic after digits and a Latin name", /تم الحجز/.test(last(s, "B")) && s.appts.some(a => a.name === "Omar"));
E.advance(s, 24 * 60); check("Arabic patient gets the Arabic reminder text", /تذكير/.test(s.outbox[s.outbox.length - 1].text));

s = runStory(E); const st = E.stats(s);
check("example: Sara attended, Omar no-show, nobody cancelled", st.attended === 1 && st.noShows === 1 && st.cancelled === 0, JSON.stringify(st));
check("example: 4 reminders prepared (2 each, English and Arabic both counted), all marked not sent", st.reminders === 4 && s.outbox.every(o => o.sent === false), st.reminders);
check("example log shows the whole chain: hold, book, reminder, confirm, no-show, attended", ["hold", "book", "reminder", "confirm", "no_show", "attended"].every(k => s.log.some(l => l.kind === k)));
check("log is in time order", s.log.every((l, i) => i === 0 || l.at >= s.log[i - 1].at));
check("nothing is ever marked sent", s.outbox.every(o => o.sent === false));

const src = ["engine.js", "app.js", "index.html", "story.js"].map(f => fs.readFileSync(path.join(__dirname, "../demo", f), "utf8")).join("\n");
check("no network calls or external URLs in the page", !/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|https?:\/\//.test(src));
check("page says nothing is sent and that data is invented", /nothing is sent/.test(src) && /invented/.test(src));
console.log(`\n${n - fail}/${n} checks pass`); process.exit(fail ? 1 : 0);

// A fixed example run, driven through the real engine. Used by the "Run the example" button and by the tests.
// Patient A (Sara) books Tue 11:00 in English, gets both reminders and confirms with "1".
// Patient B (Omar) books Mon 12:00 in Arabic and never answers a reminder: he is logged as a no-show.
function runStory(E) {
  const s = E.newState();
  const pick = (who, label) => { const last = [...s.chat].reverse().find(c => c.who === who && c.from === "bot").text; const line = last.split("\n").find(l => l.includes(label)); if (!line) throw new Error("slot not offered: " + label); return line.split(".")[0]; };
  E.receive(s, "hi", "A"); E.receive(s, "How much is a filling?", "A");
  E.receive(s, "book", "A"); E.receive(s, "1", "A"); E.receive(s, pick("A", "Tue 15 Dec 11:00"), "A"); E.receive(s, "Sara", "A"); E.receive(s, "yes", "A");
  E.receive(s, "احجز", "B"); E.receive(s, "2", "B"); E.receive(s, pick("B", "Mon 14 Dec 12:00"), "B"); E.receive(s, "Omar", "B"); E.receive(s, "نعم", "B");
  E.advance(s, 24 * 60 + 60);          // Mon 10:00: Omar's 24 h reminder has gone out
  E.advance(s, 60);                    // Mon 11:00: Sara's 24 h reminder
  E.receive(s, "1", "A");              // Sara confirms from the reminder
  E.advance(s, 60 + 20);               // Mon 12:20: Omar's slot passed without check-in
  E.advance(s, 22 * 60 + 45);          // Tue 11:05: Sara's visit time arrives
  E.checkIn(s, s.appts.find(a => a.name === "Sara").id);   // front desk marks her arrived
  E.advance(s, 30);
  return s;
}
if (typeof module !== "undefined") module.exports = { runStory };

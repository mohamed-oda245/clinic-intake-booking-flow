# Clinic intake: message, booking, reminder, no-show (simulation)

[![tests](https://github.com/mohamed-oda245/clinic-intake-booking-flow/actions/workflows/tests.yml/badge.svg)](https://github.com/mohamed-oda245/clinic-intake-booking-flow/actions/workflows/tests.yml)

One page that joins the steps a clinic owner usually sees as separate tools: a patient messages, the bot answers, a slot is **held**, the visit is **booked**, **reminders** are prepared, and a **no-show** is logged.

**Live demo:** https://mohamed-oda245.github.io/clinic-intake-booking-flow/demo/

Built by [the5vs](https://mohamed-oda245.github.io/the5vs-work/). Plain HTML and JavaScript, no framework, no build step, no network calls.

## Read this first: it is a simulation

- **Nothing is sent.** No WhatsApp message, SMS or calendar entry leaves the page. "Reminders" are shown under "Messages that would be sent (not sent)". Every outbox entry carries `sent: false`, and a test checks it.
- **The data is invented.** The clinic, patients, services, prices and opening hours are made up.
- **The clock is simulated.** You move time with +15 min, +1 hour and +1 day. Real reminders need a scheduler.
- **The bot is scripted rules, not an AI model.** Fixed templates in English and Egyptian Arabic, keyword matching, and a fallback for anything off-script. It does not give medical advice: pain, bleeding or swelling messages get a safe reply and log a callback for the doctor.
- **It is not connected** to WhatsApp, Google Calendar or any clinic system. The calendar is the three-day grid on the page.
- State lives in the page and is lost on reload. Nothing is stored.

## What it does

1. **Answers** price and hours questions from one fixed list. Anything else gets "I can answer prices and hours, or book".
2. **Books step by step:** service, one of six offered times (first two free per day), name. The chosen time is **held for 15 minutes**. A held time is not offered to anyone else. Yes books it, no releases it, silence lets the hold expire and frees the time.
3. **Queues two reminders**, 24 hours and 2 hours before. A reminder whose time already passed is skipped and the log says so.
4. **Reminder replies:** 1 confirms, 2 cancels and frees the slot.
5. **Logs a no-show** when 15 minutes pass after the slot with no check-in. No charge is made, the slot is not refilled, and a "we missed you" message is prepared (not sent). The "Arrived" button plays the front desk and prevents the no-show.
6. **Two patients** (tabs A and B) share one calendar, so holds and bookings interact.
7. **Run the example** plays a fixed story through the same engine: Sara books Tuesday 11:00 in English, confirms from her reminder and arrives; Omar books Monday 12:00 in Arabic, never answers, and is logged as a no-show.

## What it does not do

- No real messaging, calendar, payment, deposit or cancellation fee.
- No free-text understanding beyond a short keyword list. It will fall back often.
- Dates inside Arabic messages use the English format ("Mon 14 Dec 12:00") and can look reordered in right-to-left text.
- The Arabic has not been read by a native speaker.
- Time zone, daylight saving, holidays and doctors' schedules are not modelled. Friday is simply not offered.
- Tested in headless Chrome at 390 and 1280 px wide. Not tested in Safari or on real phones.

## Tests

```
node test/check.js                              # 36 checks on the real engine, no dependencies
node test/browser.mjs http://localhost:8000/    # 22 real-browser checks, needs puppeteer-core and Chrome
```

`.github/workflows/tests.yml` runs `check.js` on every push: 36 checks, no dependencies. The suite was shown to fail before the badge went up: flipping every outbox entry from `sent: false` to `sent: true` failed four checks, including "nothing is ever marked sent" and the 24 h reminder that must be prepared and not sent.

`check.js` drives the engine with the simulated clock: hold survives 14 minutes and expires at 15, a held slot is not offered to the other patient, yes after expiry does not book, reminders fire at exactly 24 h and 2 h before, reply 1 confirms, reply 2 cancels and frees the slot, no no-show before the 15 minute grace and one exactly at 11:15, check-in prevents a no-show, bad numbers and over-long names are refused, Arabic flow stays Arabic, pain messages log a callback without advice, the example story ends as stated, the log is in time order, nothing is ever marked sent, and the page makes no network calls.

`browser.mjs` types a booking through the page at 390 and 1280, checks the held slot, booked slot, queued reminders, the "would be sent" list, the no-show in the calendar and log, the example button, the Arabic tab, reset, and no horizontal overflow.

One thing the browser test caught that the engine tests could not: a name clash between two scripts made every message do nothing in the page while the engine tests still passed.

Serve with `cd demo && python3 -m http.server 8000`.

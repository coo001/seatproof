# SeatProof v0.2
A local-only cooling-center allocation **training prototype**, built for BeyondTomorrow Summit Chapter 02, Climate Technology track.

**Live demo:** https://coo001.github.io/seatproof/app/ (static page; everything runs in your browser)

## Run locally
Node.js 20+ only; no installation, accounts, keys or paid services.

```sh
npm start        # http://127.0.0.1:4173  (PORT=4180 npm start for another port)
npm test
```

It binds to loopback only. Stop it with Ctrl-C.

## Try the proof
1. Default fictional drill: four households, nine people; three centers, nine seats.
2. Compare arrival-order nearest-feasible (6/9) with exact search (9/9).
3. Close Library. H2 must wait. The status bar at the top (sticky, also on phones) says what changed: "Library closed: 6/9 placed (was 9/9). Waiting: H2 (3)."
4. Press "Mark stale" on Library: its capacity is excluded without closing the building. Press "Confirm now" to renew it, or "Confirm all centers now".
5. Leave the page alone: when a verification passes the 30-minute limit the plan recalculates by itself and the bar says which center expired.
6. Open "Edit households & travel minutes" to change needs and per-route minutes (clear a box = route not checked), or import your own anonymous drill JSON.
7. Open the evidence ledger and download a handoff JSON. This is a proposal, not a reservation.

## What changed from v0.1
- Cards and planner share one verification rule: a future-stamped center shows FUTURE TIME and is excluded; expired shows EXPIRED; both can be renewed with "Confirm now".
- Verification expiry is scheduled for the exact moment it happens, not only on a one-minute tick.
- Keyboard focus stays on the control you used (including after Tab out of an edited number box); control names include the household or center.
- Sticky change bar with a polite live region; export note states what was downloaded.
- Travel-minute inputs per household and center; export JSON also records each center's verification state.
- Wording fixes: "1 person", "1 seat", separate "Step-free needed · Pet space needed", 24-hour clock with zone.
- Unapplied text in the import box is no longer overwritten by a recalculation.

## Engine
Hard constraints: no split households; capacity; step-free access; pet admission; center open; verification no older than the configurable limit; no verification stamped more than 1 minute in the future; an explicitly provided travel estimate.

Lexicographic objective: most people placed, then most households placed, then fewest person-minutes. Branch-and-bound over bounded input (1–8 households, 1–5 centers); this is not city-scale optimization. No medical triage or priority inference. The baseline is explicitly arrival-order nearest-feasible, not an established best practice or a human trial.

## Data & limits
All initial data is **constructed fiction**. No real shelter, route, resident, demand estimate, or verified field impact is claimed. Travel estimates are entered manually, not calculated routes. The 30-minute freshness policy is a drill setting, not an official safety standard. Anonymous data stays in memory; refresh resets it; export before leaving. The app makes no remote API calls. After the page loads it needs no network. Physical-phone, coordinator and field validation remain undone.

## Provenance
Original source created after the published submission opening on 2026-12-30 02:30 KST. AI-assisted implementation and writing; no runtime AI or additional models. No third-party source code, branding, media or datasets.

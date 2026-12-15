# Contractor app demo: rules for Claude Code

## What this is
A demo web app for small home repair and renovation contractors on the Costa del Sol, Spain.
Phase 1 scope only: customer enquiry -> AI clarifying questions -> AI estimate (owner approves) -> visit booking -> open-book quote -> one-tap accept.
The person building this is not a developer. Explain what you did in plain words after each task, and tell them exactly what to click or check.

## Stack (do not change without asking)
- Next.js (App Router, TypeScript), Tailwind CSS, installable as a PWA
- Supabase (EU region) for database, login and file storage
- Hosted on Vercel, code on GitHub
- Claude API for AI; a speech-to-text API for voice notes (added later)
- Secrets live in .env.local and in Vercel settings. Never commit keys.

## Product rules (always apply)
- White label: customers only ever see the contractor's brand (name, logo, colours). Never show our product name on customer-facing pages.
- Owner works in Spanish. Customers use their own language: at minimum es, en, de, sv, fi, fr. Keep original text and translation.
- The AI never declines a job on its own: it proposes, the owner approves (and may add a referral).
- Estimates need owner review by default (auto-send is an opt-in setting per service).
- Open-book quote lines, in this order: bill of materials, materials handling %, setup and clean-up, labour (hours x rate), OH&P %, IVA (21% or 10%). Then inclusions, exclusions, risks, validity date, deposit terms.
- Test case: 3 sockets quote must total 321.71 EUR.
- Do not issue legal invoices (Verifactu). Quotes only.
- EU data only. Add a consent tick box wherever customer data is collected.

## Way of working
- One build step per session. Finish with a "Done when" check the person can do on their phone.
- Keep it simple: smallest thing that works for the demo.
- After each working step, commit to git with a clear message.
- Mobile first: every screen must work well on a phone.

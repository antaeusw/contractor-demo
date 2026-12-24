# Contractor app demo: rules for Claude Code

## What this is
A demo web app for small home repair and renovation contractors on the Costa del Sol, Spain.
Phase 1 scope only: customer enquiry -> AI clarifying questions -> AI estimate (owner approves) -> visit booking -> open-book quote -> one-tap accept.
The person building this is not a developer. Explain what you did in plain words after each task, and tell them exactly what to click or check.

## Stack (do not change without asking)
- Next.js (App Router, TypeScript), Tailwind CSS, installable as a PWA
- Supabase (EU region) for database, login and file storage
- Hosted on Vercel, code on GitHub
- Claude API for AI; Mistral Voxtral for speech-to-text of voice notes (EU endpoint api.eu.mistral.ai)
- Secrets live in .env.local and in Vercel settings. Never commit keys.

## Product rules (always apply)
- White label: customers only ever see the contractor's brand (name, logo, colours). Never show our product name on customer-facing pages.
- The owner picks their own language in /settings (owner_language, default es; any of es, en, de, sv, fi, fr). Customer messages are translated into the owner's language. The owner may type or speak in any language: detect it each time, never ask them to switch. Never hard-code Spanish as the owner's language in new code. Customers use their own language: at minimum es, en, de, sv, fi, fr. Keep original text and translation.
- The AI never declines a job on its own: it proposes, the owner approves (and may add a referral).
- The owner controls what each customer receives. Every customer has a contact mode: "owner only" (AI drafts, owner sends; default for existing or close customers and anyone the owner marks) or "AI assists" (default for new customers: the AI may ask follow-up questions itself). Estimates, quotes and declines always need the owner's OK unless a per-service auto-send setting says otherwise.
- Estimates need owner review by default (auto-send is an opt-in setting per service).
- Open-book quote lines, in this order: bill of materials, materials handling %, setup and clean-up, labour (hours x rate), OH&P %, IVA (21% or 10%). Then inclusions, exclusions, risks, validity date, deposit terms.
- Test case: 3 sockets quote must total 321.71 EUR.
- Do not issue legal invoices (Verifactu). Quotes only.
- Made-up data only for now: no real customer data until the new privacy note (step 6b) is live.
- Store customer data in the EU (Supabase EU, Vercel Frankfurt). Claude runs on Anthropic's API outside the EU, and the privacy note must say so. Mistral runs on its EU address (api.eu.mistral.ai), never api.mistral.ai.
- Send the AI only what it needs: never pass customer name, phone, email or exact address to Claude or Mistral as separate fields.
- In "AI assists" mode, every AI message to a customer is labelled as an automatic assistant of the contractor, in the customer's language, from the first message.
- Add a consent tick box wherever customer data is collected.

## Way of working
- Work through BUILD_PLAN.md in order, one step after another, without waiting between steps.
- Before each step, read its section. After each step: run `npm run lint` and `npm run build` (both must pass), run any check the step names, commit with a clear message, push, and tick the step in BUILD_PLAN.md.
- Database changes: add a new migration file in supabase/migrations/ and apply it with `npx supabase db push`. Do not ask the person to paste SQL by hand.
- Stop and ask the person ONLY at steps marked PAUSE (keys, dashboard settings, phone checks), or if something fails twice. When you stop, say exactly what they need to do, in plain words, then carry on when they reply.
- At the end of each step, add one line to the "Phone checks" list at the bottom of BUILD_PLAN.md saying what the person should try on their phone. They will do them in batches.
- The person is not a developer: explain results in plain words, briefly.
- Keep it simple: smallest thing that works for the demo.
- Mobile first: every customer screen must work well on a phone.

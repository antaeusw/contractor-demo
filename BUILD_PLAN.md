# Build plan: Phase 1 demo (steps 5 to 13)

Work through these in order (see "Way of working" in CLAUDE.md). Tick each box when its step is committed and pushed.
Live app: https://contractor-demo-ruddy.vercel.app (Vercel redeploys on every push to main).

## 0. One-time setup for running migrations yourself
- [x] Move existing SQL files from supabase/ into supabase/migrations/ with timestamped names (Supabase CLI format). They are ALREADY applied in the database.
- [x] PAUSE: ask the person to run `npx supabase login` (a browser window opens) and give you the database password for `npx supabase link`. Find the project ref from NEXT_PUBLIC_SUPABASE_URL.
- [x] Mark the existing migrations as applied with `npx supabase migration repair --status applied <version>` so they are not run twice. Check with `npx supabase migration list`.

## 5. Owner login and customer request page (check it, it may already be built)
- [x] Check against the step 5 spec: /login magic link; every /owner page, /settings and their server actions require the signed-in owner of the contractor; /c/[slug]/solicitud with 6 languages, photos, video, voice note, location, access questions, required consent, signed uploads to private bucket "enquiry-media", rate limit; /owner/solicitudes inbox. Fix gaps. Delete the empty /test folder.
Done when: signed out, /owner redirects to /login; a German request with video and voice note appears in the inbox.

## 6. Transcribe and translate
- [ ] PAUSE: ask the person which speech-to-text service they have a key for (Deepgram or OpenAI). Add it to .env.local as a server-only key, and ask them to add it in Vercel as a Secret.
- [ ] Voice notes (and video audio) are transcribed. Claude detects the language and translates every customer message into Spanish for the owner; keep original text and language in messages.
- [ ] In /owner/solicitudes show the Spanish text, with "Ver original" to see the original.
Done when: a German voice note shows in Spanish in the owner inbox, original one tap away.

## 7. Clarifying questions
- [ ] After a request arrives, Claude reads it (text, transcript, photos) against the contractor's service_templates and their clarifying_questions, asks up to 3 follow-up questions in the customer's language on the customer's enquiry page (chat style), then sorts it: clear and in scope / needs a visit / out of scope.
- [ ] Customer contact mode: add a field on customers, "owner only" or "AI assists". New customers default to "AI assists"; a customer whose phone or email already exists for this contractor defaults to "owner only"; the owner can switch it per customer in /owner/solicitudes. In "owner only" mode the AI's questions and replies are drafts in the owner queue (Enviar / Editar / Descartar) and nothing reaches the customer until the owner sends it. Add a migration.
- [ ] Out of scope creates a PROPOSED decline in the owner queue. Never decline automatically.
Done when: 3 sample requests get sensible questions; for an "owner only" customer the questions wait as drafts until you send them; the out-of-scope one is waiting in the owner queue as a proposed decline.

## 8. Estimate and owner review
- [ ] For clear in-scope requests, draft an estimate: price range plus high-level breakdown in the open-book lines, from the price book and templates.
- [ ] Owner queue /owner/revisar: Aprobar / Editar / Rechazar (with optional referral text). Auto-send setting per service, OFF by default.
- [ ] Approved estimate appears on the customer's enquiry page in their language with a button "Book a visit or video call".
Done when: an estimate you approve appears in German on the customer page with the booking button.

## 9. Visit booking
- [ ] Owner offers 2 or 3 time slots by hand (visit or video call); customer picks one; both sides see the booking. No calendar integration.
Done when: the booking shows on both sides.

## 10. Visit notes to open-book quote
- [ ] Owner records a voice note and photos after the visit; Claude drafts the quote using the open-book lines in CLAUDE.md, the price book and templates, plus inclusions, exclusions, risks, validity, deposit terms. Material lines show the price date.
- [ ] Owner can edit every line; IVA 21% or 10% selector.
- [ ] Property managers: a markup step before the quote goes to the manager's client; one approver (second approver optional field, not required).
Done when: `npm run check:quote` still gives 321.71 and the same quote built in the app totals 321.71 EUR.

## 11. Quote page and one-tap accept
- [ ] Branded quote page in the customer's language, PDF copy, accept button recording name and time. Owner sees status Aceptado in the job log.
Done when: an accepted quote shows Aceptado for the owner.

## 12. Owner replies and call notes
- [ ] Owner replies typed or by Spanish voice note; the customer sees it in their language on their enquiry page. Notifications for the demo: a pre-filled WhatsApp link (wa.me) the owner taps to send from their own WhatsApp.
- [ ] "Después de una llamada" voice note: Claude proposes a new quote version with the change highlighted; the owner approves before the customer sees it.
Done when: a Spanish voice note reaches a test customer in Swedish, and a call note changes a quote line after approval.

## 13. Self-test kit
- [ ] Create a test script file TEST_SCRIPT.md with 12 cases: each of the 6 languages, in scope and out of scope, a property manager job, a change agreed on a call. Seed whatever demo data the cases need.
- [ ] PAUSE: tell the person the demo is ready for them to run TEST_SCRIPT.md on their phone.

## Phone checks (add one line per finished step; the person does these in batches)

- Step 0: nothing to try on the phone (database tool setup only).
- Step 5: open /c/reformas-demo/solicitud, send a request in German with a video and a voice note, then log in at /login and check it is in Solicitudes and that the video and voice note play. (A request called "TEST Schritt 5" is already there.)

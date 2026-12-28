# Build plan: Phase 1 demo (steps 5 to 13)

Work through these in order (see "Way of working" in CLAUDE.md). Tick each box when its step is committed and pushed.
Live app: https://contractor-demo-ruddy.vercel.app (Vercel redeploys on every push to main).

MADE-UP DATA ONLY: until the new privacy note from step 6b is live, every test, seed and phone check uses invented names, phone numbers, addresses, photos and voice notes. No real customer data.

## 0. One-time setup for running migrations yourself
- [x] Move existing SQL files from supabase/ into supabase/migrations/ with timestamped names (Supabase CLI format). They are ALREADY applied in the database.
- [x] PAUSE: ask the person to run `npx supabase login` (a browser window opens) and give you the database password for `npx supabase link`. Find the project ref from NEXT_PUBLIC_SUPABASE_URL.
- [x] Mark the existing migrations as applied with `npx supabase migration repair --status applied <version>` so they are not run twice. Check with `npx supabase migration list`.

## 5. Owner login and customer request page (check it, it may already be built)
- [x] Check against the step 5 spec: /login magic link; every /owner page, /settings and their server actions require the signed-in owner of the contractor; /c/[slug]/solicitud with 6 languages, photos, video, voice note, location, access questions, required consent, signed uploads to private bucket "enquiry-media", rate limit; /owner/solicitudes inbox. Fix gaps. Delete the empty /test folder.
Done when: signed out, /owner redirects to /login; a German request with video and voice note appears in the inbox.

## 6. Transcribe and translate
- [x] First: add owner_language to contractors (migration, default 'es', one of es, en, de, sv, fi, fr) and an "Idioma del propietario / Owner language" picker in /settings. Everywhere below, "Spanish" for the owner means the owner's language.
- [x] PAUSE: speech-to-text is Mistral Voxtral (model voxtral-mini-transcribe-3-0; Deepgram is the fallback only if it fails). Ask the person for their Mistral API key, add it to .env.local as MISTRAL_API_KEY (server-only), and ask them to add it in Vercel as a Secret. Pass trade terms (from the service templates) as context hints. Try the EU endpoint https://api.eu.mistral.ai first. If transcription is not available there, stop and tell the person (do not fall back to the global endpoint silently).
- [x] Voice notes (and video audio) are transcribed. Claude detects the language and translates every customer message into the owner's language; keep original text and language in messages.
- [x] In /owner/solicitudes show the text in the owner's language, with "Ver original" to see the original.
Done when: a German voice note shows in Spanish in the owner inbox, and in English after switching the owner language to English, original one tap away.

## 6b. Privacy changes (decided 24 Dec 2026: keep Anthropic's API, data leaves the EU for Claude)
- [x] PAUSE: ask the person for the approved privacy note (draft: "Draft privacy note" in https://claude.ai/artifact/HT81TQwsaXGfyJwFGS3iso). Put it in src/lib/request-texts.ts in all six languages and change CONSENT_VERSION in the solicitud actions file.
- [x] Do not send customer name, phone, email or exact address to Claude or Mistral as separate fields (free text and files may still contain them).
- [x] On the request form, ask customers not to photograph people or documents.
- [x] Scheduled deletion of requests and their files 12 months after the last contact if no quote was accepted. Show the person what it would delete before turning it on (PAUSE for their OK).
Done when: the request form shows the new privacy note in all six languages; a test run of the deletion lists only made-up old requests.

## 7. Clarifying questions
- [x] After a request arrives, Claude reads it (text, transcript, photos) against the contractor's service_templates and their clarifying_questions, asks up to 3 follow-up questions in the customer's language on the customer's enquiry page (chat style), then sorts it: clear and in scope / needs a visit / out of scope.
- [x] Customer contact mode: add a field on customers, "owner only" or "AI assists". New customers default to "AI assists"; a customer whose phone or email already exists for this contractor defaults to "owner only"; the owner can switch it per customer in /owner/solicitudes. In "owner only" mode the AI's questions and replies are drafts in the owner queue (Enviar / Editar / Descartar) and nothing reaches the customer until the owner sends it. Add a migration.
- [x] Label every AI message to the customer as "automatic assistant of {contractor}" in the customer's language, from the first message (EU AI Act transparency).
- [x] Out of scope creates a PROPOSED decline in the owner queue. Never decline automatically.
Done when: 3 sample requests get sensible questions; for an "owner only" customer the questions wait as drafts until you send them; the out-of-scope one is waiting in the owner queue as a proposed decline.

## 8. Estimate and owner review
- [x] For clear in-scope requests, draft an estimate: price range plus high-level breakdown in the open-book lines, from the price book and templates.
- [x] Owner queue /owner/revisar: Aprobar / Editar / Rechazar (with optional referral text). Auto-send setting per service, OFF by default.
- [x] Approved estimate appears on the customer's enquiry page in their language with a button "Book a visit or video call".
Done when: an estimate you approve appears in German on the customer page with the booking button.

## 9. Visit booking
- [x] Owner offers 2 or 3 time slots by hand (visit or video call); customer picks one; both sides see the booking. No calendar integration.
Done when: the booking shows on both sides.

## 10. Visit notes to open-book quote
- [x] Owner records a voice note and photos after the visit; Claude drafts the quote using the open-book lines in CLAUDE.md, the price book and templates, plus inclusions, exclusions, risks, validity, deposit terms. Material lines show the price date.
- [x] Owner can edit every line; IVA 21% or 10% selector.
- [x] Property managers: a markup step before the quote goes to the manager's client; one approver (second approver optional field, not required).
Done when: `npm run check:quote` still gives 321.71 and the same quote built in the app totals 321.71 EUR.

## 11. Quote page and one-tap accept
- [x] Branded quote page in the customer's language, PDF copy, accept button recording name and time. Owner sees status Aceptado in the job log.
Done when: an accepted quote shows Aceptado for the owner.

## 12. Owner replies and call notes
- [x] Owner replies typed or by voice note in any language (detect the language each time, nothing to switch; usually the owner's language); the customer sees it in their language on their enquiry page. Notifications for the demo: a pre-filled WhatsApp link (wa.me) the owner taps to send from their own WhatsApp.
- [x] "Después de una llamada" voice note: Claude proposes a new quote version with the change highlighted; the owner approves before the customer sees it.
Done when: a Spanish voice note and an English typed reply both reach a test customer in Swedish, and a call note changes a quote line after approval.

## 12b. Feedback loop for self-improvement
- [x] Save the AI's draft and the owner's sent version of every estimate and quote, line by line, so edits can be counted.
- [x] When a quote is declined or expires, ask the owner for one reason: price, timing, chose someone else, other.
- [x] On an accepted job, add "Trabajo terminado". The owner answers by voice note: hours taken and any extra materials. Claude turns it into actual hours and materials beside the quoted ones; the owner confirms.
- [x] Suggestions page /owner/mejoras: e.g. "Your last 5 socket jobs took 3 h, you quote 2.5 h. Change it?" Only after at least 3 similar jobs. The owner approves each one; nothing changes by itself. Log in events.
Done when: seeded finished jobs (made-up) with longer hours produce one suggestion, and approving it changes the next draft quote.

## 12c. Owner pages in the owner's language
- [x] Move all labels and messages on /owner, /settings and /login into one texts file (like src/lib/request-texts.ts) with es, en, de, sv, fi, fr, and show them in the owner's language. Keep Spanish as the fallback.
Done when: switching the owner language to English turns every owner page into English, and back to Spanish.

## 13. Self-test kit
- [x] Create a test script file TEST_SCRIPT.md with 12 cases: each of the 6 languages, in scope and out of scope, a property manager job, a change agreed on a call. Seed whatever demo data the cases need.
- [ ] PAUSE: tell the person the demo is ready for them to run TEST_SCRIPT.md on their phone.

## Phone checks (add one line per finished step; the person does these in batches)

- Step 0: nothing to try on the phone (database tool setup only).
- Step 5: open /c/reformas-demo/solicitud, send a request in German with a video and a voice note, then log in at /login and check it is in Solicitudes and that the video and voice note play. (A request called "TEST Schritt 5" is already there.)
- Step 6: in Solicitudes, open "TEST Sprachnachricht": the text is in Spanish and "Ver original" shows the German. In Ajustes, change the owner language to English, wait a minute and reload Solicitudes: the text is in English. Change it back. Also send one voice note from your own phone (made-up content).
- Step 6b: open the request form, switch through the languages and check the new privacy note above the consent box.
- Step 7: in Revisar, open "TEST 7 Stammkunde" and send the questions, then open "TEST 7 hors sujet", add a referral and press "Rechazar y enviar". In Solicitudes, use "Ver la página del cliente" on each to check that the customer now sees them. Also send a vague made-up request yourself and answer the questions on the customer page.
- Step 8: in Revisar, open the estimate for "TEST 8 Brick", press "Editar", change a number, then "Aprobar y enviar". In Solicitudes, "Ver la página del cliente" should show the price range and the button "Book a visit or video call". Reject the one for "TEST 7 clear" with a referral. (These buttons need your login and have not been tested yet.)
- Step 9: in Solicitudes, "TEST 8 Auto" should show the booked video call on 13 January at 16:00. After approving the estimate for "TEST 8 Brick", open its customer page, press "Book a visit or video call", then offer 3 times in Revisar and pick one on the customer page. (The owner side needs your login and has not been tested yet.)
- Step 10: in Solicitudes, open a clear request, press "Presupuesto", record a visit note and press "Preparar presupuesto". Change a line, switch IVA to 10% and back, then "Aprobar y enviar" and open the customer page. (Your side needs your login: the buttons have not been tested yet.)
- Step 11: on a customer quote page press the accept button, open "PDF copy", then check that Solicitudes shows "Aceptado" with the name and time. ("TEST 8 Auto" is already accepted.)
- Step 12: in Solicitudes, answer a customer by voice, check the text and press "Enviar", then tap "Avisar al cliente": WhatsApp opens with a ready message (use your own number as the test customer). On a sent quote, record a note under "Después de una llamada", check the yellow box with the changes, then approve. (These buttons need your login and have not been tested yet.)
- Step 12b: open Mejoras: it suggests 1 h instead of 0.83 h per socket, from 3 made-up jobs. Press "Dejarlo igual" to keep the 321.71 test quote as it is ("Cambiar" makes new drafts use 1 h). In Revisar, "TEST 12b caducado" asks why the quote was lost. On the quote page of "TEST 8 Auto", check the hours under "Trabajo terminado" and confirm. (Not tested by click yet: needs your login.)
- Step 12c: in Ajustes, set "Tu idioma" to English and save: the menu and every owner page should turn English. Sign out: the login is English too. Then change back to Spanish. (The login was tested in all 6 languages; the owner pages need your login and have not been seen yet.)
- Step 13: run the 12 cases in TEST_SCRIPT.md on your phone.

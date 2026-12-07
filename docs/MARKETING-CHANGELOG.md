# PRDS AI Marketing Manager — changelog

Status words: **Complete** (built and tested), **Awaiting credentials**, **Awaiting approval**,
**Needs paid API**, **In development**, **Planned**.

## Module status

| Module | Phase | Status |
| --- | --- | --- |
| Marketing dashboard | 2 | Complete for website enquiries and spending limits; other figures show "Not connected" until their phase |
| Integrations & settings | 2 | Complete: connection list, real server test, spending limits. Needs the server deployed (Blaze) |
| Roles and permissions | 2 | Complete in rules, server and menu |
| Lead management CRM | 3 | Complete in the Admin Panel. Automatic lead creation and daily reminders need the server deployed (Blaze); until then managers bring enquiries in by opening Leads |
| Facebook / Instagram ads | 4 | Complete and tested against a simulated Meta server. **Awaiting credentials**: needs Blaze, the server deployed, and the Meta token and app secret stored in Secret Manager |
| AI marketing assistant | 5 | Complete and tested against a simulated Claude API. **Needs paid API**: Blaze, the server deployed, and a prepaid Claude API key in Secret Manager |
| AI image studio | 6 | Complete and tested against a simulated Gemini API. **Needs paid API**: Blaze, the server deployed, and a Gemini API key in Secret Manager |
| Social content studio, content calendar | 7 | Complete and tested against simulated Meta and Claude APIs. **Awaiting credentials**: publishing needs Blaze, the server deployed and Meta publishing permissions; drafts and the calendar work now |
| AI reel & video studio | 8 | Complete and tested against simulated Kling, Sarvam, Claude and Cloudinary, with real ffmpeg. **Needs paid API**: Blaze, the server deployed, and Kling and Sarvam keys in Secret Manager; scripts can be written and saved now |
| WhatsApp manager | 9 | Complete and tested against a simulated WhatsApp Cloud API. **Awaiting credentials**: Blaze, the server deployed, the number on the WhatsApp Business Platform, a token with WhatsApp permissions and the webhook. Contacts and greeting drafts work now |
| Campaign analytics, reports, automation centre | 10 | Complete and tested against simulated Claude and Google Analytics APIs. **Awaiting credentials**: Blaze and the server deployed; Google Analytics needs the server account added as a Viewer (optional) |

## 2026-12-07 — Phase 10: analytics, reports, automation centre

- **Campaign analytics** (Advertising → Campaign analytics, every admin role): new leads per day, leads by source, the
  funnel, won/lost, spending by service from the cost ledger, cost per Facebook/Instagram lead and per won lead, lifetime
  results of each campaign from Meta Insights, content made and WhatsApp conversations, and website visits from Google
  Analytics 4. Periods: last 7 days, this month, last month, last 3 months, this year (India time). CSV download.
  A source that is not connected says so; nothing is estimated.
- **Marketing reports** (Reports & setup → Marketing reports): Claude Haiku writes the headline, highlights, problems and
  next steps from the figures only (about ₹0.50, confirmed first, inside the Claude limit); the tables are built straight
  from the data. Save as PDF (browser print), Excel (CSV) or Markdown. Assistant drafts are listed here too.
- **Automation centre** (admins): ten jobs with on/off switches and their last run. Safety jobs (enquiries become leads,
  ad spending guard) always stay on. Weekly (Mondays) and monthly (1st) reports run at 9 am inside the existing daily job,
  off until switched on. The AI rating and WhatsApp switches are the same ones as before, shown in one place.
- **Google Drive dropped:** a server account has no storage space in a personal Google Drive, so saving reports there
  would need a paid Workspace shared drive. PDF and Excel downloads cover the same need.
- Tests: `analyticsCore.test.ts`, `scripts/test-analytics.mjs` (fake Claude and Google), new rule tests.

## 2026-12-07 — Phase 9: WhatsApp manager

- **Inbox** (Leads & enquiries → WhatsApp manager): conversations from the webhook (Meta's signature checked on every call),
  unread counts, delivery ticks. Free replies inside the 24-hour window; after that, an approved template with its cost shown
  and confirmed. Anyone who writes in for the first time becomes a lead (source WhatsApp), unless they already are one.
- **Contacts:** import from the phone (.vcf from iPhone or Android, or CSV). Each person is marked "Agreed" only when ticked,
  with a note of how they agreed; nothing is sent on import. STOP / UNSUBSCRIBE opts a person out of everything (confirmed to
  them for free), START opts them back in.
- **Festival greetings:** upcoming festivals from the content calendar, an image from the library, groups to send to and a
  phone preview. The team drafts and sends for approval; only an admin sends, after seeing the number of people and the cost,
  which the server checks again. At most 300 per greeting; the WhatsApp monthly limit is reserved first.
- **Templates & settings:** templates synced from Meta; PRDS's three starter templates submitted for review (free).
  Thank-you on new enquiries (utility, about ₹0.25) and the free auto-reply are both off until an admin switches them on.
- Server rules: marketing only to contacts who agreed; utility only to leads or contacts who agreed; sales staff only to
  their own leads and never marketing; a failed delivery releases its charge.
- Tests: `whatsappCore.test.ts`, `scripts/test-whatsapp.mjs` (fake WhatsApp Cloud API), new rule tests.

## 2026-12-07 — Phase 8: AI reel & video studio

- **Reel studio** (AI & content → AI reel & video studio), in four steps: idea, scenes and clips, voice and music, put it together.
- **Storyboard with Claude** (Haiku, about ₹0.50): scenes with a camera shot, words on screen and a voiceover line, plus a
  caption and hashtags. Voiceover in English, Telugu or Hindi.
- **Clips with Kling** (`functions/src/reels.ts`): one 5-second 9:16 clip per press, after a confirmation showing about ₹40.
  A library photo (for example a real site photo) is animated image-to-video. Pressing again while a clip runs, or for a shot
  that already has a clip, does nothing. Server-side monthly video cap and a daily limit of 8 clips per person. Clips Kling
  cannot make are not charged. Finished clips are copied to Cloudinary because Kling's links expire.
- **Voiceover with Sarvam** Bulbul v3 (about ₹0.75 for a 25-second reel); unchanged lines reuse the saved voiceover free.
- **Music:** upload your own licensed track; it plays softly under the voice.
- **Put it together** (free): ffmpeg in a Cloud Function joins the clips at 1080 × 1920, 30 fps, with the words on screen
  and the PRDS mark (drawn in the browser with the site's fonts), the voice and music mixed, and a 3-second end card with
  logo, services, tagline, phone and Instagram. The reel is saved to Cloudinary to download or post.
- Rules: the team edits only the script; clips, voice, video, cost and status are written by the server.
- Tests: `reelsCore.test.ts` (including a real ffmpeg render), `scripts/test-reels.mjs`, and new rule tests.

## 2026-12-06 — Phase 7: social content studio and content calendar

- **Social posts** (AI & content → Social content studio): drafts with an image from the library, caption, hashtags,
  Facebook and/or Instagram, and a date and time. Live preview. **Write with Claude** suggests a caption and hashtags
  (Haiku, about ₹0.10, inside the Claude limit; describes only what it is told).
- **Approval:** the team saves drafts and sends them for approval. Only a super admin or admin can approve
  (scheduled) or publish now, with a confirmation naming where it will appear. Rules stop anyone else setting a
  status past "review"; approved posts are read-only until taken back to draft.
- **Publishing** (`functions/src/social.ts`): Facebook Page photo post and Instagram container + publish, with the Page
  token. Due posts are published by the existing 15-minute job (no extra scheduler). A partial failure keeps what worked
  and a retry publishes only the rest. Every approval and publish is in the audit log.
- **Content calendar:** month view with built-in festivals (Indian and Telangana, 2026–27; Islamic dates marked "may
  shift"), studio events (team-editable) and every post by status. Click a day to plan; drag drafts to move them.
  Phones get an agenda list. Festival cards on the posts page start a festival post in one tap.
- Approved ideas from the AI assistant can be turned into post drafts.
- Tests: 6 unit, 6 end-to-end (fake Meta and Claude), 1 rules test.

## 2026-12-06 — Phase 6: AI image studio (Nano Banana 2.1)

- Admin Panel → AI & content → AI image studio: pick a kind (architecture, interiors, landscape, furniture, festival, other),
  describe it (with ready ideas), choose 1:1, 4:5, 9:16 or 16:9, Standard (1K) or High (2K), optionally a starting photo
  and, for festivals, greeting words.
- Server `marketingImageGenerate`: Gemini key from Secret Manager, 20 images per person per hour, reserve then real cost
  against the monthly image limit (₹400 by default). Refused images still record the tokens Google charged.
- The person adds the PRDS logo (full, white or dark mark), corner and tagline in the browser for free, then saves to
  Cloudinary (library) or discards. `marketingImageDecide` records it; only Cloudinary addresses are accepted.
- Integrations: Image generation **Test connection** (free). New rules for `marketingImages` (read-only for the team).
- Your own photos: **Upload photos** in the library adds site photos or images from other AI tools (Cloudinary, free).
  The team writes these entries directly (rules allow only source upload/design, Cloudinary URLs, cost 0, own uid).
- **Design a branded post**: any photo becomes a 4:5, 1:1 or 9:16 post with logo, studio name, services and tagline on
  top, the photo, a headline and description in the middle, and @reddydesignstudio and +91 88860 23222 at the bottom.
  Charcoal or ivory colours. Drawn in the browser (free); saved to the library or downloaded.
- Tests: 7 unit, 6 end-to-end against a fake Gemini server, rules tests for the library.

## 2026-12-06 — "Dream space quiz" lead form

- The lead form the ads editor creates on the Facebook Page is now a short quiz: what we're designing, style,
  stage, help needed, budget, start time, city, name, phone, best time to call. Higher-intent form (review step).
- Answers map to the CRM (project type, service, budget, start, city); style, stage and call time go in the lead's notes.
- Thank-you page links to /projects. Created only when an admin presses "Create this form on my Page" (needs functions).

## 2026-12-07 — Phase 5: AI marketing assistant (Claude)

- **Assistant page** (AI marketing assistant menu item): chat in plain language, with starter questions from the
  brief grouped as Leads, Ads, Content and Plans & reports. Each answer shows what Claude looked at or saved
  (with links) and its cost. Chats are private to the person who started them.
- **What Claude can do**: read leads (never phone numbers or emails), lead counts, ad results synced from Meta and
  spending limits; save drafts only: a campaign draft (never sent to Meta), content ideas (posts, Reel scripts,
  Stories, image concepts, festival greetings) and written reports. There is no tool to publish, activate,
  change a budget, send a message or delete.
- **Idea library**: approve, reject or undo each suggestion; copy captions. Approved ideas feed the content
  calendar (Phase 7) and image/reel studios (Phases 6 and 8).
- **Reports**: drafts written by the assistant, readable and downloadable (.md). PDF/Excel arrive in Phase 10.
- **AI lead qualification**: new leads are rated Hot, Warm or Cold with a score, reasons and questions for the
  first call (Claude Haiku 5.5, about ₹0.05 a lead). It only fills an empty rating; the team's rating always
  wins and leads are never rejected. "Ask AI to rate" and "Use this rating" on the lead page. Switch automatic
  rating off in Integrations.
- **Cost and safety**: Claude Sonnet 5.5 for chat; every call reserves its cost against the Claude monthly limit
  (₹500) first and records the real cost from token usage; at most 6 steps per answer, 30 messages per chat,
  30 messages per person per hour. The key lives in Secret Manager only.
- Integrations: "Test connection" for Claude lists the available models (free, no message sent).
- Tests: 27 unit, 25 rules, 26 end-to-end (emulators with a fake Claude API and fake Meta; no credits used).

## 2026-12-06 — Phase 4: Facebook and Instagram ads (Meta Marketing API v27.0)

- **Ads page** (Facebook ads and Instagram ads menu items): monthly budget meter (spent, committed, free),
  this month's results from Meta (spend, reach, clicks, leads, cost per lead), campaigns by state
  (Draft, Ready for approval, Active, Paused, Archived), and campaigns made directly in Meta shown read-only.
- **Campaign editor** in five steps: audience (Hyderabad areas with radius, ages, Facebook/Instagram),
  budget and dates, ads (image upload, headline, main text, "Get quote" button), lead form (pick or create
  the standard PRDS form), review with Meta's own ad previews. Starts from the brief's campaign:
  "PRDS – Luxury Villa Architecture – Hyderabad", ₹2,000 over 30 days, ages 30–60, two ads.
- **Safety, all enforced on the server**:
  - "Send to Meta" creates the campaign, ad set and ads **paused**, every time.
  - Only a super admin can approve, and must retype the budget. Approval is refused if this month's spend
    plus every live campaign's unspent budget plus this one would pass the monthly Meta limit (₹2,000).
  - An hourly guard reads real spend from Meta and pauses every active campaign at 98% of the limit,
    with a warning at the alert percentage. Budgets are never raised by the system.
  - The Meta token and app secret live in Secret Manager only; every call carries an appsecret_proof.
- **Lead forms → CRM**: new Meta leads are fetched every 15 minutes (and on demand) and become CRM leads
  once each, with source Facebook or Instagram and the ad name. No webhook or public endpoint is needed.
- **Integrations page**: Meta IDs (super admin) and a real connection test listing each check.
- **Fix**: server functions were being created in us-central1 instead of asia-south1 (the region setting
  ran after some functions were defined). Now set first in `functions/src/init.ts`.
- Tests: 21 unit, 23 rules, 17 end-to-end against the Firebase emulators and a fake Meta server.
  No real ads were created and no money was spent.

## 2026-12-06 — CRM and dashboard redesign

Requested after Phase 3 went live: the board scrolled sideways and the screens felt plain.

- **Board**: five colour-coded lanes (New, In talks, Site visit, Proposal, Closed) that fit one screen with no
  sideways scrolling; lanes with two stages show both as drop areas. Cards show avatar, source, hot/warm/cold,
  attention alerts, one-tap call/WhatsApp/email and a "Next stage" button; ⋯ menu moves to any stage. Phones get lane tabs.
- **Leads page**: clickable headline tiles (open, need attention, hot, won) and a pipeline bar with stage chips that filter.
  The list view drops columns instead of scrolling sideways, and becomes cards on phones. Board is the default view.
- **Lead page**: colour header, clickable stage tracker, Mark as lost / Reopen, Hot/Warm/Cold buttons,
  quick follow-up dates (tomorrow, 3 days, next week), and a colour history timeline.
- **Marketing dashboard**: four headline tiles, a lead pipeline chart, ad budget card, spending bars, and the
  not-yet-connected figures grouped by phase in one compact card instead of 20 empty tiles.
- Marketing pages use the full screen width (other admin pages unchanged).
- Stage colours were checked for colour-blind separation; every colour also has a text label.
- No data, rules or server changes.

## 2026-12-06 — Phase 3: Lead CRM and website enquiries

- Website: the enquiry form now also records where the visitor came from (first page, the page
  before enquiring, referrer, UTM tags, Facebook/Google click flags), in a separate
  `enquiryAttribution` document. If it cannot be saved the enquiry still goes through.
- Lead CRM (Admin Panel → Marketing → Lead management CRM): lead IDs `PRDS-L-0001`, table with
  search, filters and sorting, Kanban board (drag and drop, or a status menu on phones), lead page
  with editing, status, rating (hot/warm/cold), assignment, follow-up date, "mark contacted",
  notes and full history, a form for phone/walk-in/referral leads, and a download that opens in
  Excel.
- Website enquiries become leads: each enquiry becomes exactly one lead. Before Blaze this
  happens when a super admin, admin or marketing user opens Leads; after deployment the server
  does it the moment the enquiry arrives.
- Duplicates (same phone or email) are flagged on the newer lead; nothing is merged, rejected or
  deleted automatically.
- Sales staff see and work only on leads assigned to them; viewers do not see leads.
- Dashboard: leads in the CRM and how many reached qualified, site visit, proposal and won.
- Server (after Blaze): `marketingLeadFromEnquiry`, `marketingLeadAttribution`, and
  `marketingLeadReminders` (9:00 India time daily: follow-ups due, leads not contacted within
  24 hours, shown in the Admin Panel; no messages are sent to customers).
- Tests: 22 rules checks, 12 server logic checks, 9 end-to-end server checks.

## 2026-12-06 — Phase 2: marketing foundation

- New Admin Panel section "PRDS AI Marketing Manager" with all 14 modules in the menu; planned
  modules are marked "Soon" and say what they are waiting for.
- Marketing dashboard: website enquiries by period with comparison, monthly limits, spending
  recorded by the server; CSV download. No invented figures.
- Integrations & settings: status of 11 services, a real server connection test, monthly spending
  limits (super admin only), alert percentage.
- Roles: `super_admin`, `admin`, `marketing`, `sales`, `viewer` on `admins/{uid}`. Existing admins
  are unaffected.
- Server (Cloud Functions, `functions/`): integration status and test, budget status, audit log
  of every change to spending limits, and the spending-cap check every paid call will use.
- Security rules for the new collections; browsers can never write integration status, the cost
  ledger, the audit log or approvals.
- Tests: 17 rules checks, 7 cap-logic checks, 7 end-to-end server checks; new pull-request
  check workflow.
- Not deployed: needs the Blaze upgrade and the owner's approval (docs/MARKETING-SETUP.md).

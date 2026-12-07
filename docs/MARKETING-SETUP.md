# PRDS AI Marketing Manager — setup

The marketing system lives in the existing Admin Panel (`/admin/marketing/...`) and adds a small
server, **Cloud Functions**, in the website's Firebase project. The server holds every API key and
makes every paid call; the browser never sees a key.

Architecture and decisions: see the Phase 1 architecture document (shared in the project).
What is finished and what is waiting: [MARKETING-CHANGELOG.md](MARKETING-CHANGELOG.md).

## 1. Development and testing (free, nothing live)

All development runs on the **Firebase emulators** on a computer, with fake accounts and no
real money, customers or ads.

```bash
npm install
npm install --prefix functions
npm run test:rules        # database security rules (17 checks)
npm test --prefix functions   # spending-cap logic (7 checks)
npm run test:functions    # server functions end to end on the emulators (7 checks)
```

Java 21 is needed for the emulators. To click around the Admin Panel against the emulators:
run `npx firebase-tools emulators:start --project demo-prds --only auth,firestore,functions`
in one terminal and `VITE_USE_EMULATORS=1 npm run dev` (with the Firebase values in `.env.local`)
in another.

Later phases use Meta's test ad account and WhatsApp test number in this setup, never real ones.

## 2. Moving the website's Firebase project to Blaze (owner, once)

Cloud Functions need the Blaze (pay-as-you-go) plan. Expected Firebase cost at this size: ₹0–100
a month. Approved by the owner on 6 Dec 2026.

1. Firebase console → the website project → **Upgrade** → choose Blaze → link or create a billing
   account.
2. **Budget alert:** Google Cloud console → Billing → Budgets & alerts → Create budget → this
   project, ₹500 a month, alerts at 50%, 80% and 100%. Alerts warn; they do not stop spending.
3. **Spend cap on Cloud Functions** (Firebase preview feature): Firebase console → Settings →
   Usage and billing → Details & settings → Service-level spend caps → Cloud Functions → ₹200.
   At the cap the functions pause until the 1st of next month. Do the same for the Gemini API
   when image generation is added (Phase 6).
4. Never turn on auto-reload for prepaid providers (Claude, Kling): top them up by hand each month.

## 3. Deploying the server and rules (after the owner approves the pull request)

From a computer signed in with `npx firebase-tools login` as a project owner:

```bash
npm install --prefix functions
npx firebase-tools deploy --project <website-project-id> --only firestore:rules,functions:marketing
```

- The new rules keep every existing admin working exactly as before (an admin with no `role` is a
  super admin).
- Functions run in `asia-south1` (Mumbai), at most 3 copies each, 256 MB, 60 seconds.
- Merging the pull request publishes the new Admin Panel section through GitHub Pages as usual.
  Until the server is deployed, the Integrations page says the server is not deployed.
- The rules can be deployed on their own before Blaze (`--only firestore:rules`); the Lead CRM
  and enquiry tracking need them. Deploy rules before, or together with, merging the Phase 3
  pull request.
- Scheduled jobs: daily lead reminder, hourly Meta budget guard, Meta lead poll every 15 minutes.
  That is exactly the 3 Cloud Scheduler jobs a billing account gets free; a 4th job costs about $0.10 a month.

## 4. Roles

Set in the Firebase console → Firestore → `admins/{uid}` → add a string field `role`:

| Role | Can do |
| --- | --- |
| `super_admin` (or no role) | Everything, including spending limits and, later, approving ads and spending |
| `admin` | Website editing and all marketing work, but not spending limits |
| `marketing` | Content, campaigns and creative work; no website editing |
| `sales` | Enquiries and assigned leads; WhatsApp |
| `viewer` | Dashboard, analytics and reports, read only |

A misspelt role gives no access at all, never full access.

## 5. Secrets

API keys are stored only in Google Secret Manager and added phase by phase with
`npx firebase-tools functions:secrets:set NAME`. Never put a key in this repository, in
`.env` files that are committed, or in GitHub Actions variables (those are public in the built site).

### Meta (Phase 4)

Run these yourself; paste the values only into the terminal prompt, never into chat or a file:

```bash
npx firebase-tools functions:secrets:set META_SYSTEM_USER_TOKEN --project <website-project-id>
npx firebase-tools functions:secrets:set META_APP_SECRET --project <website-project-id>
```

- Token: the `prds-server` system user token (Business settings → System users). App secret:
  developers.facebook.com → PRDS Marketing Manager → App settings → Basic.
- Then deploy functions, open Admin Panel → Integrations, save the IDs and press **Test Meta connection**.
- Optional extra safety: set an account spending limit in Meta (Billing → Payment settings).
- API version: Graph v27.0 (`functions/src/metaCore.ts`, `GRAPH_VERSION`). Meta retires a version
  about two years after release; update the constant and run the tests when it does.

### Claude (Phase 5)

1. Create an account at console.anthropic.com, buy prepaid credits (for example $5) and leave auto-reload **off**.
   Optionally set a monthly spend limit there too.
2. Create an API key and store it yourself (paste it only at the terminal prompt):

```bash
npx firebase-tools functions:secrets:set ANTHROPIC_API_KEY --project <website-project-id>
```

3. After deploying functions, Integrations → Claude API → **Test connection** (lists models; costs nothing).

- Models: `claude-sonnet-5-5` (chat) and `claude-haiku-5-5` (lead rating), set in `functions/src/assistantCore.ts`
  with their prices. Rupee costs use `USD_TO_INR` (92, slightly above market so the ledger never under-counts).
- The Claude monthly limit in Integrations stops every Claude call once reached, including automatic lead rating.

### Publishing to Facebook and Instagram (Phase 7)

Uses the same Meta token as Phase 4. Before the first publish:

1. developers.facebook.com → PRDS Marketing Manager → Use cases: add **Manage everything on your Page** and
   **Manage messaging & content on Instagram**, so the app has `pages_manage_posts`, `pages_read_engagement`,
   `instagram_basic` and `instagram_content_publish`. Then generate a new system user token with these added and store it again
   (`functions:secrets:set META_SYSTEM_USER_TOKEN`).
2. Business settings → System users → prds-server: the Page needs **Content**, the Instagram account **Content**.
3. Integrations → Meta: the Instagram account ID must be saved.

Approved posts are published by `marketingMetaLeadsPoll` (every 15 minutes), so a scheduled post goes out within
15 minutes of its time. "Publish now" posts immediately.

### Gemini image generation (Phase 6)

1. In Google AI Studio (aistudio.google.com), create an API key in a Google Cloud project **with billing on**
   (Nano Banana 2.1 has no free tier). Set a budget alert on that billing account too.
2. Store the key yourself (paste it only at the terminal prompt):

```bash
npx firebase-tools functions:secrets:set GEMINI_API_KEY --project <website-project-id>
```

3. After deploying functions, Integrations → Image generation → **Test connection** (reads the model details; costs nothing).

- Model `gemini-nano-banana-2.1`, set in `functions/src/imagesCore.ts`. Image tokens are counted at $60 per million
  (the older, higher rate) so the ledger never under-counts; lower `RATES_USD.image` once a real bill confirms the rate.
- Each image reserves ₹8 (1K) or ₹12 (2K) against the image limit, then records the real cost from Gemini's token counts.
- Images are made only when someone presses **Make image**. Saved images go to Cloudinary (the same unsigned preset as
  website photos); the PRDS logo and tagline are drawn in the browser, not by the AI.

### WhatsApp Business Platform (Phase 9)

1. In Meta Business Suite → WhatsApp Manager, add the studio number (+91 88860 23222) to the portfolio's WhatsApp Business
   Account. If the number is on the WhatsApp Business app today, choose "coexistence" so the phone app keeps working.
   Set the display name (Prashanth Reddy Design Studio) and wait for Meta to approve it. Add a payment method in INR.
2. Give the system user **prds-server** the WhatsApp account (Full control of messages) and add the permissions
   `whatsapp_business_messaging` and `whatsapp_business_management` to the app; generate a new system-user token that
   includes them and store it again as `META_SYSTEM_USER_TOKEN`.
3. Store a verify token you make up (any long random text), at the terminal prompt:

```bash
npx firebase-tools functions:secrets:set WHATSAPP_VERIFY_TOKEN --project <website-project-id>
```

4. After deploying functions: Meta app → WhatsApp → Configuration → Webhook URL
   `https://asia-south1-<website-project-id>.cloudfunctions.net/marketingWaWebhook`, the same verify token, subscribe to **messages**.
5. Admin Panel → WhatsApp manager → Templates & settings: enter the phone number ID, WhatsApp Business Account ID and
   Meta app ID, press **Test connection**, then **Submit PRDS templates** (free; Meta reviews them).

- Prices recorded per delivered template (India, 2026): marketing ₹1.10, utility ₹0.25. Replies within 24 hours of the
  person's last message are free. A super admin can change the recorded prices after the first bill.
- Marketing messages (festival greetings) go only to contacts marked "Agreed", never to anyone who replied STOP, at most
  300 people per greeting, and only after an admin confirms the count and cost. The WhatsApp monthly limit is checked first.
- The enquiry thank-you and the auto-reply are off until an admin switches them on.

### Kling video clips and Sarvam voiceover (Phase 8)

1. **Kling:** on the Kling AI developer platform (app.klingai.com/global/dev), buy a small **prepaid** resource pack
   (no auto top-up) and create one API key (it starts with `api-key-kling-`). Leave the IP allowlist off.
2. **Sarvam:** on dashboard.sarvam.ai, add prepaid credits and create an API subscription key.
3. Store both yourself (paste each only at the terminal prompt):

```bash
npx firebase-tools functions:secrets:set KLING_API_KEY --project <website-project-id>
npx firebase-tools functions:secrets:set SARVAM_API_KEY --project <website-project-id>
```

4. After deploying functions: Integrations → Video generation → **Test connection** (lists one Kling task; free) and
   Voiceover → **Test connection** (reads the word "Namaste"; about 2 paise, recorded in the ledger).

- Clips: 5 seconds, 9:16, `kling-v3` standard mode, image-to-video when a library photo is chosen, otherwise text-to-video.
  Each clip is started only by pressing **Make clip** and confirming the price; one person can start at most 8 a day.
  Each finished clip is recorded at **₹40** (Kling's list price is about US$0.42). Failed clips are not recorded.
- Model, mode, base address, price per clip and daily limit can be changed by a super admin in the Firestore document
  `marketingSettings/video` (`klingModel`, `klingMode` std|pro, `klingBase`, `inrPerClip`, `dailyClipLimit`).
  Check the first Kling bill and set `inrPerClip` to the real figure.
- Voiceover: Sarvam Bulbul v3 at ₹30 per 10,000 characters; unchanged lines reuse the saved voiceover for free.
- Putting the reel together runs ffmpeg inside a Cloud Function (2 GiB memory, up to 9 minutes) and costs only the
  normal Cloud Functions usage, which is well inside the free tier for a few reels a month.
- Finished clips, voiceovers and reels are stored on Cloudinary (free plan: videos up to 100 MB each).

### Google Analytics 4 (Phase 10, optional, free)

The server reads Google Analytics with its own Google account, so no key or password is stored.

1. After the functions are deployed, find the server account: Google Cloud console → IAM → the account named
   `<project-number>-compute@developer.gserviceaccount.com` (the default compute service account used by the functions).
2. In Google Analytics: Admin → Property access management → **+** → add that email as **Viewer**. Untick "Notify".
3. In the Google Cloud console for the website project, enable the **Google Analytics Data API** (free).
4. In the Admin Panel: Advertising → Campaign analytics → Website visits → enter the property ID (Admin → Property
   details, a number such as 412345678) → **Save and test**. Figures appear only after the test passes.

Reports are not saved to Google Drive: a server account has no storage in a personal Drive. Use **Save as PDF** or
**Excel (CSV)** on each report instead.

### Credit alerts: email and phone notifications

Every hour the server checks the balance of each prepaid service (Claude, Gemini, Kling, Sarvam and the Meta ad
account). When one drops to about 20%, or runs out, the owner gets an email and a phone notification that say where
to top up, what to buy and which login the account uses. Nothing is ever bought automatically.

- Kling is read live from its account. Claude, Sarvam and Meta have no balance API: enter the balance once in
  Admin → Integrations → **Credits & alerts**, and the app subtracts what it spends. A service that refuses a request
  for lack of credit is marked "used up" straight away.
- Gemini has no prepaid balance; its limit is the monthly spend cap in AI Studio.

**Email (once, after Blaze):**

1. The Gmail account that sends the alerts needs 2-Step Verification on. Then open Google Account → Security →
   **App passwords**, create one named "PRDS alerts" and keep it in your password manager.
2. `npx firebase-tools functions:secrets:set GMAIL_APP_PASSWORD --project <website-project-id>` and paste it there.
3. In Admin → Integrations → Credits & alerts → **Where alerts go, and which login each account uses**: enter the sending Gmail address, the address that
   receives alerts, and the login email of each account. Save, then press **Send a test alert**.

**Phone notifications:**

1. The Web Push key (Firebase console → Project settings → Cloud Messaging → Web Push certificates) is public and is
   set as the GitHub Actions variable `VITE_FCM_VAPID_KEY`.
2. On the phone, open the Admin Panel, go to Credits & alerts and press **Turn on notifications on this device**.
   On iPhone, first add the Admin Panel to the Home Screen (Share → Add to Home Screen) and open it from there.

### AI presenter (Kling Avatar + Sarvam)

Admin → AI reel studio → **AI presenter**. Uses the same `KLING_API_KEY` and `SARVAM_API_KEY`; nothing new to set up.

1. Make a portrait in the Image studio (kind **AI presenter**, 9:16, about ₹6). Use an invented person, not a real one
   unless they have agreed in writing.
2. Save a presenter: name, photo, voice, usual language (free).
3. Write a script of up to about a minute and press **Make talking video**. The confirm step shows the Kling and Sarvam
   balances, this video's cost and what is left after it.

- Cost: Kling Avatar 0.4 units a second at 720p (0.8 at 1080p), recorded at ₹9.20 a unit (override with
  `marketingSettings/video.inrPerUnit`). A 30 second video is about 12 units, ≈ ₹110, plus about ₹1.50 of voice.
- Four talking videos per person per day. If Kling fails, the video is not charged; only the voice is.
- Every video gets an "AI presenter" badge on screen. Keep "AI presenter" in the caption when posting.

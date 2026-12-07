# Data model and security

All content lives in Cloud Firestore. Photos are stored in Cloudinary; Firestore only stores their addresses. Every document also has `createdAt` and `updatedAt` timestamps set by the server.

| Collection | Purpose | Who can read | Who can write |
|---|---|---|---|
| `admins/{uid}` | Accounts allowed into the dashboard. Fields: `email` (string). | The account itself; admins can list | Nobody from the website (Firebase console only) |
| `settings/site` | Studio name, tagline, short intro, footer line, share image, SEO titles and descriptions per page (`seo` map). | Everyone | Admins |
| `settings/pages` | `visible`: map of page → true/false (projects, services, about, team, furniture, testimonials, contact, privacy). Home is always On. | Everyone | Admins |
| `settings/social` | `platforms`: list of `{id, label, url, enabled}`. Add more platforms freely. | Everyone | Admins |
| `content/{page}` | Editable text for `home`, `about`, `furniture`, `team`, `contact`, `privacy`. | Everyone, if the page is On (home always) | Admins |
| `projects/{slug}` | One project. The document id is its web address. | Everyone, if `status == "published"` and the Projects page is On | Admins |
| `services/{slug}` | One service. | Everyone, if `visible` and the Services page is On | Admins |
| `team/{id}` | One team member. | Everyone, if `visible` and the Team page is On | Admins |
| `testimonials/{id}` | One testimonial. | Everyone, if `visible` | Admins |
| `locations/location-1`, `location-2` | The two contact locations. | Everyone, if `visible` and the Contact page is On | Admins |
| `enquiries/{id}` | Contact form submissions. | Admins only | Anyone may **create** one that passes validation; only admins can update or delete |

## PRDS AI Marketing Manager collections

Roles come from the optional `role` field on `admins/{uid}` (`super_admin`, `admin`, `marketing`, `sales`, `viewer`; none = `super_admin`). Website content can be changed by `super_admin` and `admin` only. Every admin role can read enquiries; `super_admin`, `admin` and `sales` can change them.

| Collection | Purpose | Who can read | Who can write |
|---|---|---|---|
| `marketingSettings/budgets` | Monthly spending limits in rupees per service, and the alert percentage | Every admin role | `super_admin` only, validated field by field |
| `marketingIntegrations/{id}` | Connection status after a real test | `super_admin`, `admin`, `marketing` | Server only |
| `marketingCostLedger/{id}` | Every paid call: `provider`, `month` (IST), `amountInr`, `status` (reserved, settled, cancelled) | `super_admin`, `admin`, `viewer` | Server only |
| `marketingCostLocks/{id}` | Internal: keeps two paid calls from passing the cap together | Nobody | Server only |
| `marketingAuditLogs/{id}` | Who changed what, when (e.g. spending limits) | `super_admin`, `admin` | Server only |
| `marketingApprovals/{id}` | Actions waiting for a person, e.g. `activate-{campaignId}` (status pending → approved) | `super_admin`, `admin`, `marketing` | Server only |
| `enquiryAttribution/{enquiryId}` | Where a website enquiry came from: first page, page before enquiring, referrer, UTM tags, Meta/Google click flags. Saved by the visitor's browser right after the enquiry | Every admin role | Visitors: create once, for an enquiry that exists |
| `marketingLeads/{PRDS-L-0001}` | Lead CRM: contact details, requirement, `source`, `campaign`, `attribution`, `enquiryId`, `status` (NEW → WON/LOST), `temperature`, `assignedTo`, `followUpAt`, `lastContactAt`, `duplicateOf` | `super_admin`, `admin`, `marketing`; `sales` only leads assigned to them | Same roles; `sales` cannot reassign. Only `super_admin` can delete |
| `marketingLeads/{id}/activities/{id}` | History: created, status, note, assigned, follow-up, contacted, edited, duplicate | As the lead | Add only; never edited or deleted |
| `marketingCounters/leads` | Next lead number (`next`), only ever +1 | Lead roles | Lead roles, +1 at a time |
| `marketingLeadLinks/{enquiryId}` | Which lead an enquiry became, so each enquiry becomes exactly one lead | `super_admin`, `admin`, `marketing` | Create once, only pointing at a lead made from that enquiry |
| `marketingNotifications/{id}` | In-app reminders: new lead, follow-up due, not contacted in 24 h | Lead roles | Server creates; people can only mark as read |
| `marketingSettings/meta` | Meta IDs: `adAccountId` (act_…), `pageId`, `instagramUserId`. No secrets | Every admin role | Server only (super admin through the Integrations page) |
| `marketingCampaigns/{id}` | Meta campaigns: `spec` (audience, budget, dates, ads, lead form), `state` (DRAFT, READY, ACTIVE, PAUSED, ARCHIVED), `meta` IDs and status, `insights`. `ext-{metaId}` = made directly in Meta (read-only) | `super_admin`, `admin`, `marketing`, `viewer` | Server only |
| `marketingMetaState/summary` | This month's Meta spend and results, committed budget, live campaign count | Same as campaigns | Server only |
| `marketingMetaState/leads` | Internal cursor for the lead-form poll | Same as campaigns | Server only |
| `marketingLeadLinks/meta-{leadId}` | Which CRM lead a Meta lead became (each only once) | As other lead links | Server only |
| `marketingLeads/{id}.ai` | AI rating suggestion: `temperature`, `score`, `reasons`, `askNext`, `model`, `applied` | As the lead | Server only (rules keep it unchanged on browser edits) |
| `marketingAssistantChats/{id}` | A person's chat: `uid`, `title`, `turns`, `costInr`; `messages/{id}` holds what is shown | Only the person who started it (team roles) | Server only |
| `marketingAssistantChats/{id}/private/history` | Claude's full transcript (append-only) | Nobody | Server only |
| `marketingIdeas/{id}` | Idea library: `kind` (post, reel, story, image, ad, festival), `platforms`, `title`, `caption`, `hashtags`, `visualBrief`, `aspectRatio`, `suggestedDate`, `status` (suggested, approved, rejected) | `super_admin`, `admin`, `marketing`, `viewer` | Server only (decisions through a Cloud Function) |
| `marketingImages/{id}` | Image library: `source` (ai, upload, design; missing = ai), `kind`, `idea`, `text`, `ratio`, `size`, `hasReference`, `prompt`, `model`, `costInr`, `status` (new, saved, discarded, failed), `url` (Cloudinary, when saved), `branded`, `uid` | `super_admin`, `admin`, `marketing`, `viewer` | AI images: server only. Uploads and designed posts: created by `super_admin`, `admin`, `marketing` (Cloudinary URL, cost 0, never edited) |
| `marketingReels/{id}` | AI reels: script (`title`, `brief`, `language`, `speaker`, `scenes[]` {visual, onScreenText, voiceover, imageUrl}, `caption`, `hashtags`, `musicUrl`), and server-written `clips` {index: status, url, costInr}, `voice` {url, text, language, speaker}, `videoUrl`, `status` (draft, assembling, ready, failed), `costInr`, `busy`, `error` | `super_admin`, `admin`, `marketing`, `viewer` | Script: `super_admin`, `admin`, `marketing`. Clips, voice, video, cost and status: server only |
| `marketingContacts/{waId}` | WhatsApp contacts (id = number with country code): `name`, `phone`, `tags`, `optIn` (agreed to WhatsApp), `optInNote`, `source` (import, manual, lead) | `super_admin`, `admin`, `marketing` | Same roles |
| `marketingWaThreads/{waId}` (+ `messages/{wamid}`) | Conversations: last message, `lastInboundAt` (24-hour window), `unread`, `leadId`, `optedOut`; messages in/out with status, template, cost | `super_admin`, `admin`, `marketing` | Server only |
| `marketingWaTemplates/{name__lang}` | Templates synced from Meta with status and category | `super_admin`, `admin`, `marketing` | Server only |
| `marketingWaOptOuts/{waId}` | People who replied STOP | `super_admin`, `admin`, `marketing` | Server only |
| `marketingWaBroadcasts/{id}` | Festival greetings: `title`, `template`, `params`, `headerImageUrl`, `tags`, `status` (draft, review, sending, sent, failed), counts and cost | `super_admin`, `admin`, `marketing`, `viewer` | Team: draft/review only. Sending: server (admins) |
| `marketingSettings/whatsapp` | Phone number ID, WABA ID, app ID, thank-you and auto-reply switches, prices | `super_admin`, `admin` | Server only (through the settings function) |
| `marketingReelUsage/{uid-day}` | Paid clips started per person per day | none | Server only |
| `marketingSettings/video` | Kling model, mode, base address, ₹ per clip, daily clip limit | `super_admin`, `admin` | Firestore console only |
| `marketingImageUsage/{uid-hour}` | Images made per person per hour (limit 20) | none | Server only |
| `marketingPosts/{id}` | Social posts: `title`, `caption`, `hashtags`, `platforms` (facebook, instagram), `imageUrl`, `imageId`, `ratio`, `kind`, `festival`, `scheduledFor`, `status` (draft, review, scheduled, publishing, published, failed), `approvedBy/At`, `results` (per-platform ids), `error`, `publishedAt` | `super_admin`, `admin`, `marketing`, `viewer` | Team: create/edit/delete while draft or review. Approval and publishing: server only (admins) |
| `marketingCalendarEvents/{id}` | Studio events on the calendar: `title`, `date` (YYYY-MM-DD), `note` | `super_admin`, `admin`, `marketing`, `viewer` | `super_admin`, `admin`, `marketing` |
| `marketingReports/{id}` | Reports: assistant drafts (`status: draft`, `source: assistant`) and Phase 10 reports (`status: ready`, `source` manual or auto, `markdown`, `csv`, `narrative`, `metrics`, `costInr`, `periodId`, `from`, `to`) | Same as ideas | Server only |
| `marketingJobRuns/{job}` | Last run of each automatic job: `lastRunAt`, `ok`, `summary`, `error`, `lastOkAt`, `lastErrorAt` | `super_admin`, `admin` | Server only |
| `marketingSettings/automation` | On/off switches for `leadsPoll`, `leadReminders`, `scheduledPosts`, `weeklyReport`, `monthlyReport` | `super_admin`, `admin` | Server only (Automation centre) |
| `marketingSettings/analytics` | `ga4PropertyId` | `super_admin`, `admin` | Server only |
| `marketingSettings/assistant` | `autoQualify` (rate new leads automatically) | Every admin role | `super_admin`, `admin` |
| `marketingAssistantUsage/{uid-hour}` | Messages per person per hour (rate limit) | Nobody | Server only |

## Field details

**projects** — `title` (string, required), `category` ("residential" or "commercial"), `status` ("draft" or "published"), `showInPortfolio` (bool), `featured` (bool), `featuredOrder` (number), `order` (number), `summary`, `story` (strings), `location` (string) + `showLocation` (bool), `builtUpAreaSqft` (number or null), `plotAreaSqyd` (number or null), `interiorAreaSqft` (number or null), `cost` (string) + `showCost` (bool), `services` (list of strings), `year`, `projectStatus` (strings), `cover` (image or null), `gallery` (list of images), `seoTitle`, `seoDescription` (strings).

**image** — `{ id, src, alt, caption, width, height, visible }`.

**services** — `title`, `summary`, `body`, `highlights` (list), `image`, `visible`, `order`, `seoTitle`, `seoDescription`.

**team** — `name` (required), `role`, `bio`, `image`, `links` (list of `{label, url}`), `order`, `visible`.

**testimonials** — `name`, `text` (both required), `projectId`, `projectTitle`, `date`, `image`, `visible`, `featured`, `order`.

**locations** — `label`, `address`, `phone`, `email`, `mapUrl`, `lat`, `lng` (numbers or null), `visible`, `order`.

**enquiries** — required: `fullName` (2–120 chars), `email` (valid format), `phone` (6–30 chars), `projectType` (Residential / Commercial / Other), `services` (1–6 of the listed services), `message` (10–4000 chars), `consent` (must be true), `status` ("new" on creation), `createdAt` (server time). Optional strings with length limits: `preferredContact`, `location`, `propertyStage`, `area`, `areaUnit`, `budget`, `timeline`. Admin-only: `adminNotes`. Any other field is rejected.

## How drafts and hidden pages stay private

The rules in `firestore.rules` check every read on the server. Hiding something in the website is never relied on alone: a visitor's browser cannot download a draft project, a hidden team member, an Off page's text, or any enquiry, even by calling the database directly. The website only asks for published, visible items, so its queries pass the rules.

The rules are tested automatically: `npm run test:rules` runs 11 checks against a local copy of Firestore (visitors, signed-in strangers and admins).

## Security checklist before launch

- [ ] Firestore rules from `firestore.rules` are published (Firestore → Rules).
- [ ] Only Google sign-in is enabled in Authentication. No email/password or anonymous sign-in.
- [ ] Only the studio's own accounts are in the `admins` collection.
- [ ] Authorized domains list only reddydesignstudio.com, www.reddydesignstudio.com, and the Firebase defaults.
- [ ] The Firebase project is on the Spark (free) plan. No billing account linked.
- [ ] The Cloudinary preset is limited to images in the `prds-website` folder.
- [ ] No passwords, private keys or service-account files are in the GitHub repository.
- [ ] HTTPS is enforced in GitHub Pages.
- [ ] Test: in a private window, draft projects, Off pages and /admin data are not visible.

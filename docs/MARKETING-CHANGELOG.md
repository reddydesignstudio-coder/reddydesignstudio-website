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
| Facebook / Instagram ads | 4 | Planned · awaiting Meta credentials |
| AI marketing assistant | 5 | Planned · needs paid API (Claude) |
| AI image studio | 6 | Planned · needs paid API (Gemini) |
| Social content studio, content calendar | 7 | Planned · awaiting Meta credentials |
| AI reel & video studio | 8 | Planned · needs paid API (Kling, Sarvam) |
| WhatsApp manager | 9 | Planned · awaiting WhatsApp number setup |
| Campaign analytics, reports, automation centre | 10 | Planned |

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

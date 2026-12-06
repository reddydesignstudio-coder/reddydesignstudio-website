# PRDS AI Marketing Manager — changelog

Status words: **Complete** (built and tested), **Awaiting credentials**, **Awaiting approval**,
**Needs paid API**, **In development**, **Planned**.

## Module status

| Module | Phase | Status |
| --- | --- | --- |
| Marketing dashboard | 2 | Complete for website enquiries and spending limits; other figures show "Not connected" until their phase |
| Integrations & settings | 2 | Complete: connection list, real server test, spending limits. Needs the server deployed (Blaze) |
| Roles and permissions | 2 | Complete in rules, server and menu |
| Lead management CRM | 3 | Planned |
| Facebook / Instagram ads | 4 | Planned · awaiting Meta credentials |
| AI marketing assistant | 5 | Planned · needs paid API (Claude) |
| AI image studio | 6 | Planned · needs paid API (Gemini) |
| Social content studio, content calendar | 7 | Planned · awaiting Meta credentials |
| AI reel & video studio | 8 | Planned · needs paid API (Kling, Sarvam) |
| WhatsApp manager | 9 | Planned · awaiting WhatsApp number setup |
| Campaign analytics, reports, automation centre | 10 | Planned |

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

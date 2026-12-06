# Prashanth Reddy Design Studio — website

The website and admin dashboard for **Prashanth Reddy Design Studio**, an architecture and interior design studio in Hyderabad, India. Live address: **https://reddydesignstudio.com**

*YOUR PERSONALITY! YOUR SPACE! OUR INSPIRATION!*

## Guides

| Guide | For |
|---|---|
| [docs/SETUP.md](docs/SETUP.md) | Launching the site: GitHub, Firebase, Cloudinary, GoDaddy DNS and HTTPS, step by step |
| [docs/ADMIN-GUIDE.md](docs/ADMIN-GUIDE.md) | Using the dashboard: projects, photos, pages, locations, social links, enquiries, backups |
| [docs/COST-AUDIT.md](docs/COST-AUDIT.md) | Every service used, its free limits, and what could ever cost money |
| [docs/DATA-MODEL.md](docs/DATA-MODEL.md) | Database structure, security rules and the pre-launch security checklist |
| [docs/MARKETING-SETUP.md](docs/MARKETING-SETUP.md) | PRDS AI Marketing Manager: testing, Blaze, deploying the server, roles, secrets |
| [docs/MARKETING-CHANGELOG.md](docs/MARKETING-CHANGELOG.md) | What is finished and what is waiting in the marketing system |

## How it is built

- **React + Vite + TypeScript + Tailwind CSS**, React Router.
- **Firebase Authentication** (Google sign-in) and **Cloud Firestore** on the free Spark plan. Security is enforced by `firestore.rules`.
- **Cloudinary** (free plan) for photos, with automatic resizing and modern formats.
- **GitHub Pages** hosting, published by **GitHub Actions** (`.github/workflows/deploy.yml`) on every change and once a day.
- `scripts/postbuild.mjs` writes a page file for every public address (correct titles and sharing previews), `sitemap.xml`, `robots.txt` and the `404.html` fallback.

## Folder structure

```
.github/workflows/deploy.yml   Build and publish to GitHub Pages
docs/                          Guides (setup, admin, cost audit, data model)
firestore.rules                Database security rules
public/                        Favicon and CNAME (custom domain)
scripts/postbuild.mjs          Sitemap, robots.txt and per-page meta tags
scripts/test-rules.mjs         Automated security rule tests
src/
  admin/                       Admin dashboard (loaded only at /admin)
    modules/                   One file per dashboard section
    components/                Form fields, image uploads, dialogs
  components/
    home/                      Hero, ripple carousel, process, testimonials, call to action
    layout/                    Header, mobile menu, footer
    projects/, contact/, ui/   Cards, gallery viewer, circular maps, enquiry form, shared pieces
  context/                     Sign-in state and site-wide settings
  lib/                         Data access, starter content, images, SEO, types
  pages/                       One file per public page
```

## Commands

```bash
npm install        # once
npm run dev        # local preview at http://localhost:5173
npm run lint       # code checks
npm run typecheck  # type checks
npm run build      # production build into dist/
npm run test:rules # security rules tests (needs Java for the Firebase emulator)
npm run test:functions # marketing server tests on the emulators (needs Java)
```

## Content policy

The code contains no invented business facts: no addresses, phone numbers, people, clients, awards, statistics or projects. Starter text describes services in general terms and is editable. Missing photos show clearly-labelled placeholders. Team, testimonials and locations stay hidden until the studio adds real, approved content.

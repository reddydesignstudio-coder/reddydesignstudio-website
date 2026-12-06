# Cost audit

Checked on 2 December 2026 against each provider's own pricing pages. Prices and free plans can change, so re-check once a year.

**Result: the website builds and runs at ₹0.** The only cost is the renewal of the reddydesignstudio.com domain at GoDaddy, which you already pay.

| Service | What it does here | Plan | Free limits that matter | Can it charge you? |
|---|---|---|---|---|
| GitHub (repository) | Stores the code | Free | Public repository | No |
| GitHub Pages | Hosts the website with free HTTPS | Free (public repository) | Site up to 1 GB; about 100 GB of traffic a month (soft limit); not for online shops | No. Heavy overuse may get a request from GitHub, not a bill |
| GitHub Actions | Builds and publishes the site | Free | Unlimited minutes for public repositories | No |
| Firebase Authentication | Google sign-in for admins | Spark (free) | Google sign-in is no-cost | No, while on Spark |
| Cloud Firestore | Stores text, projects and enquiries | Spark (free) | 1 GiB stored, 50,000 reads and 20,000 writes a day | No. On Spark, if a limit is reached the database pauses until it resets; you are never billed |
| Cloudinary | Stores and resizes photos | Free | 25 credits a month (1 credit = 1 GB stored, or 1 GB viewed, or 1,000 resizes); 10 MB per photo | No card is on file, so no. When limits are reached, Cloudinary asks you to upgrade |
| OpenStreetMap embed | Circular maps on the Contact page | Free, no key | Fair use | No |
| Google Maps link | "Open in Maps" button | Free standard link, no API | None | No |
| Fonts (Cormorant Garamond, Manrope) | Typography | Open source (SIL Open Font License), bundled with the site | None | No |
| Icons (Simple Icons) | Social media icons | Open source (CC0) | None | No |
| Google Search Console | Submit the sitemap | Free | None | No |

## PRDS AI Marketing Manager (approved 6 December 2026)

The owner approved moving the website's Firebase project to Blaze for the marketing server, with a ₹500 budget alert and a spend cap on Cloud Functions. Paid AI and messaging services are capped per month in the Admin Panel (Integrations & settings) and checked on the server before every call. Setup: [MARKETING-SETUP.md](MARKETING-SETUP.md).

## Not used, because they would need payment or billing

- **Firebase Storage**: since 3 February 2026 it needs the paid Blaze plan. Replaced by Cloudinary.
- **Cloud Functions / email notifications**: need Blaze. Enquiries are read in the dashboard instead.
- **Google Maps JavaScript API**: needs a billing account. Replaced by the free OpenStreetMap embed and a standard link.
- **Paid analytics, stock photos, fonts or themes**: none used.

## What could cost money in future (only if you choose)

1. **Domain renewal** at GoDaddy (already yours).
2. **Cloudinary**: if the site grows beyond 25 credits a month for several months, you could upgrade, or reduce photo sizes and remove old photos instead.
3. **Firebase**: only if someone upgrades the project to Blaze. Do not do this without a clear reason. If it is ever needed, set a budget alert first.
4. **Email alerts for new enquiries**: not included. Adding them would need either Blaze or a third-party service. Ask before adding one.
5. **Private repository**: free GitHub Pages hosting needs the repository to stay public.

## How to keep it free

- Never click "Upgrade" or "Add billing" in Firebase.
- Upload photos at sensible sizes (the dashboard shrinks very large ones automatically).
- Check Cloudinary's dashboard every few months to see credit use.

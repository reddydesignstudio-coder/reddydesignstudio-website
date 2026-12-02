# Setup and launch guide

This guide takes the website from these files to a live site at **reddydesignstudio.com**. You do not need to know how to code. Every step uses a website in your browser.

**Use a computer for this guide.** Phones work for some steps, but copying settings between websites is much easier on a computer.

You will create three free accounts: **GitHub** (stores and publishes the website), **Firebase** (database and admin sign-in) and **Cloudinary** (photos). None of them needs a card. If any page asks you to add a card or "upgrade", stop. You do not need to.

Never share passwords or recovery codes with anyone, including Claude.

---

## Step 1: Put the code on GitHub

1. Go to [github.com](https://github.com) and sign in (or create a free account).
2. Create a new repository: click **+** at the top right, then **New repository**.
   - Name: `reddydesignstudio-website` (any name works).
   - Choose **Public**. Free GitHub Pages hosting needs a public repository. No secrets are in the code, so this is safe.
   - Do not add a README. Click **Create repository**.
3. Add the files. The simplest way is to let Claude push them for you once GitHub is connected to Claude. Or, on the empty repository page, click **uploading an existing file** and drag in the contents of the project folder (everything except `node_modules` and `dist`).

## Step 2: Turn on GitHub Pages

1. In the repository, open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.

That is all. The file `.github/workflows/deploy.yml` builds and publishes the site every time the code changes, and once a day.

## Step 3: Set up Firebase (database and admin sign-in)

1. Go to [console.firebase.google.com](https://console.firebase.google.com) and sign in with the studio's Google account.
2. Click **Create a project**. Name it `prds-website`. When asked about Google Analytics, turn it **off** (not needed). Click **Create project**.
3. Your project starts on the free **Spark** plan. Leave it there. Never click "Upgrade" or "Blaze".
4. **Add a web app.** On the project home page, click the **</>** (Web) icon. Nickname: `website`. Do **not** tick "Firebase Hosting". Click **Register app**.
   - You will see a block of code with `apiKey`, `authDomain`, `projectId` and `appId`. Keep this page open; you need these four values in Step 6. They are public settings, not passwords.
5. **Turn on Google sign-in.** In the left menu open **Build → Authentication → Get started**. Under **Sign-in method**, click **Google**, switch it **On**, choose the support email, and click **Save**.
   - Do not turn on any other sign-in method. There is no public sign-up.
6. **Allow your web address.** Still in Authentication, open **Settings → Authorized domains → Add domain**, and add:
   - `reddydesignstudio.com`
   - `www.reddydesignstudio.com`
7. **Create the database.** Open **Build → Firestore Database → Create database**.
   - Choose **Standard edition** if asked.
   - Location: **asia-south1 (Mumbai)**. This cannot be changed later.
   - Start in **production mode**. Click **Create**.
8. **Add the security rules.** In Firestore, open the **Rules** tab. Delete everything there, paste the whole contents of the file `firestore.rules` from this project, and click **Publish**.

## Step 4: Set up Cloudinary (photos)

1. Go to [cloudinary.com](https://cloudinary.com) and sign up for the **Free** plan. No card is needed.
2. On the dashboard, note your **Cloud name** (a short word near the top).
3. Create an upload preset: open **Settings (gear icon) → Upload → Upload presets → Add upload preset**.
   - **Signing mode: Unsigned.**
   - **Folder:** `prds-website`.
   - **Allowed formats:** `jpg, png, webp`.
   - If you see **Incoming transformation**, set it to limit the size to 2560 × 2560 (option "Limit"). This saves free storage.
   - Save, and note the preset **name**.

About this preset: it lets the admin dashboard upload photos without a password. Someone technical who finds the preset name could upload junk images to your account. The worst outcome is that the free monthly allowance fills up; Cloudinary does not charge you, because no card is on file. If that ever happens, delete the preset and create a new one with a different name, then update the setting in Step 5.

## Step 5: Connect the settings and publish

1. In the GitHub repository open **Settings → Secrets and variables → Actions → Variables tab → New repository variable**. Add each of these (name on the left, value from Firebase or Cloudinary on the right):

   | Name | Where the value comes from |
   |---|---|
   | `VITE_FIREBASE_API_KEY` | Firebase web app: `apiKey` |
   | `VITE_FIREBASE_AUTH_DOMAIN` | Firebase web app: `authDomain` |
   | `VITE_FIREBASE_PROJECT_ID` | Firebase web app: `projectId` |
   | `VITE_FIREBASE_APP_ID` | Firebase web app: `appId` |
   | `VITE_CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
   | `VITE_CLOUDINARY_UPLOAD_PRESET` | Cloudinary preset name |
   | `VITE_SITE_URL` | `https://reddydesignstudio.com` |

   These are all public settings, so "Variables" is correct. Nothing here is a password.

2. Open the **Actions** tab, click **Deploy website** on the left, then **Run workflow**. Wait about two minutes for a green tick.
3. The site is now published, but it is built for reddydesignstudio.com, so connect the domain next.

## Step 6: Connect reddydesignstudio.com (GoDaddy)

1. In GitHub **Settings → Pages → Custom domain**, type `reddydesignstudio.com` and click **Save**.
2. Sign in to [GoDaddy](https://dcc.godaddy.com) and open **My Products → reddydesignstudio.com → DNS** (sometimes called "Manage DNS").
3. Delete any existing **A** record whose name is `@` (often a GoDaddy "Parked" record) and any **CNAME** record for `www`.
4. Add these records (Type, Name, Value; leave TTL at its default):

   | Type | Name | Value |
   |---|---|---|
   | A | @ | 185.199.108.153 |
   | A | @ | 185.199.109.153 |
   | A | @ | 185.199.110.153 |
   | A | @ | 185.199.111.153 |
   | AAAA | @ | 2606:50c0:8000::153 |
   | AAAA | @ | 2606:50c0:8001::153 |
   | AAAA | @ | 2606:50c0:8002::153 |
   | AAAA | @ | 2606:50c0:8003::153 |
   | CNAME | www | reddydesignstudio-coder.github.io (the GitHub account that owns the repository, followed by .github.io) |

5. **Wait.** DNS changes usually take under an hour but can take up to 48 hours. GitHub shows a green "DNS check successful" message when it is ready.
6. **Turn on HTTPS.** Once the DNS check succeeds, tick **Enforce HTTPS** in GitHub Settings → Pages. GitHub creates the free security certificate itself; this can take up to an hour after the DNS check passes.
7. Recommended: in GitHub **Settings → Pages**, follow GitHub's "Verify your domain" link. It stops anyone else from claiming your domain on GitHub.

## Step 7: Make yourself the admin

Admins can only be added here, in the Firebase console. Nobody can make themselves an admin from the website.

1. Open **reddydesignstudio.com/admin** and click **Sign in with Google**.
2. You will see "This account is not an admin" and an **account code**. Click **Copy**.
3. In the Firebase console, open **Firestore Database → Data → Start collection**.
   - Collection ID: `admins`
   - Document ID: paste your account code.
   - Add a field: name `email`, type string, value: your email address.
   - Click **Save**.
4. Go back to the website and refresh. You now see the admin dashboard.
5. On the dashboard's Overview, click **Install starter content**. This copies the starting text into the database so every page can be edited.

To add another admin later, repeat this step with their account code.

## Step 8: Check the live website

On a computer and on a phone:

- [ ] reddydesignstudio.com opens with a padlock (HTTPS).
- [ ] www.reddydesignstudio.com goes to the same site.
- [ ] Every menu link works. Refresh a page such as /projects; it still loads.
- [ ] /admin signs you in with Google. A different Google account sees "not an admin".
- [ ] Add a test project as a draft. It is not visible when signed out (try a private browser window). Publish it; it appears. Delete it.
- [ ] Send a test enquiry from the Contact page. It appears in Admin → Contact enquiries.
- [ ] Switch a page Off; it disappears from the menu and its address shows "page not found" when signed out. Switch it back On.
- [ ] Replace every "Placeholder" and check the privacy policy with the studio.
- [ ] Submit the sitemap at [Google Search Console](https://search.google.com/search-console): add the domain, then **Sitemaps → `sitemap.xml`**.

---

## Testing on a computer (optional, for developers)

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev                  # opens the site at http://localhost:5173
npm run lint && npm run typecheck && npm run build
npm run test:rules           # checks the security rules on a local database (needs Java)
```

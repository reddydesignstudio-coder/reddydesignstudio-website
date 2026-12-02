# Admin dashboard guide

Open **reddydesignstudio.com/admin** and sign in with the studio's Google account. There is also a small "Studio login" link at the bottom of every page. Changes appear on the website as soon as you save. There is no need to redeploy.

The dashboard works on a computer or a tablet. A computer is easiest for uploading many photos.

## Adding a project

1. **Projects & galleries → New project.**
2. Enter the **project name**. The **web address** fills in by itself (for example `/projects/lakeside-residence`). Avoid changing it after the project is published, because old shared links would stop working.
3. Choose **Residential** or **Commercial**.
4. **Photos:** click **Upload photos** in the Gallery and pick several photos at once (JPEG, PNG or WebP, up to 10 MB each; very large photos are shrunk automatically). Then:
   - click **Use as cover** on the photo that should represent the project;
   - use the **↑ ↓** arrows to set the order;
   - add **alt text** (a short description, such as "Double-height living room with timber ceiling") and an optional **caption**;
   - untick **Show on website** to hide a photo without deleting it.
5. Fill in any details you want to publish. **Every optional field that is left empty is simply not shown.**
   - Built-up area (sq. ft.), plot area (sq. yd.) and interior area (sq. ft.) are separate. The site never converts between them.
   - Location and cost are only shown if you switch on "Show the location" or "Show the cost".
6. Click **Save draft**. Drafts are only visible to admins. Click **Preview** to see the page exactly as visitors will (with a "draft" notice).
7. When it is ready, click **Save & publish**. To take it down again, click **Unpublish**; nothing is deleted.

**Hide from the Projects list** (switch "Show in the public Projects list" off) keeps a published project reachable by its direct link but leaves it out of the list.

## Homepage carousel

**Homepage featured**: add projects, set their order with the arrows, and **Save changes**. Only published projects with a cover photo look right in the carousel. You can also switch automatic sliding on or off here.

## Page text

- **Home page**: hero photo and introduction, studio introduction, section headings, the design-process stages, and the closing invitation.
- **About page**, **Imported Furniture**, and **Other page text** (Team page intro, Contact page intro, Privacy policy).
- **Services**: each service's text, image and "What it can include" list, and whether it is shown.
- In long text boxes, **leave an empty line between paragraphs**.

## Team and testimonials

Add only real, approved information. New entries start **hidden**; switch **Show** on when ready. The Team page and Testimonials page start **Off** in Page visibility; switch them On once there is content. A testimonial only appears on the homepage when **Feature on the homepage** is on.

## Contact locations (two)

**Contact locations** has Location 1 and Location 2. For each: name, address, optional phone and email, and an On/Off switch.

- The **circular map** appears only when you enter exact coordinates. To get them, open Google Maps on a computer, right-click the building, click the numbers at the top of the menu (this copies them), and paste them into **Paste coordinates**.
- The **Open in Maps** button uses the map link if you add one, otherwise the coordinates.
- No map is shown if coordinates are missing, so a wrong location is never displayed.

## Enquiries

**Contact enquiries** lists every form submission, newest first. Click one to read it, change its status (New → In progress → Closed), add private notes, or delete it. **Download as spreadsheet (CSV)** exports them all. No email alert is sent, so check this page regularly. The Overview shows how many are new.

## Page visibility

Switch any page except Home **On** or **Off**. Off removes it from the menu, footer and sitemap, and visitors who open its address see "page not found". Its content is kept and returns when switched back On. While signed in, you can still open an Off page to preview it.

## Social media

Paste the full address (starting with `https://`) for each platform and switch it **On**. Only platforms that are On *and* have a valid address appear. Use the arrows to change the order, or **Add another platform**.

## Site-wide content and SEO

Studio name (always the full name), tagline, the footer contact line, the image used when the site is shared on WhatsApp or social media, and the title and description Google shows for each page.

## Backup and recovery

**Admin settings & backup → Download backup** saves all text, projects, settings and enquiries as one file. Do this monthly and before big changes, and keep the file in Google Drive. **Restore from a backup file** puts saved content back (enquiries are not restored). Photos live safely in Cloudinary and are not affected.

The website code itself is safe in GitHub. If anything ever breaks, GitHub keeps every earlier version.

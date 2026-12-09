// Runs after "vite build". It:
//  1. reads published, public content from Firestore (the same data any visitor can read),
//  2. writes a page file for every public address, each with its own title and description,
//     so links shared on WhatsApp and pages found by Google show the right text,
//  3. writes sitemap.xml and robots.txt that list only pages that are switched On,
//  4. writes 404.html so any other address still opens the website (GitHub Pages needs this).
// If Firebase is not configured yet, it still produces a working site with the starter pages.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const DIST = 'dist'
const SITE = (process.env.VITE_SITE_URL || 'https://reddydesignstudio.com').replace(/\/$/, '')
const PROJECT = process.env.VITE_FIREBASE_PROJECT_ID
const KEY = process.env.VITE_FIREBASE_API_KEY
const STUDIO = 'Prashanth Reddy Design Studio'

const PAGES = {
  projects: '/projects',
  services: '/services',
  about: '/about',
  team: '/team',
  furniture: '/imported-furniture',
  testimonials: '/testimonials',
  careers: '/careers',
  contact: '/contact',
  privacy: '/privacy',
}
const DEFAULT_VISIBLE = { projects: true, services: true, about: true, team: false, furniture: true, testimonials: false, careers: true, contact: true, privacy: true }
const DEFAULT_SERVICES = ['architectural-design', 'interior-design', 'turnkey-construction', 'landscaping']

// FIRESTORE_EMULATOR_HOST is only used for local testing.
const HOST = process.env.FIRESTORE_EMULATOR_HOST ? `http://${process.env.FIRESTORE_EMULATOR_HOST}` : 'https://firestore.googleapis.com'
const BASE = `${HOST}/v1/projects/${PROJECT}/databases/(default)/documents`

function decode(v) {
  if (!v || typeof v !== 'object') return v
  if ('stringValue' in v) return v.stringValue
  if ('booleanValue' in v) return v.booleanValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('doubleValue' in v) return v.doubleValue
  if ('nullValue' in v) return null
  if ('timestampValue' in v) return v.timestampValue
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode)
  if ('mapValue' in v) return fields(v.mapValue.fields || {})
  return null
}
function fields(f) {
  return Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, decode(v)]))
}

async function getDoc(path) {
  const r = await fetch(`${BASE}/${path}?key=${KEY}`)
  if (!r.ok) return null
  const j = await r.json()
  return fields(j.fields)
}

async function query(collection, field, value) {
  const body = {
    structuredQuery: {
      from: [{ collectionId: collection }],
      where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: typeof value === 'boolean' ? { booleanValue: value } : { stringValue: value } } },
    },
  }
  const r = await fetch(`${BASE}:runQuery?key=${KEY}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  if (!r.ok) return []
  const rows = await r.json()
  return rows.filter((x) => x.document).map((x) => ({ id: x.document.name.split('/').pop(), ...fields(x.document.fields) }))
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function imageFor(src) {
  if (!src) return ''
  return src.includes('/image/upload/') ? src.replace('/image/upload/', '/image/upload/f_jpg,q_auto,c_fill,w_1200,h_630/') : src.startsWith('/') ? SITE + src : src
}

function withMeta(html, { title, description, path, image }) {
  const url = SITE + path
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(description)}" />`)
    .replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(url)}" />`)
    .replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(title)}" />`)
    .replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(description)}" />`)
    .replace(/<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${esc(url)}" />`)
  if (image) out = out.replace('</head>', `    <meta property="og:image" content="${esc(imageFor(image))}" />\n  </head>`)
  return out
}

async function writePage(path, html) {
  const dir = join(DIST, path)
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'index.html'), html)
}

async function main() {
  const template = await readFile(join(DIST, 'index.html'), 'utf8')
  let site = null
  let visible = DEFAULT_VISIBLE
  let projects = []
  let services = DEFAULT_SERVICES.map((id) => ({ id }))

  if (PROJECT && KEY) {
    try {
      site = await getDoc('settings/site')
      const pages = await getDoc('settings/pages')
      visible = { ...DEFAULT_VISIBLE, ...(pages?.visible || {}) }
      if (visible.projects) projects = await query('projects', 'status', 'published')
      if (site && visible.services) services = (await query('services', 'visible', true)).filter((s) => s.id !== 'imported-furniture')
      console.log(`postbuild: read ${projects.length} published projects and ${services.length} services from Firestore`)
    } catch (e) {
      console.warn('postbuild: could not read Firestore, using starter pages only:', e.message)
    }
  } else {
    console.log('postbuild: Firebase not configured, using starter pages only')
  }

  const seo = site?.seo || {}
  const shareImage = site?.defaultShareImage || '/images/share-image.jpg'
  const urls = [{ path: '/', priority: '1.0' }]

  if (seo.home) await writeFile(join(DIST, 'index.html'), withMeta(template, { title: seo.home.title, description: seo.home.description, path: '/', image: shareImage }))

  for (const [key, path] of Object.entries(PAGES)) {
    if (!visible[key]) continue
    const meta = seo[key] || {}
    const title = meta.title || `${key[0].toUpperCase()}${key.slice(1)} | ${STUDIO}`
    await writePage(path, withMeta(template, { title, description: meta.description || '', path, image: shareImage }))
    urls.push({ path, priority: key === 'privacy' ? '0.3' : '0.8' })
  }

  if (visible.services) {
    for (const s of services) {
      const path = `/services/${s.id}`
      const title = s.seoTitle || (s.title ? `${s.title} | ${STUDIO}` : `${STUDIO}`)
      await writePage(path, withMeta(template, { title, description: s.seoDescription || s.summary || '', path, image: s.image?.src || shareImage }))
      urls.push({ path, priority: '0.7' })
    }
  }

  for (const p of projects) {
    const path = `/projects/${p.id}`
    await writePage(path, withMeta(template, { title: p.seoTitle || `${p.title} | ${STUDIO}`, description: p.seoDescription || p.summary || '', path, image: p.cover?.src || shareImage }))
    urls.push({ path, priority: '0.7', lastmod: p.updatedAt })
  }

  // Any other address (for example a project published after this build) still opens the app.
  await writeFile(join(DIST, '404.html'), template)

  const today = new Date().toISOString().slice(0, 10)
  const sitemap =
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls
      .map((u) => `  <url><loc>${esc(SITE + u.path)}</loc><lastmod>${(u.lastmod || today).slice(0, 10)}</lastmod><priority>${u.priority}</priority></url>`)
      .join('\n') +
    '\n</urlset>\n'
  await writeFile(join(DIST, 'sitemap.xml'), sitemap)
  await writeFile(join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${SITE}/sitemap.xml\n`)
  console.log(`postbuild: wrote ${urls.length} pages to sitemap.xml`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})

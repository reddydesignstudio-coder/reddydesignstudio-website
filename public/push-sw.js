// Service worker for Admin Panel push notifications (credit alerts). It only shows notifications sent by the
// PRDS marketing server through Firebase Cloud Messaging and opens the Admin Panel when one is tapped.
// It does not cache pages and is registered only when an admin switches notifications on.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let msg = {}
  try { msg = event.data ? event.data.json() : {} } catch { msg = {} }
  const n = msg.notification || {}
  const data = msg.data || {}
  const link = data.link || (msg.fcmOptions && msg.fcmOptions.link) || '/admin/marketing/integrations#credits'
  event.waitUntil(self.registration.showNotification(n.title || 'PRDS Marketing', {
    body: n.body || '', icon: n.icon || '/icon-512.png', badge: '/favicon-32.png', tag: n.tag || 'prds-credits', data: { link },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const link = (event.notification.data && event.notification.data.link) || '/admin/marketing/integrations#credits'
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of all) if (c.url.includes('/admin')) { await c.focus(); return c.navigate(link) }
    return self.clients.openWindow(link)
  })())
})

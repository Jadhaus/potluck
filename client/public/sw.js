// Shows reminders while Potluck is closed. It keeps no copy of the app, so there's never an old one.

self.addEventListener('install', () => self.skipWaiting())
// So a tap on a notification can also use a page that was open before this was installed.
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  const { title = 'Potluck', body = '' } = event.data?.json() ?? {}
  // Safari takes the permission away if a push ever shows nothing.
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/badge.png',
      // A new one takes the place of yesterday's.
      tag: 'today',
      renotify: true,
    }),
  )
})

async function openToday() {
  const [page] = await self.clients.matchAll({ type: 'window' })
  if (!page) return self.clients.openWindow('/#today')
  const shown = await page.focus()
  // Only the part after # changes, so nothing being typed is lost.
  await shown.navigate('/#today')
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(openToday())
})

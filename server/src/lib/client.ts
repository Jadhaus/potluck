import express, { Router } from 'express'

/** Serves the built client. Every address in `pages` gets the app, which works out what to show. */
export function serveClient(dir: string, pages = '/{*path}') {
  const router = Router()
  // Vite puts a hash in these names, so a changed file always has a new address.
  router.use(
    '/assets',
    express.static(`${dir}/assets`, { immutable: true, maxAge: '1y', fallthrough: false }),
  )
  router.use(express.static(dir, { index: false }))
  router.get(pages, (req, res, next) => {
    if (!req.accepts('html')) return next()
    // Always check for a newer version, or a phone could keep an old app.
    res.sendFile('index.html', { root: dir, headers: { 'Cache-Control': 'no-cache' } })
  })
  return router
}

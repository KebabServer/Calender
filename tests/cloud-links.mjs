import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 } })
  const project = 'tktgencmwtanxjfkiadc'
  const id = 'e943c9dd-23a6-45c6-8033-3faba35a0001'
  const exp = Math.floor(Date.now() / 1000) + 3600
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const access_token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: id, role: 'authenticated', exp })}.mock`
  await page.addInitScript(({ project, session }) => {
    localStorage.setItem(`sb-${project}-auth-token`, JSON.stringify(session))
  }, { project, session: { access_token, refresh_token: 'mock', expires_at: exp, expires_in: 3600, token_type: 'bearer', user: { id, aud: 'authenticated', email: 'links@example.test' } } })
  await page.routeWebSocket(`wss://${project}.supabase.co/**`, socket => socket.close())
  await page.route('https://fonts.googleapis.com/**', route => route.abort())
  await page.route('https://fonts.gstatic.com/**', route => route.abort())
  const links = [{ id: 'old', name: 'Older link', url: 'https://example.com/' }]
  let failRestore = true
  let removed
  await page.route(`https://${project}.supabase.co/**`, route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.pathname === '/rest/v1/saved_links') {
      if (req.method() === 'POST') {
        const input = req.postDataJSON()
        assert.deepEqual(input, { name: 'Second link', url: 'https://example.org/' })
        const link = { ...input, id: '1' }
        links.push(link)
        return route.fulfill({ json: link })
      }
      assert.equal(url.searchParams.get('user_id'), `eq.${id}`)
      assert.equal(url.searchParams.get('order'), 'position.asc')
      return route.fulfill({ json: links })
    }
    if (url.pathname === '/rest/v1/rpc/move_saved_link') {
      assert.deepEqual(req.postDataJSON(), { p_id: '1', p_direction: -1 })
      links.reverse()
      return route.fulfill({ json: links })
    }
    if (url.pathname === '/rest/v1/rpc/remove_saved_link') {
      assert.deepEqual(req.postDataJSON(), { p_id: '1' })
      removed = links.shift()
      return route.fulfill({ json: { ...removed, sort_position: 1 } })
    }
    if (url.pathname === '/rest/v1/rpc/restore_saved_link') {
      assert.deepEqual(req.postDataJSON(), { p_id: '1', p_name: 'Second link', p_url: 'https://example.org/', p_position: 1 })
      if (failRestore) return route.fulfill({ status: 503, json: { message: 'Could not restore link. Try again.' } })
      links.unshift(removed)
      return route.fulfill({ json: links })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto(process.env.DAYMARK_BASE_URL || 'http://127.0.0.1:4173/Calender/', { waitUntil: 'domcontentloaded' })
  const tab = page.getByRole('navigation').getByRole('button', { name: 'Links', exact: true })
  const items = page.getByRole('list').getByRole('link')
  await tab.click({ timeout: 15000 })
  await expect(items).toHaveText(['Older link'])
  await page.getByRole('textbox', { name: 'Link name' }).fill('Second link')
  await page.getByRole('textbox', { name: 'Link URL' }).fill('example.org')
  await page.getByRole('button', { name: 'Add link' }).click()
  await expect(items).toHaveText(['Older link', 'Second link'])
  await page.getByRole('button', { name: 'Move Second link up' }).click()
  await expect(items).toHaveText(['Second link', 'Older link'])
  await page.getByRole('button', { name: 'Delete Second link' }).click()
  await expect(items).toHaveText(['Older link'])
  const undo = page.getByRole('button', { name: 'Undo link deletion' })
  await undo.click()
  await expect(page.getByRole('alert')).toContainText('Could not restore link')
  await expect(undo).toBeEnabled()
  failRestore = false
  await undo.click()
  await expect(items).toHaveText(['Second link', 'Older link'])
  await page.reload({ waitUntil: 'domcontentloaded' })
  await tab.click()
  await expect(items).toHaveText(['Second link', 'Older link'])
  console.log('PASS: owner-scoped link reads, create, move, delete, Undo retry, and order reload at 320px')
} finally {
  await browser.close()
}

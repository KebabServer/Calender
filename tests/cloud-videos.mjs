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
  }, { project, session: { access_token, refresh_token: 'mock', expires_at: exp, expires_in: 3600, token_type: 'bearer', user: { id, aud: 'authenticated', email: 'videos@example.test' } } })
  await page.routeWebSocket(`wss://${project}.supabase.co/**`, socket => socket.close())
  await page.route('https://fonts.googleapis.com/**', route => route.abort())
  await page.route('https://fonts.gstatic.com/**', route => route.abort())

  const categories = []
  const videos = [{ id: 'older', title: 'Older video', url: 'https://example.org/old', description: '', category_id: null, status: 'queue' }]
  await page.route(`https://${project}.supabase.co/**`, route => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    if (url.pathname === '/rest/v1/video_categories') {
      if (method === 'POST') {
        const input = request.postDataJSON()
        assert.deepEqual(input, { name: 'Sports' })
        const category = { ...input, id: 'sports' }
        categories.push(category)
        return route.fulfill({ json: category })
      }
      assert.equal(url.searchParams.get('user_id'), `eq.${id}`)
      return route.fulfill({ json: categories })
    }
    if (url.pathname === '/rest/v1/saved_videos') {
      if (method === 'POST') {
        const input = request.postDataJSON()
        assert.deepEqual(input, { title: 'New video', url: 'https://youtu.be/example', description: '', category_id: 'sports', status: 'queue' })
        const video = { ...input, id: 'new' }
        videos.push(video)
        return route.fulfill({ json: video })
      }
      assert.equal(url.searchParams.get('user_id'), `eq.${id}`)
      if (method === 'PATCH') {
        assert.equal(url.searchParams.get('id'), 'eq.new')
        const input = request.postDataJSON()
        assert.deepEqual(input, { status: 'watch_again' })
        const video = videos.find(entry => entry.id === 'new')
        Object.assign(video, input)
        return route.fulfill({ json: video })
      }
      assert.equal(url.searchParams.get('order'), 'position.asc')
      return route.fulfill({ json: videos })
    }
    if (url.pathname === '/rest/v1/rpc/move_saved_video') {
      assert.deepEqual(request.postDataJSON(), { p_id: 'new', p_neighbor: 'older', p_direction: -1 })
      return route.fulfill({ json: videos.reverse() })
    }
    return route.fulfill({ json: [] })
  })

  await page.goto(process.env.DAYMARK_BASE_URL || 'http://127.0.0.1:4173/Calender/', { waitUntil: 'domcontentloaded' })
  const tab = page.getByRole('navigation').getByRole('button', { name: 'Videos', exact: true })
  const list = page.getByRole('list', { name: 'Saved videos' }).getByRole('link')
  await tab.click({ timeout: 15000 })
  await expect(list).toHaveText(['Older video'])
  await page.getByRole('textbox', { name: 'Video title' }).fill('New video')
  await page.getByRole('textbox', { name: 'Video URL' }).fill('youtu.be/example')
  await page.getByRole('button', { name: 'New category' }).click()
  await page.getByRole('textbox', { name: 'Category name' }).fill('Sports')
  await page.getByRole('button', { name: 'Save category' }).click()
  await expect(page.getByRole('combobox', { name: 'Video category', exact: true })).toHaveValue('sports')
  await page.getByRole('button', { name: 'Add video' }).click()
  await expect(list).toHaveText(['Older video', 'New video'])
  await page.getByRole('button', { name: 'Move New video up' }).click()
  await expect(list).toHaveText(['New video', 'Older video'])
  const status = page.getByRole('combobox', { name: 'Status for New video' })
  await status.selectOption('watch_again')
  await expect(status).toHaveValue('watch_again')
  await expect(status).toBeEnabled()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await tab.click()
  await expect(list).toHaveText(['New video', 'Older video'])
  await expect(status).toHaveValue('watch_again')
  await page.getByRole('combobox', { name: 'Filter by video category' }).selectOption({ label: 'Sports' })
  await expect(list).toHaveText(['New video'])
  console.log('PASS: video category creation, owner-scoped reads and status updates, manual reorder, and reload')
} finally {
  await browser.close()
}

import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { wedding } from '../src/data/wedding.ts'
import { tasks } from '../src/data/preparation.ts'
import { openings } from '../src/data/openings.ts'

const site = new URL('https://minjae-cheon.github.io/invitation/')
const dist = new URL('../dist/', import.meta.url)
const read = path => readFileSync(new URL(path, dist), 'utf8')
const checked = new Set()

// Resolve references as the browser will on the GitHub Pages project path.
function checkResource(ref, parent) {
  const url = new URL(ref, parent)
  if (url.origin !== site.origin || checked.has(url.pathname)) return
  assert(url.pathname.startsWith(site.pathname), `Outside the project path: ${ref}`)
  checked.add(url.pathname)
  const path = url.pathname.slice(site.pathname.length) + (url.pathname.endsWith('/') ? 'index.html' : '')
  const file = statSync(new URL(path, dist), { throwIfNoEntry: false })
  assert(file?.isFile() && file.size, `Missing or empty asset: ${url.pathname}`)
  if (path.endsWith('.css')) {
    for (const [, asset] of read(path).matchAll(/url\(\s*["']?([^"'\s)]+)/g)) checkResource(asset, url)
  }
}

function checkPage(route) {
  const html = read(route + 'index.html')
  const url = new URL(route, site)
  if (route !== 'admin/') {
    assert(!html.includes('href="/invitation/admin/'), 'Keep admin separate from guest pages: ' + route)
    assert.doesNotMatch(html, /\sid="(?:organizer|dashboard|plan-panel|actual-panel|honeymoon-panel|plan-file|cost-panel|plan-dialog|guest-dialog|contract-dialog|prep-panel|todo-panel|todo-editor|reply-panel|gallery-panel|gallery-download|doc-viewer|doc-setup)"|\sdata-doc-scope=/,
      'Do not render admin tools or document shelves on guest pages: ' + route)
  }
  assert(html.includes(`rel="canonical" href="${url.href}"`), `Wrong canonical URL for ${url.href}`)
  const image = html.match(/property="og:image" content="([^"]+)"/)?.[1]
  assert(image?.startsWith(site.href), `Missing or invalid sharing image for ${url.href}`)
  checkResource(image, url)
  for (const [, ref] of html.matchAll(/\s(?:href|src|poster)="([^"]+)"/g)) checkResource(ref, url)
  for (const [, list] of html.matchAll(/\ssrcset="([^"]+)"/g)) {
    for (const item of list.split(',')) checkResource(item.trim().split(/\s+/)[0], url)
  }
  return html
}

const home = checkPage('')
const snap = checkPage('snap/')
const admin = checkPage('admin/')
assert.match(admin, /<form\b[^>]*id="login"[^>]*hidden/)
assert.match(admin, /<section\b[^>]*id="dashboard"[^>]*hidden/)
const panels = ['prep-panel', 'todo-panel', 'plan-panel', 'reply-panel', 'actual-panel', 'cost-panel', 'gallery-panel', 'honeymoon-panel']
assert.deepEqual([...admin.matchAll(/data-panel="([^"]+)"/g)].map(match => match[1]), panels)
assert.match(admin, /<button\b[^>]*data-panel="prep-panel"[^>]*aria-pressed="true"/)
assert.match(admin, /<section\b[^>]*id="todo-panel"[^>]*hidden/)
assert.match(admin, /<section\b[^>]*id="gallery-panel"[^>]*hidden/)
assert(admin.includes('href="/invitation/snap/"') && admin.includes('href="/invitation/snap-qr.svg"'))
for (const id of ['responses', 'headcount', 'meals', 'suspected', 'exclude', 'distinct', 'undo',
  ...panels, 'prep-edit', 'prep-confirm', 'prep-cancel', 'prep-text', 'venue-toggle', 'venue-summary', 'prep-countdown', 'prep-status', 'venue-contract',
  'session-check', 'venue-contract-form', 'venue-terms', 'todo-keep-note', 'todo-handle', 'todo-sort',
  'doc-archive', 'doc-rename-dialog', 'doc-rename-input', 'doc-rename-save', 'doc-rename-cancel',
  'todo-list', 'todo-month', 'todo-entry', 'todo-add', 'todo-related', 'todo-editor', 'todo-text', 'todo-clear-date', 'todo-save', 'todo-cancel',
  'doc-excel', 'doc-sheet', 'doc-grid', 'doc-rows', 'doc-columns', 'doc-pdf-page', 'doc-pdf-next', 'doc-pdf-prev', 'doc-pdf-zoom',
  'doc-entry', 'doc-viewer', 'doc-preview', 'doc-download', 'doc-close', 'doc-confirm', 'doc-setup', 'doc-copy', 'doc-editor', 'doc-reload',
  'plan-file', 'plan-url', 'plan-apply', 'plan-list', 'plan-checks',
  'plan-add', 'plan-sheet', 'actual-add', 'actual-list', 'actual-filter', 'actual-query', 'actual-pending', 'plan-approve', 'guest-dialog', 'guest-form', 'guest-save',
  'guest-delete', 'guest-confirm', 'guest-continue', 'cost-venue-link', 'print-allowance', 'print-extra', 'print-save',
  'trip-info', 'trip-add', 'trip-form', 'trip-days', 'trip-dialog', 'trip-save',
  'gallery-favorites', 'gallery-heart', 'gallery-count', 'gallery-zip', 'gallery-cancel',
  'gallery-setup', 'gallery-copy', 'gallery-grid', 'gallery-search', 'gallery-viewer', 'gallery-download']) {
  assert(admin.includes(`id="${id}"`), 'Missing admin control: ' + id)
}
assert.doesNotMatch(admin, /docs\.google\.com\/spreadsheets\/d\/[-_A-Za-z0-9]+/, 'Do not publish a source sheet link')
assert.doesNotMatch(admin, /<button\b[^>]*\sdata-(?:complete|filter)=/, 'Unexpected preparation list controls')
assert.doesNotMatch(admin, /data-complete=|id="prep-progress"|예식 정보와 연락처/)
assert.deepEqual([...admin.matchAll(/<details\b[^>]*data-task="([^"]+)"/g)].map(match => match[1]),
  tasks.map(task => task.id), 'Preparation categories should be in phase order')
assert.match(admin, /<button\b[^>]*id="venue-toggle"[^>]*aria-expanded="false"[^>]*aria-controls="venue-contract-form"/)
assert.match(admin, /<form\b[^>]*id="venue-contract-form"[^>]*\bhidden\b/)
assert.equal(admin.match(/<details\b[^>]*data-task=/g)?.length, 19, 'Missing preparation tasks')
assert.doesNotMatch(admin, /id="prep-followups"|\sdata-jump=|가까운 마감일/, 'Keep deadline shortcuts off the preparation page')
for (const title of ['할 일', '예상 하객 명단', '청첩장 응답', '실제 하객 명단', '신혼여행']) {
  assert(admin.includes(`aria-label="${title}"`), 'Missing menu label: ' + title)
}
assert.doesNotMatch(admin, /기준 명단|하객 응답|기본 할 일 복원|data-inline-recover|id="(?:todo-removed|cost-edit|contract-dialog|plan-contract|plan-results)"/)
assert.match(admin, /data-prep-panel="honeymoon"/)
assert.match(admin, /data-prep-panel="plan"/)
assert.equal(admin.match(/id="venue-contract-form"/g)?.length, 1)
assert.equal(admin.match(/name="actualCount"/g)?.length, 1)
assert.match(admin, /<button\b[^>]*id="actual-add"[^>]*>.*?하객 추가<\/button>/s)
assert.doesNotMatch(admin, /현장 추가|현장 등록/)
const rates = admin.match(/<select\b[^>]*name="probability"[^>]*>(.*?)<\/select>/s)?.[1] ?? ''
assert.deepEqual([...rates.matchAll(/<option\b[^>]*value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map(m => m.slice(1)),
  [['', '미정'], ...Array.from({ length: 11 }, (_, i) => [String(100 - i * 10), (100 - i * 10) + '%'])])
assert.doesNotMatch(admin, /<input\b[^>]*name="probability"|guest-rates/)
for (const task of tasks) {
  const body = admin.split(`data-task="${task.id}"`)[1]?.split('</details>')[0]
  for (const control of ['data-inline-list', 'data-inline-add', 'data-inline-error', 'data-connections']) {
    assert(body?.includes(control), 'Missing inline control: ' + task.id + ' ' + control)
  }
  assert.match(body, new RegExp('<button[^>]*data-connections-toggle[^>]*aria-expanded="false"[^>]*aria-controls="links-' + task.id + '"'))
  assert.match(body, new RegExp('<ul[^>]*data-connections[^>]*id="links-' + task.id + '"[^>]* hidden'))
  if (task.id === 'home') {
    assert.doesNotMatch(body, /data-fields|data-doc-scope|data-note-toggle|data-add="memo"|<form\b/)
    assert(body.includes('data-inline="home"'))
    continue
  }
  assert(body && body.includes(task.id === 'venue' ? 'venue-contract-form' : 'data-fields'), 'Missing task form: ' + task.id)
  for (const field of task.fields) {
    assert(body.includes(`name="${field.key}"`), 'Missing field: ' + task.id + '.' + field.key)
  }
  assert(body.includes('data-add="memo"') && body.includes('data-list="memo"'), 'Missing memo list: ' + task.id)
  assert(body.includes('data-note-toggle'), 'Missing note toggle: ' + task.id)
  if (task.id === 'venue') {
    const form = body.indexOf('id="venue-contract-form"')
    const shelf = body.indexOf('data-doc-scope="venue"')
    assert(form >= 0 && form < shelf && shelf < body.indexOf('data-inline="venue"'))
    for (const { key } of task.fields) {
      assert.equal(body.split('name="' + key + '"').length, 2, 'Duplicate venue field ' + key)
      assert(body.slice(form, shelf).includes('name="' + key + '"'))
    }
    for (const field of ['guarantee', 'adultPrice', 'rent', 'prepaid', 'childPrice', 'discount', 'extras', 'includeChildren']) {
      assert(body.slice(form, shelf).includes('name="' + field + '"'))
    }
  }
  if (task.id !== 'venue') {
    assert.match(body, new RegExp('<button[^>]*data-fields-toggle[^>]*aria-expanded="false"[^>]*aria-controls="' + task.id + '-info"'))
    assert.match(body, new RegExp('<form[^>]*data-fields[^>]*id="' + task.id + '-info"[^>]* hidden'))
  }
  const card = body.indexOf(task.id === 'venue' ? 'id="venue-contract-form"' : 'data-fields')
  const docs = body.indexOf(`data-doc-scope="${task.id}"`)
  const checklist = body.indexOf(`data-inline="${task.id}"`)
  assert(card >= 0 && card < docs && docs < checklist && checklist < body.indexOf('data-note-toggle'), 'Incorrect section order: ' + task.id)
  assert(body.includes(task.id === 'venue' ? 'venue-discard' : 'data-discard'), 'Missing record reset: ' + task.id)
  assert(body.includes(`data-doc-scope="${task.id}"`), 'Missing document shelf: ' + task.id)
  assert(body.includes(`data-inline="${task.id}"`), 'Missing inline checklist: ' + task.id)
  assert(!body.includes('data-todos='), 'Do not require a separate page to check a task')
}
// Only the admin script references the on-demand workbook reader.
const adminBundle = admin.match(/<script\b[^>]*src="([^"]*\/admin\.astro[^"]*\.js)"/)?.[1]
assert(adminBundle, 'Missing admin bundle')
const worker = read(adminBundle.slice(site.pathname.length)).match(/\/invitation\/_astro\/document-excel\.worker-[\w-]+\.js/)?.[0]
assert(worker && !admin.includes(worker) && !home.includes(worker), 'Excel worker must load only when opening a workbook')
checkResource(worker, site)
checkResource('admin/sheetjs-license.txt', site)
// The reader is fetched only after login, when the user opens a PDF.
const pdfVersion = JSON.parse(readFileSync(new URL('../node_modules/pdfjs-dist/package.json', import.meta.url))).version
for (const name of ['pdf.min.js', 'pdf.worker.min.js', 'cmaps/Adobe-Korea1-UCS2.bcmap', 'LICENSE']) {
  checkResource('admin/pdf/' + pdfVersion + '/' + name, site)
}
assert(!admin.includes('data-arrival'), 'Remove the duplicate venue arrival shortcut')
const route = admin.split('data-task="route"')[1].split('</details>')[0]
assert(route.includes('id="day-route"') && route.indexOf('id="day-route"') < route.indexOf('id="route-info"'))
for (const step of ['start', 'finish', 'departure', 'arrival', 'ceremony']) assert(route.includes('data-route-step="' + step + '"'))
assert(admin.includes('마감일') && admin.includes('마감 시간'))
assert.match(admin, /<template\b[^>]*id="todo-handle"[^>]*>.*?data-order-grip\b.*?aria-keyshortcuts="ArrowUp ArrowDown".*?data-order-actions\b/s)
assert.doesNotMatch(admin, /순서 편집|data-inline-order|data-review-order|data-reviews\b|id="(?:todo-reviews|todo-order[^"]*)"/)
assert.equal(admin.match(/id="todo-editor"/g)?.length, 1, 'Use one task editor for both views')
assert(admin.indexOf('id="todo-editor"') > admin.indexOf('</section>', admin.indexOf('id="todo-entry"')),
  'Task editor must remain accessible with the main timeline hidden')
const taskIds = tasks.map(task => task.id)
for (const id of ['todo-category', 'todo-task']) {
  const options = admin.split(`id="${id}"`)[1]?.split('</select>')[0] ?? ''
  assert.deepEqual([...options.matchAll(/<option\b[^>]*value="([^"]+)"/g)].map(m => m[1]), taskIds, 'Missing categories: ' + id)
}
assert.match(admin, /<input\b[^>]*id="todo-date"[^>]*type="date"/)
assert.match(admin, /<input\b[^>]*id="todo-time"[^>]*type="time"/)
assert.match(admin, /<template\b[^>]*id="todo-entry".*?data-step\b.*?data-link\b.*?data-edit\b.*?data-delete\b/s)
assert.deepEqual([...admin.matchAll(/<button\b[^>]*\sdata-show="([^"]+)"/g)].map(m => m[1]), ['open', 'done', 'recorded', 'all'])
for (const control of ['toggle', 'input', 'save', 'done', 'cancel', 'error', 'value', 'preview', 'files', 'images', 'remove', 'add']) {
  assert(admin.includes('data-result-' + control), 'Missing task result control: ' + control)
}

// Preserve access to existing files without duplicating generic pickers across panels.
const scopes = [...taskIds, 'todo', 'plan', 'reply', 'cost', 'gallery']
assert(admin.includes('data-to-task'), 'Missing memo conversion')
for (const action of ['grip', 'up', 'down', 'rename']) {
  assert(admin.includes('data-doc-' + action), 'Missing attachment action: ' + action)
}
const shelves = [...admin.matchAll(/<section\b[^>]*\sdata-doc-scope="([^"]+)"[^>]*>(.*?)<\/section>/gs)]
assert.equal(new Set(shelves.map(m => m[1])).size, 24, 'Expected 24 distinct document scopes')
assert.deepEqual(shelves.map(m => m[1]).sort(), scopes.sort())
assert.match(admin, /<template\b[^>]*id="doc-entry".*?data-doc-open\b.*?data-doc-download\b.*?data-doc-delete\b/s)
for (const [markup, scope, shelf] of shelves) {
  const toggle = shelf.match(/<button\b[^>]*data-doc-toggle\b.*?<\/button>/s)?.[0] ?? ''
  assert(toggle.includes('aria-expanded="false"') && toggle.includes(`aria-controls="documents-${scope}"`) &&
    toggle.includes('data-doc-count'), 'Missing collapsed file count or toggle: ' + scope)
  assert.match(shelf, new RegExp('<div\\b[^>]*id="documents-' + scope + '"[^>]*data-doc-body\\b[^>]*\\bhidden\\b'),
    'File list should start collapsed: ' + scope)
  if (['home', 'plan', 'reply', 'gallery', 'todo'].includes(scope)) {
    assert.match(markup, /<section\b[^>]*data-doc-existing\b[^>]*>/)
    assert.doesNotMatch(shelf, /data-doc-input|data-doc-add/)
    assert(shelf.includes('data-doc-list'), 'Missing existing files: ' + scope)
    continue
  }
  assert.match(shelf, /<input\b[^>]*data-doc-input\b[^>]*type="file"[^>]*multiple/, 'Missing file picker: ' + scope)
  assert(shelf.includes('data-doc-add') && shelf.includes('data-doc-list'), 'Missing document controls: ' + scope)
}
const legacyMinimal = checkPage('minimal/')
const legacySnap = checkPage('minimal/snap/')
const editions = checkPage('compare/')
for (const page of [home, legacyMinimal]) {
  assert.match(page, /<header\b[^>]*data-minimal="true"/)
  assert.match(page, /<main\b[^>]*class="minimal"/)
  assert.doesNotMatch(page, /class="(?:birds|flourish)"/)
  assert.match(page, /data-variant="a".*?wedding-look\.webp.*?id="ink".*?id="petals"/s)
  assert(page.includes('href="/invitation/snap/"'), 'Missing guest snap link')
  assert(!page.includes('images/guest-snap.webp'), 'Unexpected snap illustration on the minimal invitation')
}
assert.match(editions, /href="\/invitation\/intro\/a\/".*?href="\/invitation\/"/s, 'Comparison should link to the original and the default invitation in order')
const music = home.match(/<audio\b[^>]*>/)?.[0] ?? ''
assert.match(music, /src="\/invitation\/audio\/[^"]+\.mp3"/, 'Missing local background music')
assert.match(music, /preload="metadata"/)
assert.match(music, /\bloop\b/)
assert.doesNotMatch(music, /\bautoplay\b/, 'Keep the invitation silent until the guest chooses music')
assert.doesNotMatch(music, /\bmuted\b/)
const musicButton = home.match(/<button\b[^>]*id="music"[^>]*>/)?.[0] ?? ''
assert.match(musicButton, /aria-pressed="false"/)
assert.match(musicButton, /aria-label="배경음악 듣기"/)
assert.match(musicButton, /data-state="off"/)
assert.doesNotMatch(home, /id="enter-(music|quiet)"|음악과 함께 열기|조용히 열기/, 'Unexpected music choice on the cover')
const opening = home.match(/<header[^>]*id="top"[^>]*>(.*?)<\/header>/s)?.[1] ?? ''
// The canvas and the fallback must use exactly the same introductory illustrations.
const manifest = opening.match(/\sdata-prints="([^"]+)"/)?.[1]
assert(manifest, 'Missing opening album')
const prints = JSON.parse(manifest.replaceAll('&quot;', '"').replaceAll('&amp;', '&'))
assert(Array.isArray(prints) && prints.length === 4, 'Three story scenes need four illustrations')
assert.doesNotMatch(opening, /class="front"/, 'Redundant opening cover')
assert.match(opening, /id="intro".*?data-variant="a".*?<img\b[^>]*wedding-look\.webp.*?id="ink".*?<canvas\b[^>]*id="petals"/s, 'Missing watercolor, lettering or petals')
const captions = html => [...html.matchAll(/<figcaption\b[^>]*>(.*?)<\/figcaption>/gs)].map(m => m[1])
assert.deepEqual(captions(legacyMinimal), wedding.story)
const comparison = checkPage('intro/')
const sections = ['invitation', 'calendar', 'location', 'gallery', 'rsvp', 'accounts', 'snap']
const destinations = sections.map(id => id === 'snap' ? site.pathname + 'snap/' : '#' + id)
const toolsOf = html => html.match(/<div\b[^>]*class="controls"[^>]*>(.*?)<\/div>/s)?.[1] ?? ''
for (const { id } of openings) {
  const route = 'intro/' + id + '/'
  const preview = checkPage(route)
  assert.doesNotMatch(preview, /<header\b[^>]*data-minimal/)
  const tools = toolsOf(preview)
  assert.match(tools, /id="album-gallery".*?id="music".*?id="open-menu"/s, 'Missing original preview tools')
  assert.match(tools, /<a\b(?=[^>]*id="album-gallery")(?=[^>]*href="#gallery")/, 'Missing direct link to gallery')
  const menu = preview.match(/<dialog\b[^>]*id="menu"[^>]*>(.*?)<\/dialog>/s)?.[1] ?? ''
  const links = [...menu.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)].map(m => m[1])
  assert.deepEqual(links, destinations, 'Menu should follow the invitation sections')
  if (id === 'a') assert.match(preview, /class="birds".*?class="flourish"/s)
  assert(comparison.includes(`href="${site.pathname + route}"`), 'Missing preview link: ' + id)
  assert(preview.includes(`data-variant="${id}"`), 'Wrong opening: ' + id)
  assert.match(preview, /id="intro".*?<img\b[^>]*wedding-look\.webp.*?id="ink"/s)
  assert.match(preview, /id="hall".*?<h1\b.*?<time\b/s)
  assert.equal(preview.includes('id="petals"'), id === 'a')
  assert.deepEqual(captions(preview), wedding.story)
}
assert.match(opening, /id="hall".*?<h1\b.*?<time\b/s, 'The hall should introduce the names and date')
for (const { src, alt } of prints) {
  assert(src.startsWith(site.pathname + 'images/') && alt.trim(), 'Invalid album image or missing description')
  checkResource(src, site)
}
const story = opening.match(/<section\b[^>]*id="story"[^>]*>(.*?)<\/section>/s)?.[1] ?? ''
assert.deepEqual([...story.matchAll(/<figure\b[^>]*>(.*?)<\/figure>/gs)].map(([, fig]) =>
  (fig.match(/<img\b/g) ?? []).length), [1, 2, 1], 'Expected the sea, cafe pair and flower path')
assert.deepEqual(captions(story), wedding.story, 'Story captions should match the animated album')
const fallback = [...opening.split('id="hall"')[0].matchAll(/<img\b[^>]*\ssrc="([^"]+)"/g)]
assert.deepEqual(fallback.map(m => m[1]), prints.map(p => p.src), 'Static story differs from the album')
assert.match(opening, /id="story".*?id="hall".*?<img\b[^>]*\ssrc="[^"]+"/s, 'Missing hall after the story')
assert.match(opening, /id="prologue"/, 'Missing separate story screen')
assert.match(opening, /<canvas\b[^>]*id="stage"/, 'Missing animated album')
assert.match(opening, /<button\b[^>]*id="skip-story"/, 'Missing story shortcut')
assert.doesNotMatch(home, /id="(?:back|next|story-playback|turns)"/, 'Obsolete playback controls')
assert.doesNotMatch(opening, /id="(?:album-gallery|music|open-menu)"/, 'Tools must stay outside the scrolling cover')
for (const page of [home, legacyMinimal]) {
  const tools = toolsOf(page)
  assert.match(tools, /<button\b[^>]*id="music"/, 'Missing music toggle')
  assert.equal(tools.match(/<(?:a|button)\b/g)?.length, 1, 'Only the music toggle should float over the invitation')
  assert.doesNotMatch(page, /id="(?:album-gallery|open-menu|menu)"/, 'Unexpected navigation shortcuts')
}
assert.doesNotMatch(opening, /id="(?:again|pick|photos)"|<dialog\b|<input\b[^>]*type="file"/, 'Unexpected preview controls')
assert.match(opening, /<a\b(?=[^>]*id="details")(?=[^>]*href="#invitation")/, 'Missing link from the hall to the invitation')
assert.match(home, /<\/header>.*?<main\b[^>]*>\s*<section\b[^>]*id="invitation"/s, 'Invitation should follow the album')
const musicTitle = musicButton.match(/title="([^"]+)"/)?.[1]
assert(musicTitle && home.includes(`배경음악 · ${musicTitle}</small>`), 'Music title missing or inconsistent')
assert.doesNotMatch(home + snap, /guest[ -]?book|방명록|축하 글 남기기/i, 'Guestbook still present')
const rsvpForm = home.match(/<form[^>]*id="rsvp-form"[^>]*>(.*?)<\/form>/s)?.[1] ?? ''
assert.doesNotMatch(rsvpForm, /type="(?:tel|checkbox)"|name="(?:phone|consent)"/)
assert.match(rsvpForm, /일행에 포함|참석 인원에 포함/)
assert.match(rsvpForm, /id="response-privacy"/)
assert.match(home, /id="response-items".*?data-new/s)
const message = rsvpForm.match(/<textarea[^>]*name="message"[^>]*>/)?.[0] ?? ''
assert.match(message, /maxlength="300"/, 'Missing RSVP message or length limit')
assert.doesNotMatch(message, /\brequired\b/, 'RSVP message must be optional')
for (const page of [snap, legacySnap]) {
  assert(page.includes('href="/invitation/#hall"') && page.includes('id="snap-files"'), 'Incomplete guest snap page')
  assert(page.includes('images/guest-snap.webp'), 'Missing guest snap illustration')
}
assert(!(home + snap + legacyMinimal + legacySnap).includes('images/hands.webp'), 'Old wedding band illustration still present')
const main = home.match(/<main\b[^>]*>(.*?)<\/main>/s)?.[1] ?? ''
const sectionIds = [...main.matchAll(/<section\b[^>]*\sid="([^"]+)"/g)].map(m => m[1])
assert.deepEqual(sectionIds.filter(id => sections.includes(id)), sections, 'Missing or misplaced invitation section')
assert.match(home, /aria-label="우리, 결혼합니다"/, 'Missing handwritten opening')
assert(home.includes('마음 전하실 곳'), 'Missing gift information')
const accounts = main.match(/<section\b[^>]*id="accounts"[^>]*>(.*?)<\/section>/s)?.[1] ?? ''
if (!wedding.accounts.length) {
  assert.match(accounts, /id="accounts-preview"/, 'Sample accounts need a visible notice')
  assert.doesNotMatch(accounts, /\sdata-copy\b/, 'Sample accounts must not be copied')
  const buttons = accounts.match(/<button\b[^>]*>/g) ?? []
  assert.equal(buttons.length, 5, 'Expected five sample accounts')
  assert(buttons.every(button => /\sdisabled\b/.test(button)), 'Disable all sample account buttons')
} else {
  assert.doesNotMatch(accounts, /id="accounts-preview"/, 'Remove samples when real accounts are supplied')
}

// Validate the configured photos, so replacing samples does not require editing this test.
const gallery = main.match(/<section\b[^>]*id="gallery"[^>]*>(.*?)<\/section>/s)?.[1] ?? ''
const lightbox = gallery.match(/<dialog\b[^>]*id="lightbox"[^>]*>(.*?)<\/dialog>/s)?.[1]
assert(lightbox, 'Missing gallery lightbox')
const imageTags = fragment => [...fragment.matchAll(/<img\b[^>]*\ssrc="([^"]+)"[^>]*>/g)]
const photos = imageTags(gallery.split('<dialog')[0])
assert(photos.length > 0 && photos.every(([tag]) => /\salt="[^"]+"/.test(tag)), 'Missing photos or descriptions')
const paths = wedding.gallery.map(p => new URL('images/' + p.src, site).pathname)
assert.deepEqual(photos.map(m => new URL(m[1], site).pathname), paths, 'Gallery differs from the configured snapshots')
assert.deepEqual(imageTags(lightbox).map(m => m[1]), photos.map(m => m[1]), 'Incorrect lightbox thumbnails')
if (wedding.gallery.every(p => p.src.startsWith('snaps/sample-'))) {
  assert.match(gallery, /예시/, 'Missing sample gallery notice')
}

assert(home.includes('href="/invitation/wedding.ics"'), 'Missing calendar link')
const calendar = read('wedding.ics')
const datetime = home.match(/<time datetime="([^"]+)"/)?.[1]
assert(datetime, 'Missing wedding date')
const start = new Date(datetime).toISOString().replace(/[-:]/g, '').replace('.000Z', 'Z')
assert.match(calendar, /^BEGIN:VCALENDAR.*BEGIN:VEVENT.*END:VEVENT.*END:VCALENDAR\s*$/s)
assert(calendar.includes('DTSTART:' + start), 'Calendar start differs from the invitation')
assert.match(read('snap-qr.svg'), /<svg\b[^>]*viewBox=.*<path\b[^>]* d="[^"]+".*<\/svg>/s, 'Invalid QR SVG')

console.log(`Verified ${taskIds.length} preparation categories, timeline, ${shelves.length} document shelves and admin separation.`)
console.log(`Verified both invitations, snap pages, comparisons, ${openings.length} openings, ${prints.length} illustrations, ${photos.length} gallery photos, ${checked.size} local resources, music, calendar and QR SVG.`)

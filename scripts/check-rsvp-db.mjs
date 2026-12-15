import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { tasks } from '../src/data/preparation.ts'
import {
  checkTodo, progress, removeTodo, saveMemo, saveTodo, setField,
  setTodoResult, setTodoSchedule,
} from '../src/lib/preparation.ts'

// Everything runs in memory. Supply only the Supabase objects used by setup.sql.
const setup = readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8')
const galleryPatch = readFileSync(new URL('../supabase/enable-snap-gallery.sql', import.meta.url), 'utf8')
const gallerySql = galleryPatch.split('begin;\n')[1].split('notify pgrst')[0]
assert(gallerySql.includes('public.list_wedding_snaps') && setup.includes(gallerySql),
  'The standalone gallery patch and the full installation must install the same SQL')
const documentPatch = readFileSync(new URL('../supabase/enable-wedding-documents.sql', import.meta.url), 'utf8')
const documentSql = documentPatch.split('begin;\n')[1].split('notify pgrst')[0]
assert(documentSql.includes('public.list_wedding_documents') && setup.includes(documentSql),
  'The standalone document patch and the full installation must install the same SQL')
const bootstrap = `
  create role anon;
  create role authenticated;
  create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub',true), '')::uuid
  $$;
  create schema storage;
  create table storage.buckets(id text primary key, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects(created_at timestamptz default now(), name text, bucket_id text,
    user_metadata jsonb, metadata jsonb);
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`
const legacy = `
  create table public.invitation_windows(kind text primary key, opens_at timestamptz,
    closes_at timestamptz, enabled boolean);
  insert into public.invitation_windows values ('snap', now(), now()+interval '1 week', false);
  insert into storage.buckets values ('wedding-snap','wedding-snap',false,9876543,'{image/png}');
  insert into storage.objects(bucket_id,name,user_metadata,metadata)
    values ('wedding-snap','existing/photo.png','{"originalName":"기존.png"}','{"size":1234}');

  insert into public.invitation_windows values ('guestbook', now(), now()+interval '1 week', true);
  create table public.guestbook(name text, message text);
  insert into public.guestbook values ('기존 하객','축하해요');
  alter table public.guestbook enable row level security;
  revoke all on public.guestbook from public, anon, authenticated;
  grant insert (name, message) on public.guestbook to anon;
  create policy invitation_guestbook on public.guestbook for insert to anon with check (
    exists (select 1 from public.invitation_windows where kind='guestbook' and enabled)
  );
  create function public.latest_guest_messages() returns setof public.guestbook
    language sql security definer set search_path = '' as $$ select * from public.guestbook $$;
  revoke all on function public.latest_guest_messages() from public, anon, authenticated;
  grant execute on function public.latest_guest_messages() to anon;

  create table public.rsvps(id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    name text not null check(char_length(btrim(name)) between 1 and 30),
    side text not null check(side in ('groom','bride')),
    attending boolean not null, guests integer not null, meal boolean not null,
    message text check(char_length(message)<=300 and message ~ '[^[:space:]]'),
    check((attending and guests between 1 and 20) or (not attending and guests=0 and not meal)));
  revoke all on public.rsvps from anon, authenticated;
  grant insert (name,side,attending,guests,meal,message) on public.rsvps to anon;
  create policy invitation_rsvp on public.rsvps for insert to anon with check (true);
  insert into public.rsvps(name,side,attending,guests,meal,message)
    values ('기존 하객','bride',false,0,false,'축하합니다');
  create view public.rsvp_summary as select side, count(*) as responses,
    count(*) filter (where not attending) as declines, sum(guests) as headcount,
    sum(guests) filter (where meal) as meals from public.rsvps group by rollup(side);
`

async function check(upgrade) {
  const db = new PGlite()
  const rows = async (sql, args = []) => (await db.query(sql, args)).rows
  const asRole = async (role, sql, args = []) => {
    await db.exec('set role ' + role)
    try {
      return await rows(sql, args)
    } finally {
      await db.exec('reset role')
    }
  }
  const rpc = async (role, fn, args = []) => {
    const placeholders = args.map((_, i) => '$' + (i + 1)).join(',')
    return (await asRole(role, `select public.${fn}(${placeholders}) as result`, args))[0].result
  }
  const key = 'a'.repeat(64),
    other = 'b'.repeat(64),
    third = 'c'.repeat(64)
  const reply = { name: '김민수 Kim', side: 'groom', attending: true, guests: 2, meal: true, message: '축하해요' }
  const save = (token, version, fields = {}) => {
    const { name, side, attending, guests, meal, message } = { ...reply, ...fields }
    return rpc('anon', 'save_rsvp', [token, name, side, attending, guests, meal, message, version])
  }
  const read = (token) => rpc('anon', 'read_rsvp', [token])
  const list = () => rpc('authenticated', 'list_rsvps')
  const review = (row, status) => rpc('authenticated', 'review_rsvp', [row.id, status, row.updated_at])
  const getPlan = () => rpc('authenticated', 'get_wedding_plan')
  const savePlan = (revision, plan) => rpc('authenticated', 'save_wedding_plan', [revision, plan])
  const getPrep = () => rpc('authenticated', 'get_wedding_prep')
  const savePrep = (revision, prep) => rpc('authenticated', 'save_wedding_prep', [revision, prep])
  const gallery = (kind = 'all', search = '', offset = 0) =>
    rpc('authenticated', 'list_wedding_snaps', [kind, search, offset])
  const noGallery = async () => {
    await assert.rejects(gallery(), /rsvp_forbidden/)
    assert.deepEqual(await asRole('authenticated', 'select * from storage.objects'), [])
  }
  const documents = () => rpc('authenticated', 'list_wedding_documents')
  const docBucket = 'wedding-documents'
  const docId = '00000000-0000-4000-8000-000000000002'
  const docPath = 'venue/' + docId + '.pdf'
  const addDocument = (role, name = docPath, index = 0) => asRole(role, `
    insert into storage.objects(bucket_id,name,created_at,user_metadata,metadata)
    values ($1,$2,now() + $3::integer * interval '1 hour',
            jsonb_build_object('originalName','계약서.' || split_part($2,'.',2)),
            jsonb_build_object('size',1024 + $3::integer))
  `, [docBucket, name, index])
  const noDocuments = async (role, error = { code: '42501' }) => {
    await assert.rejects(rpc(role, 'list_wedding_documents'), error)
    await assert.rejects(addDocument(role), { code: '42501' })
    assert.deepEqual(await asRole(role, 'select name from storage.objects where bucket_id=$1', [docBucket]), [])
    assert.deepEqual(await asRole(role, 'delete from storage.objects where bucket_id=$1 returning name', [docBucket]), [])
    assert.deepEqual(await asRole(role, 'update storage.objects set metadata=null where bucket_id=$1 returning name', [docBucket]), [])
  }
  const setWindow = (kind, clause) => rows(`update public.invitation_windows set ${clause} where kind=$1`, [kind])
  const active = "opens_at=now()-interval '1 day', closes_at=now()+interval '1 day'"
  const open = (kind) => setWindow(kind, 'enabled=true, ' + active)
  const closedWindows = [
    'enabled=false, ' + active,
    "enabled=true, opens_at=now()+interval '1 hour'",
    "opens_at=now()-interval '1 day', closes_at=now()",
  ]
  const total = async () => (await rows("select * from public.rsvp_summary where side='total'"))[0]
  const prior = upgrade ? 1 : 0
  try {
    await db.exec(bootstrap)
    if (upgrade) await db.exec(legacy)
    const bucket = await rows('select * from storage.buckets')
    const originals = await rows('select * from storage.objects')
    // Each small SQL Editor patch can be applied independently to the old deployment.
    await db.exec(upgrade ? setup.replace(documentSql, '').replace(gallerySql, '') : setup)
    if (upgrade) {
      const documentResult = await db.exec(documentPatch)
      assert.deepEqual(documentResult.at(-1).rows, [{ documents: 'OK', wedding_documents: 'PRIVATE', admins: 0 }])
      const result = await db.exec(galleryPatch)
      assert.deepEqual(result.at(-1).rows, [{ gallery: 'OK', wedding_snap: 'PRIVATE', admins: 0 }])
      assert.deepEqual(await rows('select * from storage.buckets where id <> $1', [docBucket]), bucket)
      assert.deepEqual(await rows("select enabled from public.invitation_windows where kind='snap'"), [
        { enabled: false },
      ])
      assert.deepEqual(await rows('select name,message from public.rsvps'), [
        { name: '기존 하객', message: '축하합니다' },
      ])
      assert.deepEqual(await rows('select * from storage.objects'), originals)
      assert.deepEqual(await rows("select enabled from public.invitation_windows where kind='guestbook'"), [
        { enabled: false },
      ])
      assert.deepEqual(await rows('select * from public.guestbook'), [{ name: '기존 하객', message: '축하해요' }])
    }
    const privateRelations = [
      'rsvps', 'rsvp_admins', 'rsvp_summary', 'rsvp_review', 'wedding_plan', 'wedding_prep', 'snap_uploads',
    ]
    if (upgrade) privateRelations.push('guestbook')
    for (const role of ['anon', 'authenticated']) {
      if (upgrade) {
        const insert = "insert into public.guestbook(name,message) values ('예시','축하')"
        await assert.rejects(asRole(role, insert), { code: '42501' })
        await assert.rejects(asRole(role, 'select * from public.latest_guest_messages()'), { code: '42501' })
      }
      for (const relation of privateRelations) {
        const [access] = await rows(
          `
          select has_any_column_privilege($1::name,$2::text,'SELECT,INSERT,UPDATE')
              or has_table_privilege($1::name,$2::text,'DELETE,TRUNCATE') as granted`,
          [role, 'public.' + relation]
        )
        assert.equal(access.granted, false, `${role} has direct access to ${relation}`)
      }
    }

    // Storage roles have table grants. Only the upload policy permits guest writes.
    assert.deepEqual(await rows("select public from storage.buckets where id='wedding-snap'"), [{ public: false }])
    assert.deepEqual(await rows('select public, file_size_limit from storage.buckets where id=$1', [docBucket]),
      [{ public: false, file_size_limit: 20 * 1024 * 1024 }])
    const path = '00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002.png'
    const upload = (name = path, bucketId = 'wedding-snap') =>
      asRole('anon', 'insert into storage.objects(bucket_id,name) values ($1,$2)', [bucketId, name])
    for (const change of closedWindows) {
      await setWindow('snap', change)
      await assert.rejects(upload(), { code: '42501' })
    }
    await open('snap')
    await noDocuments('anon')
    await noDocuments('authenticated')
    await assert.rejects(upload('photo.png'), { code: '42501' })
    await assert.rejects(upload(path, 'other'), { code: '42501' })
    await upload()
    for (const role of ['anon', 'authenticated']) {
      assert.deepEqual(await asRole(role, 'select * from storage.objects'), [])
      await assert.rejects(asRole(role, 'select * from public.snap_uploads'), { code: '42501' })
    }
    assert.equal((await rows('select * from public.snap_uploads')).length, originals.length + 1)

    await open('rsvp')
    for (const bad of ['', 'a'.repeat(63), 'z'.repeat(64), null]) {
      await assert.rejects(save(bad, 0), /rsvp_conflict/)
      assert.equal(await read(bad), null)
    }
    await assert.rejects(save(key, 1), /rsvp_conflict/)
    await assert.rejects(save(key, 0, { name: ' \u00a0  ' }))
    await assert.rejects(save(key, 0, { message: '글'.repeat(301) }))
    await assert.rejects(save(key, 0, { attending: false }))
    assert.equal(await save(key, 0), 1)
    assert.equal(await save(key, 0), 1)
    assert.deepEqual(
      await rows(
        "select edit_hash = sha256(convert_to($1,'UTF8')) as hashed from public.rsvps where edit_hash is not null",
        [key]
      ),
      [{ hashed: true }]
    )
    assert.equal(await read(other), null)
    assert.deepEqual(await read(key), { ...reply, version: 1 })
    await assert.rejects(save(key, 0, { guests: 3 }), /rsvp_conflict/)
    assert.equal(await save(key, 1, { guests: 1 }), 2)
    assert.equal(await save(key, 1, { guests: 1 }), 2)
    await assert.rejects(save(key, 1, { guests: 4 }), /rsvp_conflict/)
    assert.equal((await total()).responses, prior + 1)

    for (const change of closedWindows) {
      await setWindow('rsvp', change)
      await assert.rejects(read(key), /rsvp_closed/)
      await assert.rejects(save(key, 2), /rsvp_closed/)
      await assert.rejects(save(other, 0), /rsvp_closed/)
    }
    await open('rsvp')
    await save(other, 0, { name: '김 민수\u00a0kIM'.normalize('NFD'), meal: false, message: null })
    await save(third, 0, { side: 'bride', attending: false, guests: 0, meal: false })
    assert.deepEqual(await total(), {
      side: 'total',
      responses: prior + 3,
      declines: prior + 1,
      headcount: 3,
      meals: 1,
      suspected: 2,
    })

    await assert.rejects(rpc('anon', 'list_rsvps'), { code: '42501' })
    await assert.rejects(rpc('anon', 'get_wedding_plan'), { code: '42501' })
    await assert.rejects(rpc('anon', 'save_wedding_plan', [0, null]), { code: '42501' })
    await assert.rejects(rpc('anon', 'get_wedding_prep'), { code: '42501' })
    await assert.rejects(rpc('anon', 'save_wedding_prep', [0, null]), { code: '42501' })
    await assert.rejects(rpc('anon', 'list_wedding_snaps', ['all', '', 0]), { code: '42501' })
    await noGallery()
    await assert.rejects(rpc('authenticated', 'read_rsvp', [key]), { code: '42501' })
    const [{ id }] = await rows('insert into auth.users values (gen_random_uuid()) returning id')
    await rows("select set_config('request.jwt.claim.sub',$1,false)", [id])
    await noGallery()
    await noDocuments('authenticated')
    await assert.rejects(list(), /rsvp_forbidden/)
    await assert.rejects(getPlan(), /rsvp_forbidden/)
    await assert.rejects(savePlan(0, null), /rsvp_forbidden/)
    await assert.rejects(getPrep(), /rsvp_forbidden/)
    await assert.rejects(savePrep(0, null), /rsvp_forbidden/)
    const [target] = await rows('select id, updated_at::text from public.rsvps limit 1')
    await assert.rejects(review(target, 'excluded'), /rsvp_forbidden/)
    await rows('insert into public.rsvp_admins(user_id) values ($1)', [id])
    // The only visible file so far is the anonymous guest's upload.
    const initialGallery = await gallery()
    assert.equal(initialGallery.total, 1)
    assert.equal(initialGallery.items[0].file_path, path)
    assert.equal(initialGallery.items[0].guest_name, null)
    assert.equal(initialGallery.items[0].bytes, null)
    const prefix = '10000000-0000-4000-8000-000000000001/10000000-0000-4000-8000-'
    await rows(`
      insert into storage.objects(bucket_id, name, created_at, user_metadata, metadata)
      select 'wedding-snap', $1 || lpad(i::text, 12, '0') ||
          case i when 22 then '.mp4' when 23 then '.mov' when 24 then '.webm' when 25 then '.m4v' else '.jpg' end,
        now() + case when i = 25 then interval '2 hours' else interval '1 hour' end,
        jsonb_build_object('name',case when i = 25 then 'Kim%_' else '김 Kim' end,
          'message','축하합니다', 'originalName','축하.m4v'),
        jsonb_build_object('size',i)
      from generate_series(1,25) as i
    `, [prefix])
    await rows("insert into storage.objects(bucket_id,name) values ('other',$1),('wedding-snap','invalid.jpg')", [path])
    const video = await gallery('video', 'kim')
    assert.equal(video.photos, 21)
    assert.equal(video.videos, 4)
    assert.equal(video.total, 4)
    assert.deepEqual(video.items.map(item => item.bytes), [25, 22, 23, 24])
    assert.deepEqual(await gallery('all', '%_'), {
      photos: 0, videos: 1, total: 1, items: [{
        created_at: video.items[0].created_at, file_path: prefix + '000000000025.m4v', bytes: 25,
        guest_name: 'Kim%_', message: '축하합니다', original_name: '축하.m4v',
      }],
    })
    assert.ok(Number.isFinite(Date.parse(video.items[0].created_at)))
    assert.equal((await gallery('photo', '김')).items.length, 21)
    assert.deepEqual(await gallery('all', '없음'), { photos: 0, videos: 0, total: 0, items: [] })
    const firstPage = await gallery()
    const secondPage = await gallery('all', '', 24)
    assert.equal(firstPage.photos, 22)
    assert.equal(firstPage.items.length, 24)
    assert.equal(secondPage.total, 26)
    assert.deepEqual(secondPage.items.map(item => item.bytes), [24, null])
    assert.equal(new Set([...firstPage.items, ...secondPage.items].map(item => item.file_path)).size, 26)
    assert.deepEqual((await gallery('all', '', 48)).items, [])
    for (const bad of [['audio'], ['all', '가'.repeat(61)], ['video', '', -1]]) {
      await assert.rejects(gallery(...bad), { code: '22023' })
    }
    assert.deepEqual(await asRole('authenticated', 'select distinct bucket_id from storage.objects'), [
      { bucket_id: 'wedding-snap' },
    ])
    assert.equal((await asRole('authenticated', 'select * from storage.objects')).length, 26)
    assert.deepEqual(await asRole('anon', 'select * from storage.objects'), [])
    assert.deepEqual(await asRole('authenticated', 'delete from storage.objects returning name'), [])
    await db.exec("select set_config('request.jwt.claim.sub','',false)")
    await noGallery()
    await rows("select set_config('request.jwt.claim.sub',$1,false)", [id])

    // Every section can keep private documents even when guests cannot upload snaps.
    await setWindow('snap', closedWindows[0])
    assert.deepEqual(await documents(), [])
    const scopes = [...tasks.map(task => task.id), 'plan', 'reply', 'cost', 'gallery', 'todo']
    const extensions = 'pdf jpg jpeg png webp heic heif doc docx xls xlsx ppt pptx hwp hwpx txt csv'.split(' ')
    const names = scopes.map((scope, i) => scope + '/' + docId + '.' + extensions[i % extensions.length])
    for (const [i, name] of names.entries()) await addDocument('authenticated', name, i)
    for (const name of ['document.pdf', 'venue/contract.pdf', 'venue/../contract.pdf', 'venue/' + docPath,
      docPath.replace('venue', 'unlisted'), docPath.replace('.pdf', '.html'), docPath + '.exe']) {
      await assert.rejects(addDocument('authenticated', name), { code: '42501' })
    }
    const savedDocuments = await documents()
    assert.deepEqual(savedDocuments.map(doc => doc.file_path), names.toReversed())
    assert.deepEqual(savedDocuments.map(doc => doc.bytes), names.map((_, i) => 1024 + i).toReversed())
    assert.equal(savedDocuments.at(-1).original_name, '계약서.pdf')
    assert.ok(Number.isFinite(Date.parse(savedDocuments.at(-1).created_at)))
    assert.equal((await asRole('authenticated', 'select * from storage.objects where bucket_id=$1', [docBucket])).length, names.length)
    assert.deepEqual(await asRole('authenticated', 'update storage.objects set metadata=null returning name'), [])
    assert.deepEqual(await gallery(), firstPage)
    await noDocuments('anon')
    await rows('update storage.buckets set public=true where id=$1', [docBucket])
    await noDocuments('authenticated', /documents_unavailable/)
    await assert.rejects(db.exec(documentPatch), /documents_unavailable/)
    await db.exec('rollback')
    await rows('update storage.buckets set public=false where id=$1', [docBucket])
    assert.deepEqual(await documents(), savedDocuments)
    const prep = {
      version: 1, checked: ['example'], skipped: ['extra'], studio: '', guarantee: null,
      notes: { example: '테스트 메모', studio: '기존 메모' },
    }
    const initialPrep = await getPrep()
    assert.deepEqual(initialPrep, { revision: 0, updated_at: null, prep: null })
    for (const invalid of [
      { version: 2 }, { checked: {} }, { checked: ['ok', null] }, { skipped: [42] },
      { studio: false }, { guarantee: undefined }, { guarantee: -1 }, { guarantee: 1.5 },
      { guarantee: '1' }, { guarantee: 2147483648 }, { notes: undefined }, { notes: [] },
      { notes: { example: 0 } }, { notes: { example: '가'.repeat(11000) } },
    ]) {
      await assert.rejects(savePrep(0, { ...prep, ...invalid }), /prep_invalid/)
    }
    assert.deepEqual(await getPrep(), initialPrep)
    const savedPrep = await savePrep(0, prep)
    assert.equal(savedPrep.revision, 1)
    assert.deepEqual(savedPrep.prep, prep)
    assert.ok(Number.isFinite(Date.parse(savedPrep.updated_at)))
    await assert.rejects(savePrep(null, prep), /prep_conflict/)
    await assert.rejects(savePrep(0, null), /prep_conflict/)
    const all = await list()
    assert.equal(all.length, prior + 3)
    assert.equal(all.filter((r) => r.suspected && r.side === 'groom').length, 2)
    const first = all.find((r) => r.side === 'groom' && r.meal)
    assert.deepEqual(Object.keys(first).sort(), [
      'attending',
      'created_at',
      'guests',
      'id',
      'meal',
      'message',
      'name',
      'review',
      'side',
      'suspected',
      'updated_at',
    ])
    await review(first, 'excluded')
    await assert.rejects(review(first, 'pending'), /rsvp_conflict/)
    await assert.rejects(save(key, 2), /rsvp_excluded/)
    await assert.rejects(read(key), /rsvp_excluded/)
    assert.deepEqual(await total(), {
      side: 'total',
      responses: prior + 2,
      declines: prior + 1,
      headcount: 2,
      meals: 0,
      suspected: 0,
    })
    const current = async () => (await list()).find((r) => r.id === first.id)
    await review(await current(), 'pending')
    assert.equal((await total()).suspected, 2)
    await review(await current(), 'distinct')
    assert.equal((await total()).suspected, 1)
    await save(key, (await read(key)).version, { side: 'bride' })
    assert.equal((await current()).review, 'pending')
    assert.equal((await total()).suspected, 2)
    await review(await current(), 'distinct')
    await save(key, (await read(key)).version, { name: '다른 이름' })
    assert.equal((await current()).review, 'pending')
    assert.equal((await total()).suspected, 0)

    const snapshot = await list()
    const initial = await getPlan()
    assert.deepEqual(initial, { revision: 0, updated_at: null, plan: null })
    const plan = {
      version: 1, contract: { guarantee: 42 },
      rows: [{ side: 'groom', name: '예시 일행', actualOnly: true, actualCount: 2, actual: '참석' }],
      itinerary: [{ id: 'trip-a', title: '시내 관광', date: '2027-06-20', time: '09:00', place: '', memo: '', type: '관광' }],
      snapFavorites: ['example/session.jpg'],
    }
    for (const invalid of [{}, { ...plan, version: '1' }, { ...plan, rows: {} },
      { ...plan, contract: [] }, { ...plan, rows: Array(6001).fill({}) }]) {
      await assert.rejects(savePlan(0, invalid), /plan_invalid/)
    }
    // Bound serialized bytes even for compressible text. Generate the data in memory.
    await db.exec('set role authenticated')
    await assert.rejects(rows(`
      select public.save_wedding_plan(0, jsonb_build_object('version', 1,
        'rows', '[]'::jsonb, 'contract', jsonb_build_object('note', repeat('가', 1800000))))
    `), /plan_invalid/)
    await db.exec('reset role')
    assert.deepEqual(await getPlan(), initial)
    const saved = await savePlan(initial.revision, plan)
    assert.equal(saved.revision, 1)
    assert.deepEqual(saved.plan, plan)
    assert.ok(Number.isFinite(Date.parse(saved.updated_at)))
    await assert.rejects(savePlan(null, plan), /plan_conflict/)
    await assert.rejects(savePlan(initial.revision, null), /plan_conflict/)
    assert.deepEqual(await getPlan(), saved)
    const windows = await rows('select * from public.invitation_windows order by kind')
    const uploads = await rows('select * from storage.objects order by name')
    if (upgrade) {
      const result = await db.exec(galleryPatch)
      assert.deepEqual(result.at(-1).rows, [{ gallery: 'OK', wedding_snap: 'PRIVATE', admins: 1 }])
      assert.deepEqual(await gallery(), firstPage)
      const docResult = await db.exec(documentPatch)
      assert.deepEqual(docResult.at(-1).rows, [{ documents: 'OK', wedding_documents: 'PRIVATE', admins: 1 }])
      assert.deepEqual(await documents(), savedDocuments)
    }
    await db.exec(setup)
    assert.deepEqual(await rows('select * from storage.objects order by name'), uploads)
    // Both admins see the same snapshot, and a stale save cannot undo a partner's update.
    const [partner] = await rows('insert into auth.users values (gen_random_uuid()) returning id')
    await rows('insert into public.rsvp_admins(user_id) values ($1)', [partner.id])
    await rows("select set_config('request.jwt.claim.sub',$1,false)", [partner.id])
    assert.deepEqual(await gallery(), firstPage)
    assert.deepEqual(await documents(), savedDocuments)
    assert.deepEqual(await asRole('authenticated',
      'delete from storage.objects where bucket_id=$1 and name=$2 returning name', [docBucket, names[0]]), [{ name: names[0] }])
    assert.deepEqual(await gallery(), firstPage)
    assert.deepEqual(await getPlan(), saved)
    // RSVP edits, sheet imports and re-running setup leave shared preparation data intact.
    assert.deepEqual(await getPrep(), savedPrep)
    // Additional fields and lists fit the installed v1 schema. No new SQL is required.
    const partnerPrep = structuredClone(savedPrep.prep)
    const studio = tasks.find(task => task.id === 'studio')
    const guests = tasks.find(task => task.id === 'guests')
    setField(partnerPrep, studio, 'studio', '예시')
    setField(partnerPrep, studio, 'shootDate', '2027-04-03')
    setField(partnerPrep, guests, 'guarantee', '7')
    removeTodo(partnerPrep, studio, 'studio.rush')
    const extra = saveTodo(partnerPrep, studio, '소품 준비')
    setTodoSchedule(partnerPrep, studio, extra, '2027-04-10', '13:00')
    checkTodo(partnerPrep, studio, extra, true)
    setTodoResult(partnerPrep, studio, extra, '소품은 스튜디오에서 준비\n전날 재확인')
    setTodoResult(partnerPrep, studio, 'studio.schedule', '일정 확인함')
    saveMemo(partnerPrep, studio, '두 번째 메모')
    saveMemo(partnerPrep, guests, '인원 확인 중')
    partnerPrep.documentLayouts = { venue: [['venue/00000000-0000-4000-8000-000000000001.pdf', '홀 계약서.pdf']] }
    const revisedPrep = await savePrep(savedPrep.revision, partnerPrep)
    assert.equal(revisedPrep.revision, 2)
    assert.deepEqual(revisedPrep.prep, partnerPrep)
    assert.deepEqual(await getPlan(), saved)
    const replaced = await savePlan(saved.revision, { ...plan, rows: [] })
    assert.equal(replaced.revision, 2)
    assert.deepEqual(replaced.plan.rows, [])
    await rows("select set_config('request.jwt.claim.sub',$1,false)", [id])
    assert.deepEqual(await documents(), savedDocuments.slice(0, -1))
    await assert.rejects(savePrep(savedPrep.revision, prep), /prep_conflict/)
    await assert.rejects(savePlan(saved.revision, plan), /plan_conflict/)
    assert.deepEqual(await getPlan(), replaced)
    const cleared = await savePlan(replaced.revision, null)
    assert.equal(cleared.revision, 3)
    assert.equal(cleared.plan, null)
    await assert.rejects(savePlan(replaced.revision, plan), /plan_conflict/)
    const shared = await getPrep()
    assert.deepEqual(shared, revisedPrep)
    const studioItem = progress(shared.prep).items.find(item => item.task.id === 'studio')
    assert(!Object.hasOwn(studioItem, 'done'))
    assert(studioItem.todos.some(t => !t.checked))
    const sharedTodo = studioItem.todos.find(t => t.id === extra)
    assert.equal(sharedTodo.checked, true)
    assert.equal(sharedTodo.date, '2027-04-10')
    assert.equal(sharedTodo.time, '13:00')
    assert.equal(sharedTodo.result, '소품은 스튜디오에서 준비\n전날 재확인')
    assert.equal(studioItem.todos.find(t => t.id === 'studio.schedule').result, '일정 확인함')
    assert(!studioItem.todos.some(t => t.id === 'studio.rush'))
    assert.deepEqual(studioItem.memos.map(m => m.text), ['기존 메모', '두 번째 메모'])
    const clearedPrep = await savePrep(revisedPrep.revision, null)
    assert.equal(clearedPrep.revision, 3)
    assert.equal(clearedPrep.prep, null)
    await assert.rejects(savePrep(revisedPrep.revision, prep), /prep_conflict/)
    assert.deepEqual(await getPrep(), clearedPrep)
    assert.deepEqual(await getPlan(), cleared)
    assert.deepEqual(await list(), snapshot)
    assert.deepEqual(await rows('select * from public.invitation_windows order by kind'), windows)
    await rows('delete from auth.users where id=$1', [id])
    await noGallery()
    // The document guard remains in effect even alongside another permissive policy.
    await db.exec(`create policy mock_allow_all_documents on storage.objects for all to anon, authenticated
      using (bucket_id='wedding-documents') with check (bucket_id='wedding-documents')`)
    await noDocuments('anon')
    await noDocuments('authenticated')
    await assert.rejects(list(), /rsvp_forbidden/)
    await assert.rejects(getPlan(), /rsvp_forbidden/)
    await assert.rejects(savePlan(cleared.revision, plan), /rsvp_forbidden/)
    await assert.rejects(getPrep(), /rsvp_forbidden/)
    await assert.rejects(savePrep(clearedPrep.revision, prep), /rsvp_forbidden/)
    console.log('Database and Storage checks passed for', upgrade ? 'upgrade' : 'fresh install')
  } finally {
    await db.close()
  }
}

await check(false)
await check(true)

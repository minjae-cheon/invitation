import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import { zipOriginals, zipParts } from '../src/lib/gallery-zip.ts'

const bytes = new Uint8Array(1024 ** 2 + 12)
bytes[0] = 45
bytes[bytes.length - 1] = 23
const video = { file_path: 'private/clip.mov', original_name: '../여름/영상.zip', bytes: bytes.length }
const image = { file_path: 'private/photo.jpg', original_name: '사진.jpg', bytes: 3 }
const files = [image, { ...image, file_path: 'private/another.jpg' }, video]
const large = { ...video, bytes: 200 * 1024 ** 2 }
const unknown = { ...image, bytes: null }
assert.deepEqual(zipParts([...files, large, unknown, image]), [files, [large], [unknown], [image]])
const calls = []
const progress = []
const controller = new AbortController()
const zip = await zipOriginals(files, 0, controller.signal, async item => {
  calls.push(item.file_path)
  return item === video ? new Blob([bytes]) : new Blob(['abc'])
}, i => progress.push(i))
assert.deepEqual(calls, files.map(item => item.file_path))
assert.deepEqual(progress, [0, 1, 2])
assert.equal(zip.type, 'application/zip')
const entries = unzipSync(new Uint8Array(await zip.arrayBuffer()))
assert.deepEqual(Object.keys(entries), ['0001_사진.jpg', '0002_사진.jpg', '0003_여름영상.mov'])
assert.deepEqual(entries['0003_여름영상.mov'], bytes)
assert.deepEqual(entries['0002_사진.jpg'], new TextEncoder().encode('abc'))
await assert.rejects(zipOriginals(files, 0, controller.signal, async () => new Blob(['a']), () => {}))
await assert.rejects(zipOriginals(files, 0, controller.signal, async () => {
  controller.abort()
  return new Blob(['abc'])
}, () => {}), { name: 'AbortError' })
console.log('Verified favorite ZIP names, original bytes, part splitting, incomplete files and cancellation')

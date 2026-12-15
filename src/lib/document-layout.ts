import type { Attachment } from './admin-documents'

// Store only the order and any renamed labels, alongside the admin-only plan.
// JSONB preserves array order. The Storage path and original binary never change.
export type DocumentLayout = [path: string, name?: string][]
export type Rename = { path: string; name: string }

export function validateDocumentName(input: string, current: string) {
  const base = input.trim()
  const extension = /\.[a-z]+$/i.exec(current)?.[0]
  if (!extension || !base || base.startsWith('.') || base.endsWith('.') || base.length > 100 ||
    /[\p{Cc}\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/u.test(base)) {
    throw new Error('파일명은 특수 기호나 앞뒤 마침표 없이 1~100자로 적어 주세요.')
  }
  return base + extension
}

export function arrangeDocuments(items: Attachment[], layout?: DocumentLayout): Attachment[] {
  if (!layout?.length) return items
  const byPath = new Map(items.map(item => [item.file_path, item]))
  const ordered: Attachment[] = []
  for (const [path, name] of layout) {
    const file = byPath.get(path)
    if (!file) continue
    ordered.push(name ? { ...file, original_name: name } : file)
    byPath.delete(path)
  }
  // Newly attached files stay visible at the top. Ignore deleted entries.
  return [...byPath.values(), ...ordered]
}

export function nextDocumentLayout(scope: string, ordered: Attachment[], previous?: DocumentLayout, rename?: Rename) {
  const names = new Map(previous?.map(([path, name]) => [path, name] as const))
  const paths = new Set(ordered.map(item => item.file_path))
  if (paths.size !== ordered.length || ordered.some(item => !item.file_path.startsWith(scope + '/')) ||
      (rename && !paths.has(rename.path))) throw new Error('첨부파일 목록을 다시 확인해 주세요.')
  if (rename) {
    const ext = rename.path.slice(rename.path.lastIndexOf('.'))
    if (!rename.name.toLowerCase().endsWith(ext)) throw new Error('파일 확장자는 바꿀 수 없어요.')
    names.set(rename.path, validateDocumentName(rename.name.slice(0, -ext.length), rename.name))
  }
  return ordered.map<DocumentLayout[number]>(({ file_path }) => {
    const name = names.get(file_path)
    return name ? [file_path, name] : [file_path]
  })
}

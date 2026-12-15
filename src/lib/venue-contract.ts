import { wedding } from '../data/wedding.ts'
import type { PlanContract } from './wedding-plan.ts'

// Older workbooks held both the ceremony date and time in one free-text cell.
function parseCeremony(value: string) {
  const match = value.trim().match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})[일.]?\s*(?:\([월화수목금토일](?:요일)?\))?(?:[ T]*(오전|오후)?\s*(\d{1,2})(?:\s*:\s*(\d{2})(?::00)?|시(?:\s*(\d{1,2})분)?))?$/)
  if (!match) return
  const [, year, month, day, meridiem, hours, minutes, koreanMinutes] = match
  const pad = (n: number) => String(n).padStart(2, '0')
  const date = [year, pad(+month), pad(+day)].join('-')
  const stamp = Date.parse(date)
  if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== date) return
  if (!hours) return { date }
  if (meridiem && (+hours < 1 || +hours > 12)) return
  const hour = meridiem ? +hours % 12 + (meridiem === '오후' ? 12 : 0) : +hours
  const minute = Number(minutes ?? koreanMinutes ?? 0)
  if (hour < 24 && minute < 60) return { date, time: pad(hour) + ':' + pad(minute) }
}

// The presence of a separate time field marks a saved, unified contract.
// Keep intentional blanks on later visits. Never change either source on read.
export function mergeVenue(contract: PlanContract, legacy: Record<string, string> = {}): PlanContract {
  if (contract.time !== undefined) return contract
  const parsed = parseCeremony(contract.date)
  const fromSheet = (value: string | undefined, previous: string | undefined, fallback: string) =>
    value && value !== fallback ? value : previous ?? fallback
  return {
    ...contract,
    venue: fromSheet(contract.venue, legacy.venue, wedding.venue),
    hall: legacy.hall ?? wedding.hall,
    date: fromSheet(parsed?.date, legacy.date, wedding.date),
    time: fromSheet(parsed?.time, legacy.time, wedding.time),
    contact: legacy.contact ?? '',
    arrangements: legacy.arrangements ?? '',
    ...(!parsed && contract.date.trim() ? { originalDate: contract.date } : {}),
  }
}

// A saved contract, including intentional blanks, belongs to the venue editor.
export function canImportTerms(contract: PlanContract) {
  return contract.time === undefined && contract.venue === wedding.venue &&
    contract.date === wedding.date + ' ' + wedding.time &&
    [contract.adultPrice, contract.childPrice, contract.rent, contract.extras, contract.discount,
      contract.prepaid, contract.guarantee, contract.includeChildren].every(value => value == null)
}

// A replacement sheet has no columns for the hall, contact or directions.
export function importVenue(incoming: PlanContract, current: PlanContract): PlanContract {
  const { hall = '', contact = '', arrangements = '', date, time = '', venue } = current
  const next = mergeVenue(incoming, { hall, contact, arrangements, date, time, venue })
  const parsed = parseCeremony(incoming.date)
  return { ...next, venue: incoming.venue || venue, date: parsed?.date ?? date, time: parsed?.time ?? time }
}

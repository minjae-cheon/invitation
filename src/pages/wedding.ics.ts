import type { APIRoute } from 'astro'
import { names, start, wedding } from '../data/wedding'

const escapeText = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')
const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'

// RFC 5545 lines use CRLF and fold at 75 octets, preserving Korean code points.
function fold(value: string) {
  let line = ''
  const lines = []
  const encoder = new TextEncoder()
  for (const char of value) {
    if (encoder.encode(line + char).length > 75) {
      lines.push(line)
      line = ' '
    }
    line += char
  }
  return [...lines, line].join('\r\n')
}

export const GET: APIRoute = ({ site }) => {
  const location = [wedding.venue, wedding.hall, wedding.address].filter(Boolean).join(' ')
  const calendar = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Invitation//Wedding//KO',
    'BEGIN:VEVENT',
    'UID:wedding-' + wedding.date + '@' + site!.hostname,
    'DTSTAMP:' + stamp(new Date()),
    'DTSTART:' + stamp(start),
    'DTEND:' + stamp(new Date(start.getTime() + 3_600_000)),
    'SUMMARY:' + escapeText(names + ' 결혼식'),
    'LOCATION:' + escapeText(location),
    'END:VEVENT',
    'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n'
  return new Response(calendar, { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } })
}

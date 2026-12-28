import { addDaysISO } from './calc'

export interface CalendarEvent {
  uid: string
  date: string
  title: string
  description?: string
}

function compactDate(iso: string): string {
  return iso.replace(/-/g, '')
}

function escapeIcs(text: string): string {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

function fold(line: string): string {
  if (line.length <= 74) return line
  const parts: string[] = []
  let rest = line
  while (rest.length > 74) {
    parts.push(rest.slice(0, 74))
    rest = rest.slice(74)
  }
  parts.push(rest)
  return parts.join('\r\n ')
}

export function buildIcs(events: CalendarEvent[], calendarName = 'VendingControl'): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//VendingControl//Almendras//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    fold(`X-WR-CALNAME:${escapeIcs(calendarName)}`),
  ]

  for (const event of events) {
    lines.push('BEGIN:VEVENT')
    lines.push(`UID:${event.uid}`)
    lines.push(`DTSTAMP:${stamp}`)
    lines.push(`DTSTART;VALUE=DATE:${compactDate(event.date)}`)
    lines.push(`DTEND;VALUE=DATE:${compactDate(addDaysISO(event.date, 1))}`)
    lines.push(fold(`SUMMARY:${escapeIcs(event.title)}`))
    if (event.description) lines.push(fold(`DESCRIPTION:${escapeIcs(event.description)}`))
    lines.push('BEGIN:VALARM')
    lines.push('TRIGGER:-P1D')
    lines.push('ACTION:DISPLAY')
    lines.push(fold(`DESCRIPTION:${escapeIcs(event.title)}`))
    lines.push('END:VALARM')
    lines.push('END:VEVENT')
  }

  lines.push('END:VCALENDAR')
  return `${lines.join('\r\n')}\r\n`
}

export function googleCalendarUrl({
  title,
  date,
  details,
}: {
  title: string
  date: string
  details?: string
}): string {
  const start = compactDate(date)
  const end = compactDate(addDaysISO(date, 1))
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${start}/${end}`,
  })
  if (details) params.set('details', details)
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

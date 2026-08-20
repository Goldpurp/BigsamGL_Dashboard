export const MIN_SCHEDULE_ACTION_REASON_LENGTH = 8

const hubTimeZones: Record<string, string> = {
  Manchester: 'Europe/London',
  Lagos: 'Africa/Lagos',
  Guangzhou: 'Asia/Shanghai',
  Online: 'Africa/Lagos',
}

export function scheduleActionDate(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

export function requiresScheduleActionReason(scheduledDate: string, timeZone: string, now = new Date()) {
  return Boolean(scheduledDate) && scheduledDate !== scheduleActionDate(now, timeZone)
}

export function scheduleTimeZoneForHub(hub: string) {
  return hubTimeZones[hub] ?? 'Africa/Lagos'
}

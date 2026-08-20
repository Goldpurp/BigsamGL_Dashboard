import type { ManifestTrackingEvent } from './manifest-tracking'

function stageRank(event: ManifestTrackingEvent) {
  const title = (event.publicTitle || event.internalTitle)
    .trim()
    .toLocaleLowerCase()
    .replace(/[\s_-]+/g, ' ')

  if (title === 'departed') return 0
  if (title === 'arrived') return 2
  if (title === 'delivered') return 3
  return 1
}

function eventTime(event: ManifestTrackingEvent) {
  const timestamp = new Date(event.occurredAt).getTime()
  return Number.isNaN(timestamp) ? Number.MAX_SAFE_INTEGER : timestamp
}

export function sortTrackingJourneyEvents(events: ReadonlyArray<ManifestTrackingEvent>) {
  return [...events].sort((left, right) => {
    const stageDifference = stageRank(left) - stageRank(right)
    if (stageDifference !== 0) return stageDifference

    const timeDifference = eventTime(left) - eventTime(right)
    return timeDifference !== 0 ? timeDifference : left.id.localeCompare(right.id)
  })
}

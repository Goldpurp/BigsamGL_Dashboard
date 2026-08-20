import { createUuid } from './uuid'

const PUBLIC_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'

function randomInt(maximum: number) {
  const cryptoApi = globalThis.crypto
  if (typeof cryptoApi?.getRandomValues === 'function') {
    const values = new Uint32Array(1)
    const limit = Math.floor(0x1_0000_0000 / maximum) * maximum
    do cryptoApi.getRandomValues(values)
    while (values[0] >= limit)
    return values[0] % maximum
  }

  // LAN HTTP on older webviews can omit parts of Web Crypto. UUID compatibility
  // still avoids counters and timestamp-only references for local/offline drafts.
  const hex = createUuid().replace(/-/g, '').slice(0, 8)
  return Number.parseInt(hex, 16) % maximum
}

export function randomPublicToken(length = 10) {
  return Array.from({ length }, () => PUBLIC_ALPHABET[randomInt(PUBLIC_ALPHABET.length)]).join('')
}

export function randomPublicDigits(length = 12) {
  if (length < 1) throw new RangeError('A public number must contain at least one digit.')
  return String(randomInt(9) + 1) + Array.from({ length: length - 1 }, () => randomInt(10)).join('')
}

export function randomDocumentNumber(suffix: string) {
  return `BGL${randomPublicDigits(5)}${suffix.toUpperCase()}`
}

export function randomPublicReference(prefix: string, length = 10) {
  return `${prefix}${randomPublicToken(length)}`
}

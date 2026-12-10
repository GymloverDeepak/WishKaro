const MAX_SLUG_LENGTH = 40

/**
 * Build a filesystem-safe export filename from the user's message,
 * e.g. ("Happy Birthday, Asha!", "mp4") → "wishkaro-happy-birthday-asha-20261210-142233.mp4".
 *
 * @param {string} message
 * @param {string} extension without the dot, e.g. 'mp4' or 'webm'
 * @param {Date} [date]
 */
export function buildExportFilename(message, extension, date = new Date()) {
  const slug = message
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/, '')

  const pad = (n) => String(n).padStart(2, '0')
  const stamp =
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`

  return `${['wishkaro', slug, stamp].filter(Boolean).join('-')}.${extension}`
}

export function safeWebUrl(value: string): string | null {
  try {
    const url = new URL(value)
    if ((url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password) return url.href
  } catch { /* Invalid URL. */ }
  return null
}

export function normalizeSavedLink(value: string): string | null {
  const text = value.trim()
  if (!text || /\s/.test(text)) return null
  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(text)
  const url = safeWebUrl(hasScheme ? text : `https://${text}`)
  return url && url.length <= 4096 ? url : null
}

import type { EmailContent } from '@/types'

const EMPTY: EmailContent = {
  subject: '',
  sender: '',
  recipients: [],
  sentDate: undefined,
  body: '',
  attachmentCount: 0,
}

// ─── EML (RFC 2822 / MIME text) ───────────────────────────────────────────────

function unfold(raw: string): string {
  // Unfold multi-line header values (continuation lines start with whitespace)
  return raw.replace(/\r?\n[ \t]+/g, ' ')
}

function extractHeader(headers: string, name: string): string {
  const pattern = new RegExp(`^${name}:\\s*(.+)`, 'im')
  const match = unfold(headers).match(pattern)
  return match ? match[1].trim() : ''
}

function parseEmailDate(raw: string): Date | undefined {
  if (!raw) return undefined
  const d = new Date(raw)
  return isNaN(d.getTime()) ? undefined : d
}

function countMimeParts(text: string): number {
  // A rough attachment count: count Content-Disposition: attachment headers
  return (text.match(/Content-Disposition:\s*attachment/gi) ?? []).length
}

function extractEmlBody(text: string): string {
  // Find blank line separating headers from body
  const sep = text.search(/\r?\n\r?\n/)
  if (sep === -1) return ''
  const body = text.slice(sep).trim()
  // Strip MIME boundaries and base64 blobs to get readable text
  return body
    .replace(/--[^\r\n]+/g, '')
    .replace(/^[A-Za-z0-9+/=]{40,}$/gm, '') // Remove base64 lines
    .slice(0, 8000) // Cap for scoring purposes
}

export async function parseEml(file: File): Promise<EmailContent> {
  try {
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = () => reject(reader.error)
      reader.readAsText(file)
    })

    const headerEnd = text.search(/\r?\n\r?\n/)
    const headers = headerEnd !== -1 ? text.slice(0, headerEnd) : text

    const toRaw = extractHeader(headers, 'To')
    const ccRaw = extractHeader(headers, 'Cc')
    const allRecipients = [toRaw, ccRaw]
      .filter(Boolean)
      .flatMap((r) => r.split(',').map((a) => a.trim()))
      .filter(Boolean)

    return {
      subject: extractHeader(headers, 'Subject'),
      sender: extractHeader(headers, 'From'),
      recipients: allRecipients,
      sentDate: parseEmailDate(extractHeader(headers, 'Date')),
      body: extractEmlBody(text),
      attachmentCount: countMimeParts(text),
    }
  } catch {
    return { ...EMPTY }
  }
}

// ─── MSG (CFBF binary — heuristic extraction) ────────────────────────────────
// Outlook MSG is a Compound File Binary. Without a dedicated library we extract
// readable strings by scanning for UTF-16-LE runs and ASCII runs.

function extractUtf16Strings(bytes: Uint8Array, minLen = 4): string[] {
  const results: string[] = []
  let i = 0
  while (i < bytes.length - 1) {
    // Check for a UTF-16 LE printable character pair (charCode 32-126, second byte 0)
    if (bytes[i] >= 32 && bytes[i] < 127 && bytes[i + 1] === 0) {
      let j = i
      let str = ''
      while (j < bytes.length - 1 && bytes[j] >= 32 && bytes[j] < 127 && bytes[j + 1] === 0) {
        str += String.fromCharCode(bytes[j])
        j += 2
      }
      if (str.length >= minLen) results.push(str.trim())
      i = j
    } else {
      i++
    }
  }
  return results
}

function extractAsciiStrings(bytes: Uint8Array, minLen = 4): string[] {
  const results: string[] = []
  let current = ''
  for (const b of bytes) {
    if (b >= 32 && b < 127) {
      current += String.fromCharCode(b)
    } else {
      if (current.length >= minLen) results.push(current.trim())
      current = ''
    }
  }
  if (current.length >= minLen) results.push(current.trim())
  return results
}

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/

export async function parseMsg(file: File): Promise<EmailContent> {
  try {
    const buffer = await file.arrayBuffer()
    const bytes = new Uint8Array(buffer)

    // Validate CFBF magic bytes: D0 CF 11 E0 A1 B1 1A E1
    const isCfbf =
      bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0

    const utf16Strings = extractUtf16Strings(bytes)
    const asciiStrings = isCfbf ? extractAsciiStrings(bytes) : []
    const allStrings = [...utf16Strings, ...asciiStrings]

    const emailAddresses = allStrings.filter((s) => EMAIL_PATTERN.test(s))
    const sender = emailAddresses[0] ?? ''
    const recipients = emailAddresses.slice(1, 6)

    // Subject is typically the longest non-email readable string
    const subject =
      utf16Strings
        .filter((s) => !EMAIL_PATTERN.test(s) && s.length > 5 && s.length < 200)
        .sort((a, b) => b.length - a.length)[0] ?? ''

    const body = utf16Strings.join(' ').slice(0, 8000)

    // Count attachments: MSG stores them in sub-storages starting with "__attach"
    const attachPattern = /__attach/gi
    const attachMatches = body.match(attachPattern) ?? []

    return {
      subject,
      sender,
      recipients,
      sentDate: undefined, // Date parsing from binary MSG requires full CFBF traversal
      body,
      attachmentCount: attachMatches.length,
    }
  } catch {
    return { ...EMPTY }
  }
}

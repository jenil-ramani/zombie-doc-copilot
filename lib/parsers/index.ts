import type { FileMetadata, EmailContent } from '@/types'
import { parseEml, parseMsg } from './email-parser'

export interface ParseResult {
  text: string
  metadata: FileMetadata
  emailContent?: EmailContent
}

function parsePdfDate(raw: unknown): Date | undefined {
  if (!raw) return undefined
  if (raw instanceof Date) return raw
  const s = String(raw).replace('D:', '')
  const year = s.slice(0, 4)
  const month = s.slice(4, 6)
  const day = s.slice(6, 8)
  if (!year || isNaN(Number(year))) return undefined
  return new Date(`${year}-${month || '01'}-${day || '01'}`)
}

async function parsePdf(file: File): Promise<ParseResult> {
  try {
    const pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc =
      `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`

    const buffer = await file.arrayBuffer()
    const doc = await pdfjs.getDocument({ data: buffer }).promise
    const { info } = await doc.getMetadata()

    const pages: string[] = []
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '))
    }

    const text = pages.join('\n')
    const infoRecord = info as Record<string, unknown>

    return {
      text,
      metadata: {
        author: typeof infoRecord.Author === 'string' ? infoRecord.Author : undefined,
        createdAt: parsePdfDate(infoRecord.CreationDate),
        modifiedAt: parsePdfDate(infoRecord.ModDate),
        pageCount: doc.numPages,
        wordCount: text.split(/\s+/).filter(Boolean).length,
      },
    }
  } catch {
    return { text: '', metadata: {} }
  }
}

async function parseDocx(file: File): Promise<ParseResult> {
  try {
    const mammoth = await import('mammoth')
    const buffer = await file.arrayBuffer()
    const result = await mammoth.extractRawText({ arrayBuffer: buffer })
    const text = result.value
    return {
      text,
      metadata: {
        wordCount: text.split(/\s+/).filter(Boolean).length,
      },
    }
  } catch {
    return { text: '', metadata: {} }
  }
}

async function parseXlsx(file: File): Promise<ParseResult> {
  try {
    const XLSX = await import('xlsx')
    const buffer = await file.arrayBuffer()
    const data = new Uint8Array(buffer)
    const wb = XLSX.read(data, { type: 'array', cellDates: true })

    const textParts: string[] = []
    for (const sheetName of wb.SheetNames) {
      const sheet = wb.Sheets[sheetName]
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 })
      const values = (rows as unknown[][])
        .flat()
        .filter((v) => v !== undefined && v !== null && v !== '')
        .map(String)
      textParts.push(values.join(' '))
    }

    const text = textParts.join('\n')
    return {
      text,
      metadata: {
        modifiedAt: file.lastModified ? new Date(file.lastModified) : undefined,
        wordCount: text.split(/\s+/).filter(Boolean).length,
      },
    }
  } catch {
    return { text: '', metadata: {} }
  }
}

async function parseTxt(file: File): Promise<ParseResult> {
  try {
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = () => reject(reader.error)
      reader.readAsText(file)
    })
    return {
      text,
      metadata: {
        wordCount: text.split(/\s+/).filter(Boolean).length,
      },
    }
  } catch {
    return { text: '', metadata: {} }
  }
}

async function parseEmail(
  file: File,
  parser: (f: File) => Promise<import('@/types').EmailContent>,
): Promise<ParseResult> {
  const emailContent = await parser(file)
  // sentDate maps to both createdAt and modifiedAt for emails
  return {
    text: [emailContent.subject, emailContent.sender, emailContent.body].join('\n'),
    metadata: {
      author: emailContent.sender || undefined,
      createdAt: emailContent.sentDate,
      modifiedAt: emailContent.sentDate,
      wordCount: emailContent.body.split(/\s+/).filter(Boolean).length,
    },
    emailContent,
  }
}

export async function parseFile(file: File): Promise<ParseResult> {
  const ext = file.name.split('.').pop()?.toLowerCase()

  let result: ParseResult
  switch (ext) {
    case 'pdf':
      result = await parsePdf(file)
      break
    case 'docx':
      result = await parseDocx(file)
      break
    case 'xlsx':
    case 'xls':
      result = await parseXlsx(file)
      break
    case 'eml':
      result = await parseEmail(file, parseEml)
      break
    case 'msg':
      result = await parseEmail(file, parseMsg)
      break
    default:
      result = await parseTxt(file)
  }

  // Fallback: use File API's lastModified for any type that couldn't extract dates
  if (!result.metadata.modifiedAt && file.lastModified) {
    result.metadata.modifiedAt = new Date(file.lastModified)
  }

  return result
}

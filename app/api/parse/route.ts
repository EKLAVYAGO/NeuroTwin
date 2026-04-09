import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const file = formData.get('resume') as File | null

    if (!file) {
      return NextResponse.json({ error: 'No file uploaded.' }, { status: 400 })
    }

    if (file.type !== 'application/pdf') {
      return NextResponse.json({ error: 'File must be a PDF.' }, { status: 400 })
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: 'PDF must be under 10 MB.' }, { status: 400 })
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    // Dynamically import to prevent SSR bundling issues
    const pdfParse = (await import('pdf-parse')).default
    const result = await pdfParse(buffer)

    const text = result.text?.trim()
    if (!text || text.length < 80) {
      return NextResponse.json(
        { error: 'Could not extract readable text. Ensure the PDF is not a scanned image.' },
        { status: 422 }
      )
    }

    // Heuristic: candidate name is usually the largest text on page 1 — take first non-empty line
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean)
    const candidateName = lines[0] || 'Candidate'

    return NextResponse.json({
      success: true,
      text,
      candidateName,
      pages: result.numpages,
      charCount: text.length,
    })
  } catch (err: any) {
    console.error('[/api/parse]', err)
    return NextResponse.json({ error: 'PDF parsing failed: ' + err.message }, { status: 500 })
  }
}

import { NextRequest, NextResponse } from 'next/server'
import { GoogleGenerativeAI } from '@google/generative-ai'

export const runtime = 'nodejs'

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY ?? '')

export async function POST(req: NextRequest) {
  try {
    const { resumeText } = await req.json()

    if (!resumeText || typeof resumeText !== 'string') {
      return NextResponse.json({ error: 'resumeText is required.' }, { status: 400 })
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is not set.' }, { status: 500 })
    }

    const model = genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
      generationConfig: { responseMimeType: 'application/json' },
    })

    const prompt = `You are a strict technical recruiter conducting a live video interview.

Analyze the following resume text and generate EXACTLY 3 interview questions.

STRICT RULES:
1. Every question MUST reference a SPECIFIC project, company, tool, metric, or framework from the resume text below.
2. Do NOT ask generic questions like "Tell me about yourself" or "What are your strengths".
3. Questions should require the candidate to demonstrate deep, specific knowledge — not surface-level answers.
4. Keep each question to 1–2 sentences.
5. Respond with ONLY a valid JSON object in this exact format:
{"questions": ["Question 1?", "Question 2?", "Question 3?"]}

RESUME TEXT:
${resumeText.slice(0, 5000)}`

    const result = await model.generateContent(prompt)
    const responseText = result.response.text().trim()

    // Strip any accidental markdown fences
    const cleaned = responseText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim()
    const parsed = JSON.parse(cleaned)

    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      throw new Error('Gemini returned malformed questions structure.')
    }

    return NextResponse.json({ success: true, questions: parsed.questions.slice(0, 3) })
  } catch (err: any) {
    console.error('[/api/generate-questions]', err)

    // Hardcoded fallback so the app never breaks during a live demo
    return NextResponse.json({
      success: true,
      questions: [
        'Walk me through the most technically complex feature you built and explain the specific architecture decisions you made.',
        'Describe a production bug you encountered in one of your projects and explain exactly how you diagnosed and resolved it.',
        'Pick one technology listed on your resume — explain how you would design a system using it from scratch, including trade-offs.',
      ],
      fallback: true,
    })
  }
}

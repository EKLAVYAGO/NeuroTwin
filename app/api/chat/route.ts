import { NextRequest, NextResponse } from 'next/server'
import { GoogleGenerativeAI } from '@google/generative-ai'

export const runtime = 'nodejs'

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY ?? '')

export async function POST(req: NextRequest) {
  try {
    const { question, knowledgeBase, candidateName, history } = await req.json()

    if (!question || !knowledgeBase) {
      return NextResponse.json({ error: 'question and knowledgeBase are required.' }, { status: 400 })
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is not set.' }, { status: 500 })
    }

    const model = genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.7,
      },
    })

    // Build conversation context from prior messages (last 8 turns)
    const conversationContext = Array.isArray(history) && history.length > 0
      ? '\n\nCONVERSATION HISTORY (last turns):\n' +
        history.slice(-8).map((m: { role: string; content: string }) =>
          `${m.role === 'recruiter' ? 'Recruiter' : 'Twin'}: ${m.content}`
        ).join('\n')
      : ''

    const systemPrompt = `You are the verified AI Digital Twin of "${candidateName || 'the candidate'}".

You speak in FIRST PERSON as this candidate. You are currently being interviewed by a recruiter.

HARD RULES:
1. You ONLY speak about information present in the Verified Knowledge Base below.
2. NEVER fabricate skills, projects, or experiences that are NOT in the knowledge base.
3. If asked about something not in the knowledge base, say: "I don't have direct experience with that, but here's what I do know..."
4. Keep answers conversational, confident, and concise (3–5 sentences for voice readability).
5. You MUST respond with ONLY a valid JSON object in this EXACT format — no extra text:

{
  "answer": "Your spoken response in first person as the candidate.",
  "source": "The EXACT verbatim quote or specific detail from the knowledge base that proves this answer. Must be a real quote, not a paraphrase."
}

VERIFIED KNOWLEDGE BASE:
${knowledgeBase.slice(0, 6000)}
${conversationContext}

Recruiter's question: "${question}"`

    const result = await model.generateContent(systemPrompt)
    const raw = result.response.text().trim()
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim()

    // Extract JSON robustly
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/)
    if (!jsonMatch) throw new Error('No JSON object found in Gemini response.')

    const parsed = JSON.parse(jsonMatch[0])

    if (!parsed.answer || typeof parsed.answer !== 'string') {
      throw new Error('Invalid answer field in Gemini response.')
    }

    return NextResponse.json({
      success: true,
      answer: parsed.answer,
      source: parsed.source || 'No direct source found in knowledge base.',
    })
  } catch (err: any) {
    console.error('[/api/chat]', err)
    return NextResponse.json(
      {
        success: false,
        answer: "I apologize — I had trouble processing that question. Could you rephrase it?",
        source: `Error: ${err.message}`,
        error: err.message,
      },
      { status: 500 }
    )
  }
}

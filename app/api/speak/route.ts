import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const { text } = await req.json()

    if (!text || typeof text !== 'string') {
      return NextResponse.json({ error: 'text is required.' }, { status: 400 })
    }

    const apiKey   = process.env.ELEVENLABS_API_KEY
    const voiceId  = process.env.ELEVENLABS_VOICE_ID

    if (!apiKey)  return NextResponse.json({ error: 'ELEVENLABS_API_KEY is not configured.' }, { status: 500 })
    if (!voiceId) return NextResponse.json({ error: 'ELEVENLABS_VOICE_ID is not configured.' }, { status: 500 })

    // Trim to 500 chars max for latency — ElevenLabs charges by character
    const sanitized = text.trim().slice(0, 500)

    const elevenRes = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'xi-api-key': apiKey,
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: sanitized,
          model_id: 'eleven_turbo_v2',   // fastest ElevenLabs model
          voice_settings: {
            stability:        0.55,       // slight variation for naturalness
            similarity_boost: 0.85,       // strong adherence to the cloned voice
            style:            0.2,
            use_speaker_boost: true,
          },
        }),
      }
    )

    if (!elevenRes.ok) {
      const errBody = await elevenRes.text()
      console.error('[/api/speak] ElevenLabs error:', elevenRes.status, errBody)
      return NextResponse.json(
        { error: `ElevenLabs API error ${elevenRes.status}: ${errBody}` },
        { status: elevenRes.status }
      )
    }

    // Stream the audio buffer back to the client
    const audioBuffer = await elevenRes.arrayBuffer()

    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(audioBuffer.byteLength),
        // Allow client-side caching for repeated questions
        'Cache-Control': 'private, max-age=300',
      },
    })
  } catch (err: any) {
    console.error('[/api/speak]', err)
    return NextResponse.json({ error: 'TTS failed: ' + err.message }, { status: 500 })
  }
}

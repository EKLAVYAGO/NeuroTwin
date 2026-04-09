# NeuroTwin v2 — Complete Production MVP
## *The AI Digital Twin that interviews for you, 24/7*
**By Eklavya & Team Samarth**

---

## ⚡ Setup (3 commands)

```bash
npm install
# edit .env.local — add your 3 API keys (see below)
npm run dev
```

Open: http://localhost:3000

---

## 🔑 Required Environment Variables

Edit `.env.local`:

```env
# 1. Gemini — https://aistudio.google.com/  (free tier works)
GEMINI_API_KEY=AIza...

# 2. ElevenLabs — https://elevenlabs.io → Profile → API Keys
ELEVENLABS_API_KEY=sk_...

# 3. Voice ID — ElevenLabs → Voices → click any voice → copy ID from URL
#    Default "Rachel": 21m00Tcm4TlvDq8ikWAM
#    For a CLONED voice: ElevenLabs → Add Voice → Instant Voice Clone
ELEVENLABS_VOICE_ID=21m00Tcm4TlvDq8ikWAM
```

---

## 📁 File Structure

```
neurotwin/
├── .env.local                              ← Your 3 API keys go here
├── app/
│   ├── page.tsx                            ← Step state machine (upload→interview→dashboard)
│   ├── layout.tsx
│   ├── globals.css                         ← Full design system + animations
│   └── api/
│       ├── parse/route.ts                  ← pdf-parse: PDF → raw text
│       ├── generate-questions/route.ts     ← Gemini: resume → 3 specific questions
│       ├── chat/route.ts                   ← Gemini: question + KB → {answer, source} JSON
│       └── speak/route.ts                  ← ElevenLabs: text → MP3 audio buffer
├── components/
│   ├── UploadStep.tsx                      ← Drag-and-drop PDF upload
│   ├── InterviewStep.tsx                   ← Live webcam (getUserMedia) + STT (webkitSpeechRecognition)
│   └── RecruiterDashboard.tsx              ← Chat + ElevenLabs playback + Trust Evidence panel
├── package.json
├── tailwind.config.js
├── next.config.js
└── tsconfig.json
```

---

## 🔬 What's Real (No Mocks)

| Feature | Implementation |
|---|---|
| PDF Extraction | `pdf-parse` on Node.js server — real text extraction |
| Question Generation | Gemini 1.5 Flash with JSON mode — resume-grounded questions |
| Webcam Feed | `navigator.mediaDevices.getUserMedia({ video: true, audio: true })` |
| Speech-to-Text | `window.SpeechRecognition` / `webkitSpeechRecognition` — live transcription |
| Chat AI | Gemini 1.5 Flash returns strict `{answer, source}` JSON |
| Voice Cloning | ElevenLabs `eleven_turbo_v2` — real audio buffer streamed back |
| Audio Playback | `new Audio(objectURL)` from ArrayBuffer — instant, no latency |

---

## 🎙 ElevenLabs Voice Cloning (The Real Thing)

To use YOUR actual cloned voice:
1. Go to https://elevenlabs.io → **Voices** → **Add Voice**
2. Select **Instant Voice Clone**
3. Upload 1–5 minutes of clean speech audio
4. Copy the generated Voice ID
5. Paste it into `ELEVENLABS_VOICE_ID` in `.env.local`

The twin will now speak in the actual candidate's voice.

---

## 🌐 Browser Compatibility

| Feature | Chrome | Edge | Firefox | Safari |
|---|---|---|---|---|
| `getUserMedia` | ✅ | ✅ | ✅ | ✅ |
| `webkitSpeechRecognition` | ✅ | ✅ | ⚠️ Limited | ⚠️ Limited |
| `Audio` API | ✅ | ✅ | ✅ | ✅ |

**Recommended: Chrome or Edge** for best speech recognition support.

---

## 🏗 Architecture Flow

```
PDF Upload → /api/parse (pdf-parse) → resumeText
         ↓
resumeText → /api/generate-questions (Gemini) → 3 questions
         ↓
getUserMedia → live webcam feed (browser only, never uploaded)
         ↓
webkitSpeechRecognition → live transcripts per question
         ↓
resumeText + transcripts = Verified Knowledge Base
         ↓
Recruiter question → /api/chat (Gemini) → { answer, source }
         ↓
answer → /api/speak (ElevenLabs) → MP3 buffer → Audio.play()
source → Trust & Evidence Panel (right panel)
```

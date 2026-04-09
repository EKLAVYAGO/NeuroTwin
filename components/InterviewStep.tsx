'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Brain, Mic, MicOff, ChevronRight, CheckCircle2,
  Loader2, AlertTriangle, Shield, Camera, CameraOff
} from 'lucide-react'

interface Props {
  resumeText: string
  candidateName: string
  onComplete: (
    questions: string[],
    answers: Array<{ question: string; transcript: string }>
  ) => void
}

type InterviewPhase =
  | 'loading-questions'
  | 'cam-prompt'
  | 'interviewing'
  | 'compiling'
  | 'done'
  | 'error'

// ── Types for Web Speech API (not in default TS lib) ─────────────────────────
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList
  resultIndex: number
}
interface SpeechRecognitionResultList {
  [index: number]: SpeechRecognitionResult
  length: number
}
interface SpeechRecognitionResult {
  [index: number]: SpeechRecognitionAlternative
  isFinal: boolean
  length: number
}
interface SpeechRecognitionAlternative {
  transcript: string
  confidence: number
}
interface SpeechRecognition extends EventTarget {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((e: SpeechRecognitionEvent) => void) | null
  onerror: ((e: Event) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognition
    webkitSpeechRecognition: new () => SpeechRecognition
  }
}
// ─────────────────────────────────────────────────────────────────────────────

function WaveformBars({ active }: { active: boolean }) {
  const delays = [0, 0.12, 0.24, 0.08, 0.16, 0.28, 0.04, 0.2, 0.32, 0.1, 0.22, 0.06]
  return (
    <div className="flex items-end gap-[3px] h-7">
      {delays.map((d, i) => (
        <div
          key={i}
          className="wave-bar"
          style={{
            width: 3,
            height: '100%',
            backgroundColor: active ? 'var(--green)' : 'var(--ghost)',
            animationDelay: `${d}s`,
            animationPlayState: active ? 'running' : 'paused',
            opacity: active ? 1 : 0.4,
            transition: 'background-color 0.3s',
          }}
        />
      ))}
    </div>
  )
}

export default function InterviewStep({ resumeText, candidateName, onComplete }: Props) {
  const [phase, setPhase]           = useState<InterviewPhase>('loading-questions')
  const [questions, setQuestions]   = useState<string[]>([])
  const [currentQ, setCurrentQ]     = useState(0)
  const [answers, setAnswers]       = useState<Array<{ question: string; transcript: string }>>([])
  const [transcript, setTranscript] = useState('')       // live interim text
  const [finalText, setFinalText]   = useState('')       // locked-in final text
  const [isListening, setIsListening] = useState(false)
  const [camError, setCamError]     = useState('')
  const [errorMsg, setErrorMsg]     = useState('')

  const videoRef   = useRef<HTMLVideoElement>(null)
  const streamRef  = useRef<MediaStream | null>(null)
  const recognRef  = useRef<SpeechRecognition | null>(null)

  // ── 1. Fetch questions from Gemini ────────────────────────────────────────
  useEffect(() => {
    ;(async () => {
      try {
        const res  = await fetch('/api/generate-questions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ resumeText }),
        })
        const data = await res.json()
        if (!data.success) throw new Error(data.error)
        setQuestions(data.questions)
        setPhase('cam-prompt')
      } catch (err: any) {
        setErrorMsg(err.message || 'Failed to generate questions.')
        setPhase('error')
      }
    })()
  }, [resumeText])

  // ── 2. Start webcam ───────────────────────────────────────────────────────
  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
      }
      setPhase('interviewing')
    } catch (err: any) {
      setCamError(
        err.name === 'NotAllowedError'
          ? 'Camera/mic permission denied. Please allow access and reload.'
          : `Camera error: ${err.message}`
      )
    }
  }, [])

  // ── 3. Speech Recognition ─────────────────────────────────────────────────
  const startListening = useCallback(() => {
    const SpeechRecognitionAPI =
      window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognitionAPI) {
      alert('Speech Recognition is not supported in this browser. Please use Chrome or Edge.')
      return
    }

    const recog = new SpeechRecognitionAPI()
    recog.continuous    = true
    recog.interimResults = true
    recog.lang           = 'en-US'

    recog.onresult = (e: SpeechRecognitionEvent) => {
      let interim = ''
      let finalPart = ''

      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript
        if (e.results[i].isFinal) {
          finalPart += t + ' '
        } else {
          interim += t
        }
      }
      if (finalPart) setFinalText(prev => prev + finalPart)
      setTranscript(interim)
    }

    recog.onerror = (e: any) => {
      if (e.error !== 'no-speech') console.warn('STT error:', e.error)
    }

    recog.onend = () => {
      // Auto-restart if still in "listening" mode (continuous)
      if (recognRef.current === recog && isListening) {
        recog.start()
      }
    }

    recognRef.current = recog
    recog.start()
    setIsListening(true)
  }, [isListening])

  const stopListening = useCallback(() => {
    recognRef.current?.stop()
    recognRef.current = null
    setIsListening(false)
    setTranscript('')
  }, [])

  // ── 4. Submit answer and advance ─────────────────────────────────────────
  const submitAnswer = useCallback(() => {
    const full = (finalText + ' ' + transcript).trim()
    if (!full) return

    stopListening()
    const answer = { question: questions[currentQ], transcript: full }
    const updated = [...answers, answer]
    setAnswers(updated)
    setFinalText('')
    setTranscript('')

    if (currentQ + 1 < questions.length) {
      setCurrentQ(prev => prev + 1)
    } else {
      // All done — stop camera, proceed
      setPhase('compiling')
      streamRef.current?.getTracks().forEach(t => t.stop())
      setTimeout(() => {
        setPhase('done')
        onComplete(questions, updated)
      }, 1200)
    }
  }, [answers, currentQ, finalText, transcript, questions, stopListening, onComplete])

  // ── Cleanup on unmount ────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach(t => t.stop())
      recognRef.current?.abort()
    }
  }, [])

  const combinedText = finalText + (transcript ? transcript : '')
  const canSubmit    = combinedText.trim().length > 10
  const progress     = questions.length > 0 ? (currentQ / questions.length) * 100 : 0

  // ── Render: Loading questions ─────────────────────────────────────────────
  if (phase === 'loading-questions') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[var(--green)] to-[var(--cyan)] flex items-center justify-center animate-pulse">
          <Brain className="w-8 h-8 text-black" />
        </div>
        <div className="text-center">
          <p className="font-display text-2xl text-white mb-2">Analyzing Your Resume...</p>
          <p className="text-[var(--muted)] text-sm font-mono">Gemini is crafting 3 specific questions</p>
        </div>
        <div className="flex gap-1.5">
          {[0, 1, 2].map(i => (
            <div key={i} className="w-2 h-2 rounded-full bg-[var(--green)] animate-bounce"
              style={{ animationDelay: `${i * 0.14}s` }} />
          ))}
        </div>
      </div>
    )
  }

  // ── Render: Error ─────────────────────────────────────────────────────────
  if (phase === 'error') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-5 px-4">
        <AlertTriangle className="w-14 h-14" style={{ color: 'var(--red)' }} />
        <h2 className="font-display text-2xl text-white">Something went wrong</h2>
        <p className="text-[var(--muted)] text-sm max-w-sm text-center">{errorMsg}</p>
        <button onClick={() => window.location.reload()}
          className="px-6 py-3 rounded-xl font-display font-bold text-black bg-[var(--green)]">
          Reload & Retry
        </button>
      </div>
    )
  }

  // ── Render: Camera permission prompt ─────────────────────────────────────
  if (phase === 'cam-prompt') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-8 px-4">
        <div className="text-center max-w-md">
          <div className="w-20 h-20 rounded-full border-2 border-[var(--border-g)] bg-[var(--glow-g)] flex items-center justify-center mx-auto mb-6">
            <Camera className="w-9 h-9" style={{ color: 'var(--green)' }} />
          </div>
          <h2 className="font-display text-3xl text-white mb-3">Enable Camera & Mic</h2>
          <p className="text-[var(--muted)] leading-relaxed">
            NeuroTwin needs your camera and microphone for the live verification interview.
            Your answers will be transcribed using your browser's speech recognition.
          </p>
          {camError && (
            <div className="mt-4 p-4 rounded-xl border border-[rgba(255,71,87,0.3)] bg-[rgba(255,71,87,0.07)] text-left">
              <p className="text-sm" style={{ color: 'var(--red)' }}>{camError}</p>
            </div>
          )}
        </div>
        <button
          onClick={startCamera}
          className="px-8 py-4 rounded-xl font-display font-bold text-black text-lg
            bg-[var(--green)] hover:brightness-110 transition-all
            shadow-[0_0_32px_rgba(0,255,171,0.3)] flex items-center gap-3"
        >
          <Camera className="w-5 h-5" />
          Allow Camera & Start Interview
        </button>
        <p className="text-xs font-mono text-[var(--ghost)] text-center max-w-xs">
          Video stream stays entirely in your browser — never uploaded to any server.
        </p>
      </div>
    )
  }

  // ── Render: Compiling / Done ──────────────────────────────────────────────
  if (phase === 'compiling' || phase === 'done') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 animate-[fadeIn_0.4s_ease-out]">
        <div className="w-20 h-20 rounded-full border-2 border-[var(--border-g)] bg-[var(--glow-g)] flex items-center justify-center">
          <CheckCircle2 className="w-10 h-10" style={{ color: 'var(--green)' }} />
        </div>
        <h2 className="font-display text-3xl text-white">Verification Complete</h2>
        <p className="text-[var(--muted)] max-w-sm text-center">
          Your Digital Twin's knowledge has been verified and sealed. Launching Recruiter Dashboard…
        </p>
        <div className="w-72 h-1 rounded-full bg-[var(--ghost)] overflow-hidden">
          <div className="h-full rounded-full progress-bar animate-pulse" style={{ width: '100%' }} />
        </div>
      </div>
    )
  }

  // ── Render: Main Interview UI ─────────────────────────────────────────────
  return (
    <div className="min-h-screen flex flex-col">
      {/* Nav */}
      <nav className="flex items-center justify-between px-8 py-4 border-b border-[var(--border)]">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[var(--green)] to-[var(--cyan)] flex items-center justify-center">
            <Brain style={{ width: 16, height: 16, color: 'black' }} />
          </div>
          <span className="font-display font-bold" style={{ color: 'var(--green)' }}>NeuroTwin</span>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-[rgba(255,71,87,0.3)] bg-[rgba(255,71,87,0.07)]">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--red)] animate-pulse" />
          <span className="font-mono text-[11px] tracking-widest uppercase" style={{ color: 'var(--red)' }}>
            Live Interview
          </span>
        </div>
      </nav>

      {/* Body */}
      <div className="flex-1 grid md:grid-cols-[1fr_1fr] gap-6 max-w-6xl mx-auto w-full px-6 py-10">

        {/* LEFT: Live video feed */}
        <div className="flex flex-col gap-5">
          {/* Camera window */}
          <div className="relative aspect-video rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--surface)]">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
            />

            {/* REC badge */}
            <div className="absolute top-3 left-3 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-black/55 backdrop-blur-sm">
              <span className="w-2 h-2 rounded-full bg-[var(--red)] animate-[recording_1.5s_ease-in-out_infinite]" />
              <span className="font-mono text-[11px] text-white tracking-widest">REC</span>
            </div>

            {/* Q counter */}
            <div className="absolute top-3 right-3 px-2.5 py-1.5 rounded-lg bg-black/55 backdrop-blur-sm">
              <span className="font-mono text-[11px]" style={{ color: 'var(--green)' }}>
                {currentQ + 1} / {questions.length}
              </span>
            </div>

            {/* Bottom: waveform + mic button */}
            <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-4 pb-4 pt-8"
              style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.7) 0%, transparent 100%)' }}>
              <WaveformBars active={isListening} />
              <button
                onClick={isListening ? stopListening : startListening}
                className={`w-11 h-11 rounded-full flex items-center justify-center border transition-all duration-200 ${
                  isListening
                    ? 'bg-[var(--green)] border-transparent text-black record-pulse'
                    : 'bg-black/50 border-[var(--ghost)] text-[var(--muted)] hover:border-[var(--border-g)]'
                }`}
              >
                {isListening
                  ? <Mic className="w-5 h-5" />
                  : <MicOff className="w-5 h-5" />
                }
              </button>
            </div>
          </div>

          {/* Mic hint */}
          <div className="flex items-start gap-3 p-4 rounded-xl border border-[var(--ghost)] bg-[var(--card)]">
            <Shield className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: 'var(--green)' }} />
            <p className="text-[var(--muted)] text-xs leading-relaxed">
              Click the mic button to start recording your answer. Speech recognition runs entirely
              in your browser — audio is never sent to a server. Your answers train your Digital Twin.
            </p>
          </div>

          {/* Answered questions list */}
          {answers.length > 0 && (
            <div className="space-y-2">
              {answers.map((a, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-2.5 rounded-xl border border-[var(--ghost)] bg-[var(--card)]">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--green)' }} />
                  <span className="text-xs font-mono text-[var(--muted)] truncate">
                    Q{i + 1} verified — {a.transcript.slice(0, 55)}…
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* RIGHT: Question + transcript */}
        <div className="flex flex-col gap-5">
          {/* Progress */}
          <div>
            <div className="flex justify-between mb-2.5">
              <span className="font-mono text-[11px] text-[var(--muted)] uppercase tracking-widest">
                Technical Verification
              </span>
              <span className="font-mono text-[11px]" style={{ color: 'var(--green)' }}>
                {Math.round(progress)}% complete
              </span>
            </div>
            <div className="h-1 rounded-full bg-[var(--ghost)] overflow-hidden">
              <div className="h-full rounded-full progress-bar" style={{ width: `${progress}%` }} />
            </div>
          </div>

          {/* Question card */}
          <div key={currentQ} className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 animate-[slideUp_0.4s_cubic-bezier(0.16,1,0.3,1)]">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center border border-[var(--border-g)] bg-[var(--glow-g)]">
                <span className="font-mono text-xs" style={{ color: 'var(--green)' }}>
                  {currentQ + 1}
                </span>
              </div>
              <span className="font-mono text-[11px] text-[var(--muted)] uppercase tracking-widest">
                Technical Question
              </span>
            </div>
            <p className="font-display text-white text-xl leading-snug">
              {questions[currentQ]}
            </p>
          </div>

          {/* Live transcript */}
          <div className="flex-1 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] text-[var(--muted)] uppercase tracking-widest">
                Your Answer (Live Transcript)
              </span>
              {isListening && (
                <span className="flex items-center gap-1.5 font-mono text-[11px]" style={{ color: 'var(--green)' }}>
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--green)] animate-pulse" />
                  Listening…
                </span>
              )}
            </div>

            <div
              className={`
                flex-1 min-h-[160px] rounded-xl border p-5 transition-all duration-300
                ${isListening ? 'border-[var(--border-g)] bg-[var(--glow-g)]' : 'border-[var(--ghost)] bg-[var(--card)]'}
              `}
            >
              {combinedText ? (
                <p className="text-[var(--prose)] text-sm leading-relaxed">
                  {finalText}
                  <span className="text-[var(--muted)]">{transcript}</span>
                  {isListening && <span className="cursor ml-0.5" />}
                </p>
              ) : (
                <p className="text-[var(--ghost)] text-sm">
                  {isListening
                    ? 'Speak now — your words will appear here in real-time…'
                    : 'Press the mic button in the video to start speaking your answer.'}
                </p>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between gap-3">
              <button
                onClick={() => { setFinalText(''); setTranscript('') }}
                disabled={!combinedText}
                className="text-xs font-mono text-[var(--muted)] hover:text-white transition-colors disabled:opacity-30"
              >
                Clear
              </button>
              <button
                onClick={submitAnswer}
                disabled={!canSubmit}
                className="flex items-center gap-2 px-6 py-3 rounded-xl font-display font-bold text-black text-sm
                  bg-[var(--green)] hover:brightness-110 transition-all
                  disabled:opacity-30 disabled:cursor-not-allowed"
              >
                {currentQ + 1 < questions.length ? 'Next Question' : 'Finalize Twin'}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

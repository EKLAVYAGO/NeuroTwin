'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import {
  Send, Volume2, VolumeX, Brain, Shield, FileText,
  Mic, Zap, CheckCircle2, User, Bot, Quote,
  Loader2, AlertCircle, ChevronRight, Sparkles
} from 'lucide-react'
import type { KnowledgeBase } from '@/app/page'

// ─── Types ────────────────────────────────────────────────────────────────────
interface Message {
  id: string
  role: 'recruiter' | 'twin'
  content: string
  source?: string
  timestamp: Date
  isLoading?: boolean
  audioError?: boolean
}

interface Props { kb: KnowledgeBase }

// ─── Waveform ─────────────────────────────────────────────────────────────────
function WaveformBars({ active, count = 22 }: { active: boolean; count?: number }) {
  return (
    <div className="flex items-end gap-[2px]" style={{ height: 20 }}>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="wave-bar rounded-full"
          style={{
            width: 2.5,
            height: '100%',
            backgroundColor: active ? 'var(--green)' : 'var(--ghost)',
            animationDelay: `${(i * 0.07) % 1.4}s`,
            animationPlayState: active ? 'running' : 'paused',
            transition: 'background-color 0.3s',
          }}
        />
      ))}
    </div>
  )
}

// ─── Preset quick questions ───────────────────────────────────────────────────
const QUICK_QUESTIONS = [
  'Walk me through your most complex project.',
  'What is your strongest technical skill and how have you used it?',
  'Describe a time you had to debug a difficult production issue.',
  'How do you approach system design?',
  'What do you consider your biggest professional achievement?',
]

// ─── Component ────────────────────────────────────────────────────────────────
export default function RecruiterDashboard({ kb }: Props) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'init',
      role: 'twin',
      content: `Hi! I'm ${kb.candidateName}'s verified Digital Twin. I've been trained on their resume and live interview answers. Ask me anything about their skills, projects, or experience — I'll answer based only on what they've actually proven.`,
      source: 'System initialized — Digital Twin active.',
      timestamp: new Date(),
    },
  ])

  const [input, setInput]             = useState('')
  const [isLoading, setIsLoading]     = useState(false)
  const [isSpeaking, setIsSpeaking]   = useState(false)
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const [activeSource, setActiveSource] = useState('')
  const [history, setHistory]         = useState<Array<{ role: string; content: string }>>([])
  const [audioError, setAudioError]   = useState('')

  const chatEndRef  = useRef<HTMLDivElement>(null)
  const inputRef    = useRef<HTMLInputElement>(null)
  const audioRef    = useRef<HTMLAudioElement | null>(null)

  // Auto-scroll
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  // Cleanup audio on unmount
  useEffect(() => () => { audioRef.current?.pause() }, [])

  // ── Play ElevenLabs audio buffer ──────────────────────────────────────────
  const playElevenLabsAudio = useCallback(async (text: string): Promise<void> => {
    return new Promise(async (resolve) => {
      try {
        setIsSpeaking(true)
        setAudioError('')

        const res = await fetch('/api/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
        })

        if (!res.ok) {
          const err = await res.json()
          throw new Error(err.error || `ElevenLabs error ${res.status}`)
        }

        const audioBuffer = await res.arrayBuffer()
        const blob        = new Blob([audioBuffer], { type: 'audio/mpeg' })
        const url         = URL.createObjectURL(blob)

        if (audioRef.current) {
          audioRef.current.pause()
          URL.revokeObjectURL(audioRef.current.src)
        }

        const audio       = new Audio(url)
        audioRef.current  = audio

        audio.onended = () => {
          setIsSpeaking(false)
          URL.revokeObjectURL(url)
          resolve()
        }

        audio.onerror = () => {
          setIsSpeaking(false)
          URL.revokeObjectURL(url)
          resolve()
        }

        await audio.play()
      } catch (err: any) {
        console.error('[ElevenLabs]', err)
        setAudioError(`Voice error: ${err.message}`)
        setIsSpeaking(false)
        resolve()
      }
    })
  }, [])

  // ── Stop audio ────────────────────────────────────────────────────────────
  const stopAudio = useCallback(() => {
    audioRef.current?.pause()
    if (audioRef.current) URL.revokeObjectURL(audioRef.current.src)
    audioRef.current = null
    setIsSpeaking(false)
  }, [])

  // ── Send message ──────────────────────────────────────────────────────────
  const sendMessage = useCallback(async (question: string) => {
    if (!question.trim() || isLoading) return

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'recruiter',
      content: question.trim(),
      timestamp: new Date(),
    }
    const loadingMsg: Message = {
      id: `loading-${Date.now()}`,
      role: 'twin',
      content: '',
      timestamp: new Date(),
      isLoading: true,
    }

    setMessages(prev => [...prev, userMsg, loadingMsg])
    setInput('')
    setIsLoading(true)
    stopAudio()

    try {
      const res  = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: question.trim(),
          knowledgeBase: kb.combined,
          candidateName: kb.candidateName,
          history,
        }),
      })

      const data = await res.json()

      if (!data.success && !data.answer) throw new Error(data.error)

      const twinMsg: Message = {
        id: `twin-${Date.now()}`,
        role: 'twin',
        content: data.answer,
        source: data.source,
        timestamp: new Date(),
      }

      setMessages(prev => prev.filter(m => !m.isLoading).concat(twinMsg))
      setActiveSource(data.source || '')

      setHistory(prev => [
        ...prev,
        { role: 'recruiter', content: question.trim() },
        { role: 'twin',      content: data.answer },
      ])

      // ── Play ElevenLabs voice ──────────────────────────────────────────
      if (voiceEnabled && data.answer) {
        await playElevenLabsAudio(data.answer)
      }
    } catch (err: any) {
      setMessages(prev => prev.filter(m => !m.isLoading).concat({
        id: `err-${Date.now()}`,
        role: 'twin',
        content: 'I had trouble answering that question. Please check the API configuration or try again.',
        source: `Error: ${err.message}`,
        timestamp: new Date(),
        audioError: true,
      }))
    } finally {
      setIsLoading(false)
    }
  }, [isLoading, kb, history, voiceEnabled, playElevenLabsAudio, stopAudio])

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="h-screen flex flex-col overflow-hidden">

      {/* ── Top Nav ── */}
      <header className="flex-shrink-0 flex items-center justify-between px-6 py-4
        border-b border-[var(--border)] bg-[var(--void)]/90 backdrop-blur-sm z-10">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[var(--green)] to-[var(--cyan)] flex items-center justify-center">
              <Brain style={{ width: 18, height: 18, color: 'black' }} />
            </div>
            <span className="font-display text-lg font-bold">
              Neuro<span style={{ color: 'var(--green)' }}>Twin</span>
            </span>
          </div>
          <div className="h-4 w-px bg-[var(--ghost)]" />
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[var(--green)] animate-pulse" />
            <span className="font-mono text-xs tracking-widest uppercase" style={{ color: 'var(--green)' }}>
              Twin Active
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Audio status */}
          {isSpeaking && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--border-g)] bg-[var(--glow-g)]">
              <WaveformBars active count={10} />
              <span className="font-mono text-[11px]" style={{ color: 'var(--green)' }}>Speaking</span>
            </div>
          )}

          {/* Voice toggle */}
          <button
            onClick={() => { setVoiceEnabled(p => !p); stopAudio() }}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border font-mono text-[11px] transition-all tracking-wide ${
              voiceEnabled
                ? 'border-[var(--border-g)] bg-[var(--glow-g)] text-[var(--green)]'
                : 'border-[var(--ghost)] bg-[var(--card)] text-[var(--muted)]'
            }`}
          >
            {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            ElevenLabs {voiceEnabled ? 'On' : 'Off'}
          </button>

          {/* Candidate name */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--ghost)] bg-[var(--card)]">
            <User className="w-3.5 h-3.5 text-[var(--muted)]" />
            <span className="font-mono text-[11px] text-[var(--muted)]">{kb.candidateName}</span>
          </div>
        </div>
      </header>

      {/* ── Main: Chat | Evidence Panel ── */}
      <div className="flex-1 flex overflow-hidden min-h-0">

        {/* ──── LEFT: Chat ──── */}
        <div className="flex-1 flex flex-col min-w-0 border-r border-[var(--border)]">

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
            {messages.map(msg => (
              <div
                key={msg.id}
                className={`flex gap-3 bubble-in ${msg.role === 'recruiter' ? 'flex-row-reverse' : 'flex-row'}`}
              >
                {/* Avatar */}
                <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center border ${
                  msg.role === 'twin'
                    ? 'bg-[var(--glow-g)] border-[var(--border-g)]'
                    : 'bg-[rgba(139,92,246,0.1)] border-[rgba(139,92,246,0.25)]'
                }`}>
                  {msg.role === 'twin'
                    ? <Bot className="w-4 h-4" style={{ color: 'var(--green)' }} />
                    : <User className="w-4 h-4" style={{ color: 'var(--violet)' }} />
                  }
                </div>

                {/* Bubble */}
                <div className={`max-w-[78%] rounded-2xl px-5 py-4 ${
                  msg.role === 'twin'
                    ? 'bg-[var(--card)] border border-[var(--border)] rounded-tl-sm'
                    : 'bg-[rgba(139,92,246,0.08)] border border-[rgba(139,92,246,0.18)] rounded-tr-sm'
                }`}>
                  {msg.isLoading ? (
                    <div className="flex items-center gap-2">
                      {[0,1,2].map(i => (
                        <div key={i} className="w-2 h-2 rounded-full bg-[var(--green)] animate-bounce"
                          style={{ animationDelay: `${i * 0.14}s` }} />
                      ))}
                      <span className="text-xs font-mono text-[var(--muted)] ml-1">Twin is thinking…</span>
                    </div>
                  ) : (
                    <p className="text-[var(--prose)] text-sm leading-relaxed">{msg.content}</p>
                  )}

                  {/* Evidence trigger */}
                  {msg.role === 'twin' && msg.source && !msg.isLoading && (
                    <button
                      onClick={() => setActiveSource(msg.source!)}
                      className="mt-3 flex items-center gap-1.5 font-mono text-[10px] tracking-wider transition-colors"
                      style={{ color: 'rgba(0,255,171,0.5)' }}
                      onMouseEnter={e => (e.currentTarget.style.color = 'var(--green)')}
                      onMouseLeave={e => (e.currentTarget.style.color = 'rgba(0,255,171,0.5)')}
                    >
                      <Shield className="w-3 h-3" />
                      View source evidence →
                    </button>
                  )}

                  {msg.audioError && (
                    <div className="mt-2 flex items-center gap-1.5 font-mono text-[10px]" style={{ color: 'var(--amber)' }}>
                      <AlertCircle className="w-3 h-3" />
                      Check ElevenLabs config
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {/* Audio error banner */}
          {audioError && (
            <div className="mx-6 mb-3 flex items-center gap-3 px-4 py-3 rounded-xl border border-[rgba(255,184,48,0.3)] bg-[rgba(255,184,48,0.06)]">
              <AlertCircle className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--amber)' }} />
              <p className="text-xs font-mono text-[var(--muted)]">{audioError}</p>
              <button onClick={() => setAudioError('')} className="ml-auto text-[var(--muted)] hover:text-white text-xs">✕</button>
            </div>
          )}

          {/* Quick questions */}
          <div className="px-6 py-2.5 border-t border-[var(--border)]">
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {QUICK_QUESTIONS.map(q => (
                <button
                  key={q}
                  onClick={() => sendMessage(q)}
                  disabled={isLoading}
                  className="flex-shrink-0 text-[11px] font-mono text-[var(--muted)] hover:text-white
                    px-3 py-1.5 rounded-lg border border-[var(--ghost)] hover:border-[var(--border-g)]
                    bg-[var(--card)] hover:bg-[var(--glow-g)] transition-all disabled:opacity-40"
                >
                  {q.length > 42 ? q.slice(0, 42) + '…' : q}
                </button>
              ))}
            </div>
          </div>

          {/* Input bar */}
          <div className="px-6 py-5 border-t border-[var(--border)]">
            <div className="flex gap-3 items-center bg-[var(--card)] border border-[var(--ghost)]
              rounded-2xl px-5 py-3.5 focus-within:border-[var(--border-g)] transition-all">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage(input)}
                placeholder="Ask the Digital Twin anything…"
                className="flex-1 bg-transparent text-[var(--prose)] text-sm outline-none font-body
                  placeholder:text-[var(--ghost)]"
              />
              <button
                onClick={() => sendMessage(input)}
                disabled={!input.trim() || isLoading}
                className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0
                  text-black bg-[var(--green)] hover:brightness-110 transition-all
                  disabled:opacity-30 disabled:cursor-not-allowed"
              >
                {isLoading
                  ? <Loader2 className="w-4 h-4 animate-spin" />
                  : <Send className="w-4 h-4" />
                }
              </button>
            </div>
          </div>
        </div>

        {/* ──── RIGHT: Trust & Evidence Panel ──── */}
        <div className="w-80 xl:w-96 flex-shrink-0 flex flex-col bg-[var(--surface)] overflow-hidden">

          <div className="px-5 py-5 border-b border-[var(--border)]">
            <div className="flex items-center gap-2 mb-1">
              <Shield className="w-4 h-4" style={{ color: 'var(--green)' }} />
              <h3 className="font-display text-sm font-bold text-white">Trust &amp; Evidence</h3>
            </div>
            <p className="text-xs font-mono text-[var(--muted)]">Real-time proof — no hallucinations</p>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">

            {/* Live source */}
            <div className={`rounded-xl border p-4 transition-all duration-500 ${
              activeSource
                ? 'border-[var(--border-g)] bg-[var(--glow-g)] source-flash'
                : 'border-[var(--ghost)] bg-[var(--card)]'
            }`}>
              <div className="flex items-center gap-2 mb-3">
                <div className={`w-2 h-2 rounded-full ${activeSource ? 'bg-[var(--green)] animate-pulse' : 'bg-[var(--ghost)]'}`} />
                <span className="font-mono text-[10px] text-[var(--muted)] tracking-widest uppercase">
                  Live Evidence
                </span>
              </div>

              {activeSource ? (
                <div className="border-l-2 border-[var(--green)] pl-3">
                  <Quote className="w-3 h-3 mb-1.5 opacity-50" style={{ color: 'var(--green)' }} />
                  <p className="text-[var(--prose)] text-xs leading-relaxed">{activeSource}</p>
                </div>
              ) : (
                <p className="text-[var(--ghost)] text-xs font-mono">
                  Ask a question to see the evidence trail…
                </p>
              )}
            </div>

            {/* Knowledge base stats */}
            <div className="rounded-xl border border-[var(--ghost)] bg-[var(--card)] p-4">
              <h4 className="font-mono text-[10px] text-[var(--muted)] uppercase tracking-widest mb-3">
                Twin Knowledge Base
              </h4>
              <div className="space-y-2.5">
                {[
                  { icon: FileText, label: 'Resume Data',        color: 'var(--cyan)',   value: 'Loaded' },
                  { icon: Mic,      label: 'Verified Answers',    color: 'var(--amber)',  value: `${kb.answers.length} Q&A` },
                  { icon: Zap,      label: 'Anti-BS Layer',       color: 'var(--violet)', value: 'Active' },
                  { icon: Sparkles, label: 'ElevenLabs Voice',    color: 'var(--green)',  value: voiceEnabled ? 'On' : 'Off' },
                ].map(({ icon: Icon, label, color, value }) => (
                  <div key={label} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5" style={{ color }} />
                      <span className="text-xs font-body text-[var(--muted)]">{label}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3 h-3" style={{ color: 'var(--green)' }} />
                      <span className="font-mono text-[11px]" style={{ color: 'var(--green)' }}>{value}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Interview transcript log */}
            {kb.answers.length > 0 && (
              <div className="rounded-xl border border-[var(--ghost)] bg-[var(--card)] p-4">
                <h4 className="font-mono text-[10px] text-[var(--muted)] uppercase tracking-widest mb-3">
                  Verified Interview Log
                </h4>
                <div className="space-y-4">
                  {kb.answers.map((qa, i) => (
                    <div key={i}>
                      <div className="flex items-center gap-1.5 mb-1">
                        <ChevronRight className="w-3 h-3" style={{ color: 'var(--green)' }} />
                        <p className="font-mono text-[10px] text-[var(--muted)]">
                          Q{i + 1}: {qa.question.slice(0, 55)}…
                        </p>
                      </div>
                      <p className="text-[11px] font-body text-[var(--muted)] pl-4 leading-relaxed line-clamp-3">
                        {qa.transcript.slice(0, 120)}{qa.transcript.length > 120 ? '…' : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Footer watermark */}
            <div className="rounded-xl border border-dashed border-[var(--ghost)] p-4 text-center">
              <Brain className="w-5 h-5 text-[var(--ghost)] mx-auto mb-2" />
              <p className="font-mono text-[10px] text-[var(--ghost)] uppercase tracking-widest">
                Gemini · ElevenLabs · WebSpeech
              </p>
              <p className="font-mono text-[10px] text-[var(--ghost)] mt-0.5">
                By Eklavya &amp; Team Samarth
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

'use client'

import { useState, useCallback, useRef } from 'react'
import {
  Upload, FileText, Zap, Brain, Shield, Mic,
  ArrowRight, AlertTriangle, CheckCircle2, Sparkles
} from 'lucide-react'

interface Props {
  onComplete: (resumeText: string, candidateName: string) => void
}

type Phase = 'idle' | 'selected' | 'parsing' | 'done' | 'error'

export default function UploadStep({ onComplete }: Props) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [isDragging, setIsDragging] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [progress, setProgress] = useState(0)
  const [statusMsg, setStatusMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const acceptFile = useCallback((f: File) => {
    if (f.type !== 'application/pdf') { setErrorMsg('Only PDF files are accepted.'); return }
    if (f.size > 10 * 1024 * 1024) { setErrorMsg('File must be under 10 MB.'); return }
    setFile(f)
    setErrorMsg('')
    setPhase('selected')
  }, [])

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    const f = e.dataTransfer.files[0]
    if (f) acceptFile(f)
  }, [acceptFile])

  const handleParse = async () => {
    if (!file) return
    setPhase('parsing')
    setProgress(8)
    setStatusMsg('Reading PDF structure...')

    try {
      const fd = new FormData()
      fd.append('resume', file)

      setProgress(25); setStatusMsg('Extracting text layers...')
      const res = await fetch('/api/parse', { method: 'POST', body: fd })
      setProgress(65); setStatusMsg('Building knowledge index...')

      const data = await res.json()
      if (!data.success) throw new Error(data.error || 'Parse failed')

      setProgress(100); setStatusMsg('Neural twin initialized ✓')
      setPhase('done')

      setTimeout(() => onComplete(data.text, data.candidateName), 700)
    } catch (err: any) {
      setErrorMsg(err.message || 'Parsing failed — please try another PDF.')
      setPhase('error')
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* ── Nav ── */}
      <nav className="flex items-center justify-between px-8 py-5 border-b border-[var(--border)]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[var(--green)] to-[var(--cyan)] flex items-center justify-center">
            <Brain className="w-4.5 h-4.5 text-black" style={{ width: 18, height: 18 }} />
          </div>
          <span className="font-display text-[1.2rem] font-bold tracking-tight">
            Neuro<span className="text-green-glow" style={{ color: 'var(--green)' }}>Twin</span>
          </span>
        </div>
        <span className="font-mono text-xs text-[var(--muted)] tracking-[0.15em] uppercase">
          By Eklavya &amp; Team Samarth
        </span>
      </nav>

      {/* ── Hero ── */}
      <section className="flex flex-1 flex-col items-center justify-center px-4 py-16 gap-12">
        {/* Headline */}
        <div className="text-center max-w-2xl animate-[fadeIn_0.5s_ease-out]">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[var(--border-g)] bg-[var(--glow-g)] mb-7">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--green)] animate-pulse" />
            <span className="font-mono text-[11px] text-[var(--green)] tracking-[0.18em] uppercase">
              AI-Native · Anti-BS Verified · Voice Cloned
            </span>
          </div>
          <h1 className="font-display text-[3.5rem] md:text-[5rem] font-extrabold leading-none mb-6 tracking-tight">
            Your Resume.<br />
            <span className="text-green-glow" style={{ color: 'var(--green)' }}>Alive.</span>
          </h1>
          <p className="text-[var(--muted)] text-base md:text-lg leading-relaxed">
            Upload your PDF. Get verified by AI on live video. Let your cloned voice
            interview recruiters — 24/7, zero scheduling.
          </p>
        </div>

        {/* ── Upload Card ── */}
        <div className="w-full max-w-xl">

          {/* Idle / Selected state */}
          {(phase === 'idle' || phase === 'selected') && !errorMsg && (
            <>
              {phase === 'idle' ? (
                <div
                  onDragOver={e => { e.preventDefault(); setIsDragging(true) }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => inputRef.current?.click()}
                  className={`
                    relative rounded-2xl border-2 border-dashed p-14 flex flex-col items-center gap-5
                    cursor-pointer transition-all duration-300 group dot-grid
                    ${isDragging
                      ? 'border-[var(--green)] bg-[var(--glow-g)] scale-[1.01]'
                      : 'border-[var(--ghost)] hover:border-[rgba(0,255,171,0.35)] hover:bg-[var(--glow-g)]'}
                  `}
                >
                  <input ref={inputRef} type="file" accept=".pdf" className="hidden"
                    onChange={e => e.target.files?.[0] && acceptFile(e.target.files[0])} />

                  <div className={`
                    w-16 h-16 rounded-2xl flex items-center justify-center border transition-all duration-300
                    ${isDragging ? 'bg-[var(--glow-g)] border-[var(--border-g)]' : 'bg-[var(--ghost)] border-[var(--border)] group-hover:border-[var(--border-g)]'}
                  `}>
                    <Upload className={`w-7 h-7 transition-colors ${isDragging ? 'text-[var(--green)]' : 'text-[var(--muted)] group-hover:text-[var(--green)]'}`} />
                  </div>

                  <div className="text-center">
                    <p className="font-display text-xl text-white mb-1.5">Drop your resume here</p>
                    <p className="text-[var(--muted)] text-sm">
                      or <span style={{ color: 'var(--green)' }}>click to browse</span> · PDF only · max 10 MB
                    </p>
                  </div>
                </div>
              ) : (
                /* File selected, ready to parse */
                <div className="rounded-2xl border border-[var(--border-g)] bg-[var(--card)] p-8 animate-[slideUp_0.35s_cubic-bezier(0.16,1,0.3,1)]">
                  {/* File row */}
                  <div className="flex items-center gap-4 mb-8">
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-[var(--glow-g)] border border-[var(--border-g)]">
                      <FileText className="w-6 h-6" style={{ color: 'var(--green)' }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-display text-white font-semibold truncate">{file?.name}</p>
                      <p className="text-[var(--muted)] text-xs mt-0.5 font-mono">
                        {file ? (file.size / 1024).toFixed(1) : ''}  KB · PDF
                      </p>
                    </div>
                    <button
                      onClick={() => { setFile(null); setPhase('idle') }}
                      className="text-[var(--muted)] hover:text-white text-sm transition-colors px-2"
                    >✕</button>
                  </div>

                  <button
                    onClick={handleParse}
                    className="w-full py-4 rounded-xl font-display font-bold text-black text-base
                      bg-[var(--green)] hover:brightness-110 transition-all flex items-center justify-center gap-3
                      shadow-[0_0_24px_rgba(0,255,171,0.35)]"
                  >
                    <Zap className="w-5 h-5" />
                    Build My Digital Twin
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              )}
            </>
          )}

          {/* Parsing progress */}
          {phase === 'parsing' && (
            <div className="rounded-2xl border border-[var(--border-g)] bg-[var(--card)] p-8 animate-[fadeIn_0.3s_ease-out]">
              <div className="flex items-center gap-4 mb-8">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-[var(--glow-g)] border border-[var(--border-g)]">
                  <FileText className="w-6 h-6" style={{ color: 'var(--green)' }} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-display text-white font-semibold truncate">{file?.name}</p>
                </div>
              </div>

              <div className="mb-2 flex justify-between items-center">
                <span className="font-mono text-[11px] tracking-widest uppercase" style={{ color: 'var(--green)' }}>
                  {statusMsg}
                </span>
                <span className="font-mono text-xs text-[var(--muted)]">{progress}%</span>
              </div>
              <div className="h-1 rounded-full bg-[var(--ghost)] overflow-hidden">
                <div className="h-full rounded-full progress-bar" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          {/* Done flash */}
          {phase === 'done' && (
            <div className="rounded-2xl border border-[var(--border-g)] bg-[var(--glow-g)] p-8 flex items-center gap-4 animate-[fadeIn_0.3s_ease-out]">
              <CheckCircle2 className="w-8 h-8 flex-shrink-0" style={{ color: 'var(--green)' }} />
              <div>
                <p className="font-display text-white font-semibold">Resume parsed successfully</p>
                <p className="text-[var(--muted)] text-sm mt-0.5 font-mono">Launching interview phase…</p>
              </div>
            </div>
          )}

          {/* Error */}
          {(phase === 'error' || errorMsg) && (
            <div className="rounded-2xl border border-[rgba(255,71,87,0.4)] bg-[rgba(255,71,87,0.06)] p-5 flex items-start gap-3 mt-4 animate-[slideUp_0.3s_ease-out]">
              <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: 'var(--red)' }} />
              <div>
                <p className="text-white font-semibold text-sm mb-0.5">Upload error</p>
                <p className="text-[var(--muted)] text-sm">{errorMsg}</p>
                <button onClick={() => { setPhase('idle'); setErrorMsg(''); setFile(null) }}
                  className="mt-3 text-xs font-mono underline" style={{ color: 'var(--green)' }}>
                  Try again
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Feature pills */}
        <div className="flex flex-wrap justify-center gap-3">
          {[
            { Icon: Shield,   label: 'Anti-BS Verified' },
            { Icon: Mic,      label: 'Live Speech-to-Text' },
            { Icon: Sparkles, label: 'ElevenLabs Voice Clone' },
            { Icon: Brain,    label: 'Gemini-Powered RAG' },
          ].map(({ Icon, label }) => (
            <div key={label} className="flex items-center gap-2 px-4 py-2 rounded-full border border-[var(--ghost)] bg-[var(--card)] text-[var(--muted)] text-sm">
              <Icon className="w-3.5 h-3.5" style={{ color: 'var(--green)' }} />
              {label}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

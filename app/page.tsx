'use client'

import { useState } from 'react'
import UploadStep from '@/components/UploadStep'
import InterviewStep from '@/components/InterviewStep'
import RecruiterDashboard from '@/components/RecruiterDashboard'

export type Step = 'upload' | 'interview' | 'dashboard'

export interface KnowledgeBase {
  resumeText: string
  candidateName: string
  questions: string[]
  answers: Array<{ question: string; transcript: string }>
  combined: string  // the full RAG context sent to Gemini
}

export default function Home() {
  const [step, setStep] = useState<Step>('upload')
  const [kb, setKb] = useState<KnowledgeBase | null>(null)

  const handleUploadDone = (resumeText: string, candidateName: string) => {
    setKb({ resumeText, candidateName, questions: [], answers: [], combined: '' })
    setStep('interview')
  }

  const handleInterviewDone = (
    questions: string[],
    answers: Array<{ question: string; transcript: string }>
  ) => {
    if (!kb) return
    const interviewBlock = answers
      .map((a, i) => `--- INTERVIEW Q${i + 1} ---\nQuestion: ${a.question}\nAnswer: ${a.transcript}`)
      .join('\n\n')

    const combined = `=== RESUME ===\n${kb.resumeText}\n\n=== VERIFIED INTERVIEW ANSWERS ===\n${interviewBlock}`

    setKb({ ...kb, questions, answers, combined })
    setStep('dashboard')
  }

  return (
    <main className="min-h-screen bg-mesh">
      {step === 'upload' && (
        <UploadStep onComplete={handleUploadDone} />
      )}
      {step === 'interview' && kb && (
        <InterviewStep
          resumeText={kb.resumeText}
          candidateName={kb.candidateName}
          onComplete={handleInterviewDone}
        />
      )}
      {step === 'dashboard' && kb && (
        <RecruiterDashboard kb={kb} />
      )}
    </main>
  )
}

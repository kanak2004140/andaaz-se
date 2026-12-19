import { Check, CloudUpload, Ear, PenLine, Sparkles } from 'lucide-react'

export const STAGES = [
  { key: 'upload', label: 'Uploading', sub: 'Sending the voice note to Amazon S3', icon: CloudUpload },
  { key: 'listen', label: 'Listening', sub: 'Amazon Transcribe is hearing every word', icon: Ear },
  { key: 'write', label: 'Writing recipe', sub: 'Amazon Bedrock is turning andaaz into amounts', icon: PenLine },
  { key: 'ready', label: 'Ready', sub: 'Saved to your Family Cookbook', icon: Sparkles },
]

const LINES = {
  upload: ['Wrapping the recording in a warm shawl…', 'Off it goes to the cloud…'],
  listen: ['Listening closely, the way you would to Nani…', 'Catching every "thoda sa" and "andaaz se"…', 'Hindi, English, Hinglish, all welcome…'],
  write: ['Turning "ek mutthi" into grams…', 'Measuring the ghee (generously)…', 'Writing it down neatly, step by step…'],
  ready: ['Ready to cook!'],
}

export default function Progress({ stage, uploadPct = 0, tick = 0 }) {
  const idx = STAGES.findIndex((s) => s.key === stage)
  const lines = LINES[stage] || ['']
  const line = lines[tick % lines.length]

  return (
    <div className="card p-5 sm:p-7 animate-fade-up" role="status" aria-live="polite">
      <div className="flex items-center justify-between gap-4">
        <h3 className="font-serif text-xl sm:text-2xl font-semibold">Cooking up your recipe</h3>
        <span className="text-sm text-ink-500 tabular-nums">
          {Math.min(idx + 1, 4)}/4
        </span>
      </div>

      {/* bar */}
      <div className="mt-4 h-2.5 rounded-full bg-cream-200 overflow-hidden">
        <div
          className="h-full rounded-full bg-linear-to-r from-turmeric-400 via-saffron-500 to-chili-500 transition-all duration-700 relative overflow-hidden"
          style={{ width: `${idx === 0 ? 4 + uploadPct * 21 : idx === 3 ? 100 : 25 + idx * 25 - 8}%` }}
        >
          {idx < 3 && <div className="absolute inset-0 shimmer-bar animate-shimmer" />}
        </div>
      </div>

      <ol className="mt-6 grid gap-3 sm:grid-cols-4">
        {STAGES.map((s, i) => {
          const done = i < idx || (i === 3 && idx === 3)
          const active = i === idx && idx < 3
          const Icon = s.icon
          return (
            <li
              key={s.key}
              className={`flex sm:flex-col items-center sm:items-start gap-3 rounded-2xl p-3 transition-all duration-500 ${
                active ? 'bg-saffron-300/20 ring-1 ring-saffron-400/50' : done ? 'bg-cardamom-100/70' : 'opacity-55'
              }`}
            >
              <span
                className={`relative grid place-items-center size-10 shrink-0 rounded-full transition-colors duration-500 ${
                  done ? 'bg-cardamom-500 text-white' : active ? 'bg-saffron-500 text-white' : 'bg-cream-200 text-ink-500'
                }`}
              >
                {active && <span className="absolute inset-0 rounded-full bg-saffron-500 animate-pulse-ring" />}
                {done ? <Check className="size-5" strokeWidth={3} /> : <Icon className="size-5 relative" />}
              </span>
              <div>
                <div className="font-semibold text-ink-900">{s.label}</div>
                <div className="text-xs text-ink-500 leading-snug">{s.sub}</div>
              </div>
            </li>
          )
        })}
      </ol>

      <p key={line} className="mt-5 text-center font-serif italic text-ink-500 animate-fade-up">
        {stage === 'upload' && uploadPct > 0 && uploadPct < 1 ? `Uploading… ${Math.round(uploadPct * 100)}%` : line}
      </p>
    </div>
  )
}

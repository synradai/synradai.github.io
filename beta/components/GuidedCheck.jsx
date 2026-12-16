import { useState } from 'react'
import { checkResultLabel, kindLabel, stepHint } from '../lib/locations.js'
import { shrinkDataUrl } from '../lib/qrForms.js'
import { Field } from './ui.jsx'

// Phase 2 scan pages. No login: a crew member scans the location sticker,
// picks a check, and is walked through it one item at a time.

async function readPhoto(file) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Could not read that photo.'))
    reader.readAsDataURL(file)
  })
  return shrinkDataUrl(dataUrl, 200000)
}

function perthNow() {
  return new Intl.DateTimeFormat('en-AU', {
    timeZone: 'Australia/Perth',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date())
}

export function LocationLanding({ pack, onPick }) {
  const brand = pack.clientName || pack.siteName || 'Safe Intelligence'
  return (
    <div className="p2 p2-public">
      {pack.logoUrl ? <img className="public-logo" src={pack.logoUrl} alt="" /> : null}
      <p className="p2-eyebrow">{kindLabel(pack.kind)} · {brand}</p>
      <h1>{pack.label || 'This location'}</h1>
      <p className="lede">Pick the check for this area. It takes a couple of minutes. No login needed.</p>
      <div className="p2-tiles">
        {(pack.checks || []).map((check) => (
          <button key={check.id} type="button" className="p2-tile" onClick={() => onPick(check)}>
            <strong>{check.title}</strong>
            <span>{check.guided ? `Guided · ${check.questions.length} items, one at a time` : 'Form'}</span>
          </button>
        ))}
      </div>
      {pack.siteName ? <p className="muted p2-foot">{pack.siteName}</p> : null}
    </div>
  )
}

export default function GuidedCheck({ pack, form, person, setPerson, onSubmit, onBack }) {
  const questions = form.questions || []
  const [phase, setPhase] = useState('who')
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState({})
  const [notes, setNotes] = useState({})
  const [photos, setPhotos] = useState({})
  const [showExtra, setShowExtra] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const question = questions[index]
  const total = questions.length
  const where = pack.label || pack.siteName || 'this area'

  const send = async (stopAt) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const outcome = await onSubmit({ answers, notes, photos, stopAt })
      if (!outcome?.ok) {
        setError(outcome?.error || 'The check could not be filed. Try again.')
        return
      }
      setResult({ ...outcome, at: perthNow() })
      setPhase(outcome.stopped ? 'stop' : 'done')
      window.scrollTo(0, 0)
    } catch {
      setError('The check could not be filed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const pick = (value) => {
    const next = { ...answers, [question.id]: value }
    setAnswers(next)
    setError('')
    if (value === 'no') {
      setPhase('fail')
      return
    }
    setShowExtra(false)
    if (index + 1 < total) setIndex(index + 1)
    else setPhase('review')
  }

  const back = () => {
    setError('')
    setShowExtra(false)
    if (phase === 'fail') {
      setPhase('step')
      return
    }
    if (phase === 'review') {
      setPhase('step')
      setIndex(total - 1)
      return
    }
    if (index > 0) setIndex(index - 1)
    else setPhase('who')
  }

  const photoInput = (id) => (
    <Field label="Photo" hint="Optional.">
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        capture="environment"
        onChange={async (event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          try {
            const data = await readPhoto(file)
            setPhotos((prev) => ({ ...prev, [id]: data }))
          } catch (err) {
            setError(err.message)
          }
        }}
      />
      {photos[id] ? <img className="public-photo" src={photos[id]} alt="" /> : null}
    </Field>
  )

  if (phase === 'stop') {
    const failed = result?.failed?.[0]?.label || question?.label || ''
    return (
      <div className="p2-stop" role="alert">
        <p className="p2-stop-word">STOP</p>
        <h1>Do not proceed</h1>
        <p className="p2-stop-lede">This check failed. Do not start work here until a supervisor has fixed it and signed it off.</p>
        <dl className="p2-facts">
          <div><dt>Failed item</dt><dd>{failed}</dd></div>
          <div><dt>Location</dt><dd>{where}</dd></div>
          <div><dt>Check</dt><dd>{form.title}</dd></div>
          <div><dt>Checked by</dt><dd>{person.name}</dd></div>
          <div><dt>When</dt><dd>{result?.at}</dd></div>
          {notes[result?.failed?.[0]?.id] ? <div><dt>Note</dt><dd>{notes[result.failed[0].id]}</dd></div> : null}
        </dl>
        <p className="p2-stop-sent">{result?.actionId ? 'A supervisor action has been raised in the app.' : 'Tell your supervisor now. The check is on record.'}</p>
      </div>
    )
  }

  if (phase === 'done') {
    return (
      <div className="p2 p2-public">
        <div className="p2-ok-band">All clear</div>
        <h1>{form.title} done</h1>
        <p className="lede">{where} · {result?.at}. You can start.</p>
        <ul className="p2-summary">
          {questions.map((item) => (
            <li key={item.id}>
              <span className={`reg-chip status ${answers[item.id] === 'yes' ? 'ok' : 'muted'}`}>{checkResultLabel(answers[item.id])}</span>
              <span>{item.label}</span>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div className="p2 p2-public">
      <p className="p2-eyebrow">{where} · {form.title}</p>

      {phase === 'who' && (
        <>
          <h1>Who is doing this check?</h1>
          <p className="lede">{total} items, one at a time. A Fail on any item stops the job and tells the supervisor.</p>
          <Field label="Your name">
            <input value={person.name} autoComplete="name" onChange={(event) => setPerson({ ...person, name: event.target.value })} />
          </Field>
          <Field label="Company" hint="Optional">
            <input value={person.company} autoComplete="organization" onChange={(event) => setPerson({ ...person, company: event.target.value })} />
          </Field>
          {error && <p className="p2-error">{error}</p>}
          <div className="p2-row">
            <button type="button" className="p2-btn" onClick={() => {
              if (!person.name.trim()) {
                setError('Add your name.')
                return
              }
              setError('')
              setIndex(0)
              setPhase('step')
            }}>Start check</button>
            {onBack && (pack.checks || []).length > 1 ? <button type="button" className="p2-btn ghost" onClick={onBack}>Other checks</button> : null}
          </div>
        </>
      )}

      {phase === 'step' && question && (
        <>
          <div className="p2-progress" aria-label={`Item ${index + 1} of ${total}`}>
            <span style={{ width: `${Math.round(((index) / total) * 100)}%` }} />
          </div>
          <p className="p2-count">Item {index + 1} of {total}</p>
          <h1 className="p2-item">{question.label}</h1>
          {stepHint(question) ? <p className="lede">{stepHint(question)}</p> : null}
          <div className="p2-choice" role="group" aria-label={question.label}>
            <button type="button" className={`pass${answers[question.id] === 'yes' ? ' on' : ''}`} onClick={() => pick('yes')}>Pass</button>
            <button type="button" className={`fail${answers[question.id] === 'no' ? ' on' : ''}`} onClick={() => pick('no')}>Fail</button>
            <button type="button" className={`na${answers[question.id] === 'na' ? ' on' : ''}`} onClick={() => pick('na')}>N/A</button>
          </div>
          {!showExtra && (
            <button type="button" className="text-btn p2-extra" onClick={() => setShowExtra(true)}>
              {notes[question.id] || photos[question.id] ? 'Note or photo added · edit' : 'Add a note or photo'}
            </button>
          )}
          {showExtra && (
            <div className="p2-card">
              <Field label="Note" hint="Optional.">
                <textarea rows={2} value={notes[question.id] || ''} onChange={(event) => setNotes({ ...notes, [question.id]: event.target.value })} />
              </Field>
              {photoInput(question.id)}
            </div>
          )}
          {error && <p className="p2-error">{error}</p>}
          <div className="p2-row">
            <button type="button" className="p2-btn ghost" onClick={back}>Back</button>
          </div>
        </>
      )}

      {phase === 'fail' && question && (
        <>
          <div className="p2-fail-band">Failed item</div>
          <h1 className="p2-item">{question.label}</h1>
          <p className="lede">Say what is wrong so the supervisor can fix it. A photo helps.</p>
          <Field label="What is wrong?">
            <textarea rows={3} value={notes[question.id] || ''} onChange={(event) => setNotes({ ...notes, [question.id]: event.target.value })} />
          </Field>
          {photoInput(question.id)}
          {error && <p className="p2-error">{error}</p>}
          <div className="p2-row">
            <button type="button" className="p2-btn danger" disabled={busy} onClick={() => send(question.id)}>
              {busy ? 'Sending…' : 'Stop the job'}
            </button>
            <button type="button" className="p2-btn ghost" disabled={busy} onClick={back}>I picked Fail by mistake</button>
          </div>
        </>
      )}

      {phase === 'review' && (
        <>
          <h1>Check complete</h1>
          <p className="lede">Nothing failed. Send it to finish.</p>
          <ul className="p2-summary">
            {questions.map((item) => (
              <li key={item.id}>
                <span className={`reg-chip status ${answers[item.id] === 'yes' ? 'ok' : 'muted'}`}>{checkResultLabel(answers[item.id])}</span>
                <span>{item.label}{notes[item.id] ? ` — ${notes[item.id]}` : ''}</span>
              </li>
            ))}
          </ul>
          {error && <p className="p2-error">{error}</p>}
          <div className="p2-row">
            <button type="button" className="p2-btn" disabled={busy} onClick={() => send('')}>{busy ? 'Sending…' : 'Finish check'}</button>
            <button type="button" className="p2-btn ghost" disabled={busy} onClick={back}>Back</button>
          </div>
        </>
      )}
    </div>
  )
}

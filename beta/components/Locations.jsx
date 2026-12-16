import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { DEFAULT_LOCATION_CHECKS, LOCATION_KINDS, encodeLocation, isLocationCode, kindLabel, locationChecks, parseLocation } from '../lib/locations.js'
import { formUrl, resolveQrForms } from '../lib/qrForms.js'
import { formatWhen } from '../lib/time.js'
import { Field } from './ui.jsx'

// Phase 2 admin: locations per site, each with one QR sticker.

export default function Locations({ app }) {
  const forms = resolveQrForms(app.qrForms)
  const codes = useMemo(() => (app.qrCodes || []).filter((code) => isLocationCode(code) && code.active), [app.qrCodes])
  const [name, setName] = useState('')
  const [kind, setKind] = useState('crib')
  const [checkIds, setCheckIds] = useState(DEFAULT_LOCATION_CHECKS.crib)
  const [images, setImages] = useState({})
  const [printId, setPrintId] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const siteName = app.site?.siteName || (app.site?.sites || []).find((item) => item.id === app.site?.activeSiteId)?.name || ''

  useEffect(() => { app.refreshQr?.() }, [])

  useEffect(() => {
    let cancel = false
    ;(async () => {
      const next = {}
      for (const code of codes) {
        next[code.id] = await QRCode.toDataURL(formUrl(code.token), {
          errorCorrectionLevel: 'M',
          margin: 1,
          width: 360,
          color: { dark: '#1c2430', light: '#ffffff' },
        })
      }
      if (!cancel) setImages(next)
    })()
    return () => { cancel = true }
  }, [codes])

  useEffect(() => {
    if (printId === '') return undefined
    const done = () => setPrintId('')
    window.addEventListener('afterprint', done)
    const timer = setTimeout(() => window.print(), 150)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('afterprint', done)
    }
  }, [printId])

  const pickKind = (next) => {
    setKind(next)
    setCheckIds(DEFAULT_LOCATION_CHECKS[next] || ['take5'])
  }

  const toggle = (id) => setCheckIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))

  const create = async () => {
    setError('')
    if (!name.trim()) {
      setError('Name the location. Example: Crib room, Yard 1.')
      return
    }
    setBusy(true)
    try {
      await app.addQrCode({ targetType: 'location', targetId: encodeLocation(kind, checkIds), label: name.trim() })
      setName('')
    } catch (err) {
      setError(err.message || 'Could not create that location.')
    } finally {
      setBusy(false)
    }
  }

  const lastFor = (code) => (app.submissions || []).find((row) => row.qrId === code.id)

  return (
    <div className={`p2${printId ? ' p2-printing' : ''}`}>
      <p className="p2-eyebrow">Locations · {siteName || 'This site'}</p>
      <h1>Location QR codes</h1>
      <p className="lede">One sticker per place: crib rooms, stores, work areas. Not on gear. A crew member scans it, picks a check, and is walked through it. No login. A Fail stops the job and raises an action for the supervisor.</p>

      {app.canManageSites ? (
        <div className="p2-card no-print">
          <h2>Add a location</h2>
          <Field label="Location name" hint="Printed on the sticker. Example: Crib room, Yard 1.">
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <fieldset className="p2-fieldset">
            <legend>Type of place</legend>
            <div className="p2-chips">
              {LOCATION_KINDS.map((item) => (
                <button key={item.id} type="button" className={`p2-chip${kind === item.id ? ' on' : ''}`} onClick={() => pickKind(item.id)}>{item.label}</button>
              ))}
            </div>
          </fieldset>
          <fieldset className="p2-fieldset">
            <legend>Checks offered here</legend>
            {forms.map((form) => (
              <label key={form.id} className="checkline">
                <input type="checkbox" checked={checkIds.includes(form.id)} onChange={() => toggle(form.id)} />
                <span>{form.title}{form.guided ? ' · guided' : ''}</span>
              </label>
            ))}
          </fieldset>
          {error && <p className="p2-error">{error}</p>}
          <button type="button" className="p2-btn" disabled={busy} onClick={create}>{busy ? 'Saving…' : 'Create location and QR'}</button>
        </div>
      ) : (
        <p className="muted no-print">Organisation admins add locations. You can still print the stickers.</p>
      )}

      <div className="p2-row no-print">
        <a className="p2-btn ghost" href="#/hse/actions">Supervisor actions</a>
        <a className="p2-btn ghost" href="#/hse/forms">Check history</a>
        {codes.length > 0 && <button type="button" className="p2-btn ghost" onClick={() => setPrintId('all')}>Print all stickers</button>}
      </div>

      {codes.length === 0 && <p className="muted">No locations on this site yet.</p>}
      <div className="p2-locs">
        {codes.map((code) => {
          const checks = locationChecks(code, forms)
          const last = lastFor(code)
          const skip = printId && printId !== 'all' && printId !== code.id
          return (
            <article key={code.id} className={`p2-loc${skip ? ' p2-skip' : ''}`}>
              <div className="p2-loc-band no-print">{kindLabel(parseLocation(code.targetId).kind)}</div>
              <div className="p2-loc-body">
                <div className="p2-sticker">
                  {images[code.id] ? <img src={images[code.id]} alt={`QR code for ${code.label}`} /> : <p className="muted">Preparing code…</p>}
                  <div className="p2-sticker-text">
                    <strong>{code.label}</strong>
                    <span>Scan for site checks</span>
                    <span className="p2-sticker-site">{siteName}</span>
                  </div>
                </div>
                <div className="p2-loc-info no-print">
                  <span className="p2-loc-checks">{checks.map((item) => item.title).join(' · ') || 'No checks'}</span>
                  {last ? (
                    <span className="p2-loc-last">
                      <span className={`reg-chip status ${last.stopped ? 'lock' : 'ok'}`}>{last.stopped ? 'Stopped' : 'Passed'}</span>
                      {last.formTitle} · {last.personName} · {formatWhen(last.createdAt)}
                    </span>
                  ) : <span className="muted">No checks yet.</span>}
                  <div className="p2-row">
                    <button type="button" className="p2-btn" onClick={() => setPrintId(code.id)}>Print sticker</button>
                    <a className="p2-btn ghost" href={formUrl(code.token).replace(/^.*#/, '#')}>Open scan page</a>
                    {app.canManageSites && (
                      <button type="button" className="text-btn" onClick={() => app.setQrActive(code.id, false)}>Remove</button>
                    )}
                  </div>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}

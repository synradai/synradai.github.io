import { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { newToken, scanUrl, tokenFromScan } from './lib/ids.js'
import { REGISTERS, isTagged, registerById } from './lib/registers.js'
import { addItem, applyTag, counts, itemState, setService, signIn, signOut } from './lib/rules.js'
import { watchCamera } from './lib/scan.js'
import { seedState } from './lib/seed.js'
import { loadPerson, loadState, savePerson, saveState } from './lib/store.js'
import { TAG_COLOURS, quarterBounds, tagStatus } from './lib/tagging.js'
import { formatDay, formatWhen, perthDate } from './lib/time.js'

function readRoute() {
  const hash = window.location.hash.replace(/^#/, '') || '/'
  const parts = hash.split('/').filter(Boolean)
  if (parts[0] === 'r' && parts[1]) return { name: 'register', id: parts[1] }
  if (parts[0] === 'i' && parts[1]) return { name: 'item', token: decodeURIComponent(parts[1]) }
  if (parts[0] === 's' && parts[1]) return { name: 'scan', token: decodeURIComponent(parts[1]), fromCode: true }
  if (parts[0] === 'scan') return { name: 'scan' }
  if (parts[0] === 'labels') return { name: 'labels', id: parts[1] || '' }
  if (parts[0] === 'quarter') return { name: 'quarter' }
  if (parts[0] === 'history') return { name: 'history' }
  if (parts[0] === 'settings') return { name: 'settings' }
  if (parts[0] === 'add') return { name: 'add', id: parts[1] || 'electrical' }
  return { name: 'home' }
}

function go(hash) {
  window.location.hash = hash
}

function gearBase() {
  return `${window.location.origin}${import.meta.env.BASE_URL}`
}

export default function GearApp() {
  const [db, setDb] = useState(() => loadState())
  const [person, setPerson] = useState(() => loadPerson())
  const [route, setRoute] = useState(() => readRoute())
  const [notice, setNotice] = useState('')
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const onHash = () => {
      setRoute(readRoute())
      setNotice('')
    }
    window.addEventListener('hashchange', onHash)
    const timer = setInterval(() => setNow(new Date()), 60000)
    return () => {
      window.removeEventListener('hashchange', onHash)
      clearInterval(timer)
    }
  }, [])

  const commit = (next, message) => {
    setDb(next)
    saveState(next)
    if (message) setNotice(message)
  }

  const remember = (name) => {
    const clean = String(name || '').trim()
    setPerson(clean)
    savePerson(clean)
  }

  const item = useMemo(() => {
    const token = route.token
    if (!token) return null
    return db.items.find((row) => row.token === token) || null
  }, [db.items, route.token])

  const quarter = quarterBounds(now)
  const summary = counts(db, now)

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="#/" onClick={() => setNotice('')}>
          <span className="mark" aria-hidden="true" />
          <span>
            <strong>{db.company || 'Site store'}</strong>
            <em>Gear register</em>
          </span>
        </a>
        <p className={`quarter-chip tag-${quarter.tag.id}`}>
          {quarter.tag.label} · {quarter.tag.season}
        </p>
      </header>

      {notice ? (
        <p className="notice" role="status">
          {notice}
          <button type="button" onClick={() => setNotice('')}>Dismiss</button>
        </p>
      ) : null}

      <main>
        {route.name === 'home' ? <Home db={db} now={now} summary={summary} quarter={quarter} /> : null}
        {route.name === 'register' ? <Register db={db} now={now} id={route.id} /> : null}
        {route.name === 'item' || (route.name === 'scan' && route.token) ? (
          <ItemPage
            item={item}
            db={db}
            now={now}
            person={person}
            remember={remember}
            commit={commit}
            scanned={Boolean(route.fromCode)}
          />
        ) : null}
        {route.name === 'scan' && !route.token ? <ScanPage /> : null}
        {route.name === 'labels' ? <Labels db={db} registerId={route.id} /> : null}
        {route.name === 'quarter' ? <QuarterBoard db={db} now={now} quarter={quarter} /> : null}
        {route.name === 'history' ? <History db={db} /> : null}
        {route.name === 'settings' ? (
          <Settings db={db} setDb={setDb} commit={commit} setNotice={setNotice} />
        ) : null}
        {route.name === 'add' ? (
          <AddItem registerId={route.id} db={db} now={now} commit={commit} person={person} />
        ) : null}
      </main>

      <nav className="dock" aria-label="Register">
        <a href="#/" className={route.name === 'home' ? 'on' : ''}>Home</a>
        <a href="#/scan" className={route.name === 'scan' ? 'on' : ''}>Scan</a>
        <a href="#/quarter" className={route.name === 'quarter' ? 'on' : ''}>Quarter</a>
        <a href="#/history" className={route.name === 'history' ? 'on' : ''}>History</a>
        <a href="#/settings" className={route.name === 'settings' ? 'on' : ''}>Store</a>
      </nav>
    </div>
  )
}

function Home({ db, now, summary, quarter }) {
  const overdue = db.items.filter((item) => item.status === 'out' && item.dueBack && item.dueBack < perthDate(now))
  return (
    <section className="stack">
      <div className={`hero tag-${quarter.tag.id}`}>
        <p className="eyebrow">This quarter</p>
        <h1>{quarter.tag.label} tags</h1>
        <p>{formatDay(quarter.start)} to {formatDay(quarter.end)}. Tagged gear with any other colour stays locked out.</p>
      </div>
      <a className="scan-cta" href="#/scan">Scan a QR code</a>
      <div className="stats">
        <Stat label="In store" value={summary.inStore} />
        <Stat label="Signed out" value={summary.out} />
        <Stat label="Locked out" value={summary.locked} />
        <Stat label="Out of service" value={summary.oos} />
      </div>
      {overdue.length ? (
        <p className="warn">{overdue.length} signed-out {overdue.length === 1 ? 'item is' : 'items are'} past the due-back date.</p>
      ) : null}
      <div className="cards">
        {REGISTERS.map((reg) => {
          const rows = db.items.filter((item) => item.register === reg.id)
          const locked = rows.filter((item) => itemState(item, now).state === 'locked').length
          const out = rows.filter((item) => item.status === 'out').length
          return (
            <a key={reg.id} className="card" href={`#/r/${reg.id}`}>
              <h2>{reg.label}</h2>
              <p>{reg.blurb}</p>
              <span>{rows.length} items · {out} out{reg.tagged ? ` · ${locked} locked` : ''}</span>
            </a>
          )
        })}
      </div>
    </section>
  )
}

function Stat({ label, value }) {
  return (
    <div className="stat">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  )
}

function Register({ db, now, id }) {
  const reg = registerById(id)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  if (!reg) {
    return <Empty title="Unknown register" text="Go back to the four registers on the home screen." />
  }
  const rows = db.items
    .filter((item) => item.register === reg.id)
    .filter((item) => {
      const hay = `${item.name} ${item.assetId} ${item.holder} ${item.location}`.toLowerCase()
      if (query && !hay.includes(query.toLowerCase())) return false
      const state = itemState(item, now).state
      if (filter === 'all') return true
      return state === filter
    })
  const filters = reg.tagged
    ? [['all', 'All'], ['in', 'In store'], ['out', 'Out'], ['locked', 'Locked'], ['oos', 'Out of service']]
    : [['all', 'All'], ['in', 'In store'], ['out', 'Out'], ['oos', 'Out of service']]

  return (
    <section className="stack">
      <p className="eyebrow">{reg.tagged ? 'Quarterly register' : 'Tool store'}</p>
      <div className="title-row">
        <h1>{reg.label}</h1>
        <a className="text-btn" href={`#/add/${reg.id}`}>Add item</a>
      </div>
      <p className="lede">{reg.blurb}</p>
      <label className="field">
        <span>Find</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, asset ID, or person" />
      </label>
      <div className="chips">
        {filters.map(([value, label]) => (
          <button key={value} type="button" className={filter === value ? 'on' : ''} onClick={() => setFilter(value)}>{label}</button>
        ))}
      </div>
      <div className="list">
        {rows.length === 0 ? <p className="empty">No items match.</p> : null}
        {rows.map((item) => (
          <ItemRow key={item.id} item={item} now={now} />
        ))}
      </div>
      <a className="text-btn" href={`#/labels/${reg.id}`}>Print labels for this register</a>
    </section>
  )
}

function ItemRow({ item, now }) {
  const state = itemState(item, now)
  return (
    <a className={`row state-${state.state}`} href={`#/i/${item.token}`}>
      <span className="row-main">
        <strong>{item.name}</strong>
        <em>{item.assetId} · {item.location}</em>
      </span>
      <span className="row-side">
        <b>{state.label}</b>
        {state.reason ? <em>{state.reason}</em> : null}
      </span>
    </a>
  )
}

function ItemPage({ item, db, now, person, remember, commit, scanned }) {
  const [name, setName] = useState(person)
  const [dueBack, setDueBack] = useState('')
  const [note, setNote] = useState('')
  const [condition, setCondition] = useState('ok')
  const [error, setError] = useState('')
  const [qr, setQr] = useState('')
  const reg = item ? registerById(item.register) : null

  useEffect(() => {
    setName(person)
    setDueBack('')
    setNote('')
    setCondition('ok')
    setError('')
  }, [item?.id, person])

  useEffect(() => {
    let cancel = false
    if (!item) return undefined
    QRCode.toDataURL(scanUrl(item.token, gearBase()), {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 280,
      color: { dark: '#1c1915', light: '#ffffff' },
    }).then((url) => { if (!cancel) setQr(url) })
    return () => { cancel = true }
  }, [item])

  if (!item) {
    return <Empty title="No item for that code" text="Scan again, or open the register and check the sticker." />
  }

  const state = itemState(item, now)
  const tag = isTagged(item.register) ? tagStatus(item, now) : null

  const take = (event) => {
    event.preventDefault()
    const result = signOut(db, { token: item.token, person: name, dueBack, note }, now)
    if (!result.ok) {
      setError(result.error)
      return
    }
    remember(name)
    commit(result.state, `${item.name} signed out to ${name.trim()}.`)
  }

  const giveBack = (event) => {
    event.preventDefault()
    const result = signIn(db, { token: item.token, person: name, condition, note }, now)
    if (!result.ok) {
      setError(result.error)
      return
    }
    remember(name)
    commit(result.state, condition === 'damaged' ? `${item.name} is out of service.` : `${item.name} is back in store.`)
  }

  return (
    <section className="stack item-page">
      {scanned ? <p className="eyebrow">Scanned</p> : <p className="eyebrow">{reg?.label}</p>}
      <h1>{item.name}</h1>
      <p className="lede">{item.assetId} · {item.location}</p>
      <p className={`banner state-${state.state}`}>{state.label}{state.reason ? ` · ${state.reason}` : ''}</p>
      {item.example ? <p className="hint">Example item. Replace it with the gear on this site.</p> : null}

      {tag ? (
        <div className="tag-card">
          <span className={`swatch tag-${item.tagColour || 'none'}`} />
          <div>
            <strong>{tag.label}</strong>
            <p>
              {item.tagColour ? `${item.tagColour} tag` : 'No colour'}
              {item.taggedOn ? ` · ${formatDay(item.taggedOn)}` : ''}
              {` · needs ${tag.due.tag.label.toLowerCase()}`}
            </p>
          </div>
        </div>
      ) : null}

      {state.state === 'in' ? (
        <form className="panel" onSubmit={take}>
          <h2>Sign out</h2>
          <label className="field">
            <span>Person taking it</span>
            <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required />
          </label>
          <label className="field">
            <span>Due back</span>
            <input type="date" value={dueBack} onChange={(event) => setDueBack(event.target.value)} />
          </label>
          <label className="field">
            <span>Note</span>
            <input value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          {error ? <p className="error">{error}</p> : null}
          <button className="primary" type="submit">Sign out</button>
        </form>
      ) : null}

      {state.state === 'out' ? (
        <form className="panel" onSubmit={giveBack}>
          <h2>Sign in</h2>
          <p className="lede">Out to {item.holder || 'someone'}{item.signedOutAt ? ` · ${formatWhen(item.signedOutAt)}` : ''}{item.dueBack ? ` · due ${formatDay(item.dueBack)}` : ''}</p>
          <label className="field">
            <span>Person bringing it back</span>
            <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required />
          </label>
          <fieldset className="choice">
            <legend>Condition</legend>
            <label><input type="radio" name="condition" checked={condition === 'ok'} onChange={() => setCondition('ok')} /> Good</label>
            <label><input type="radio" name="condition" checked={condition === 'damaged'} onChange={() => setCondition('damaged')} /> Damaged</label>
          </fieldset>
          <label className="field">
            <span>{condition === 'damaged' ? 'What is wrong' : 'Note'}</span>
            <input value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          {error ? <p className="error">{error}</p> : null}
          <button className="primary" type="submit">Sign in</button>
        </form>
      ) : null}

      {state.state === 'locked' ? (
        <p className="warn">This item stays in the store until it has this quarter’s tag.</p>
      ) : null}
      {state.state === 'oos' ? <p className="warn">{item.oosReason || 'Out of service.'}</p> : null}

      {isTagged(item.register) ? <TagForm item={item} db={db} now={now} commit={commit} /> : null}
      <ServiceForm item={item} db={db} now={now} commit={commit} />

      <div className="panel qr-panel">
        <h2>Sticker</h2>
        {qr ? <img src={qr} alt={`QR code for ${item.name}`} width="180" height="180" /> : null}
        <p className="hint">{item.assetId}</p>
        <button type="button" className="text-btn" onClick={() => window.print()}>Print this label</button>
      </div>
      <a className="text-btn" href={`#/r/${item.register}`}>Back to {reg?.short}</a>
    </section>
  )
}

function TagForm({ item, db, now, commit }) {
  const due = quarterBounds(now)
  const [colour, setColour] = useState(due.tag.id)
  const [taggedOn, setTaggedOn] = useState(perthDate(now))
  const [error, setError] = useState('')

  const save = (event) => {
    event.preventDefault()
    const result = applyTag(db, { itemId: item.id, tagColour: colour, taggedOn, person: 'Store' }, now)
    if (!result.ok) {
      setError(result.error)
      return
    }
    commit(result.state, `${item.name} tagged ${colour}.`)
  }

  return (
    <form className="panel" onSubmit={save}>
      <h2>Record a tag</h2>
      <p className="lede">This quarter is {due.tag.label.toLowerCase()}. A tag from another quarter stays locked out.</p>
      <div className="colour-row">
        {TAG_COLOURS.map((tag) => (
          <button
            key={tag.id}
            type="button"
            className={`colour tag-${tag.id}${colour === tag.id ? ' on' : ''}`}
            onClick={() => setColour(tag.id)}
          >
            {tag.label}
          </button>
        ))}
      </div>
      <label className="field">
        <span>Tagged on</span>
        <input type="date" value={taggedOn} onChange={(event) => setTaggedOn(event.target.value)} required />
      </label>
      {error ? <p className="error">{error}</p> : null}
      <button className="primary" type="submit">Save tag</button>
    </form>
  )
}

function ServiceForm({ item, db, now, commit }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const out = item.status === 'oos'

  const save = (event) => {
    event.preventDefault()
    const result = setService(db, { itemId: item.id, status: out ? 'in' : 'oos', reason, person: 'Store' }, now)
    if (!result.ok) {
      setError(result.error)
      return
    }
    commit(result.state, out ? `${item.name} is back in service.` : `${item.name} is out of service.`)
    setReason('')
  }

  if (item.status === 'out') return null

  return (
    <form className="panel" onSubmit={save}>
      <h2>{out ? 'Return to service' : 'Out of service'}</h2>
      {out ? null : (
        <label className="field">
          <span>Reason</span>
          <input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Damaged, failed test, missing part" />
        </label>
      )}
      {error ? <p className="error">{error}</p> : null}
      <button className="secondary" type="submit">{out ? 'Return to service' : 'Take out of service'}</button>
    </form>
  )
}

function ScanPage() {
  const videoRef = useRef(null)
  const [manual, setManual] = useState('')
  const [error, setError] = useState('')
  const [camera, setCamera] = useState('starting')

  useEffect(() => {
    let stop = () => {}
    let cancel = false
    const video = videoRef.current
    if (!video) return undefined
    watchCamera(video, (text) => {
      const token = tokenFromScan(text)
      if (!token) {
        setError('That code is not a gear sticker.')
        return
      }
      go(`/s/${token}`)
    }).then((halt) => {
      if (cancel) halt()
      else {
        stop = halt
        setCamera('on')
      }
    }).catch((err) => {
      if (!cancel) {
        setCamera('off')
        setError(err.message || 'Camera is not available. Type the code instead.')
      }
    })
    return () => {
      cancel = true
      stop()
    }
  }, [])

  const submit = (event) => {
    event.preventDefault()
    const token = tokenFromScan(manual)
    if (!token) {
      setError('Enter the code from the sticker, or paste the link.')
      return
    }
    go(`/s/${token}`)
  }

  return (
    <section className="stack">
      <p className="eyebrow">Sign in and out</p>
      <h1>Scan</h1>
      <p className="lede">Point the camera at the sticker on the gear. The same code signs an item out and back in.</p>
      <div className="camera">
        <video ref={videoRef} muted playsInline />
        {camera !== 'on' ? <p>{camera === 'starting' ? 'Opening the camera…' : 'Camera is off. Type the code below.'}</p> : null}
      </div>
      <form className="panel" onSubmit={submit}>
        <label className="field">
          <span>Or type the code</span>
          <input value={manual} onChange={(event) => setManual(event.target.value)} autoCapitalize="off" autoCorrect="off" />
        </label>
        {error ? <p className="error">{error}</p> : null}
        <button className="primary" type="submit">Open item</button>
      </form>
    </section>
  )
}

function Labels({ db, registerId }) {
  const [images, setImages] = useState({})
  const rows = db.items.filter((item) => !registerId || item.register === registerId)
  const reg = registerById(registerId)

  useEffect(() => {
    let cancel = false
    ;(async () => {
      const next = {}
      for (const item of rows) {
        next[item.token] = await QRCode.toDataURL(scanUrl(item.token, gearBase()), {
          errorCorrectionLevel: 'M',
          margin: 1,
          width: 240,
          color: { dark: '#1c1915', light: '#ffffff' },
        })
      }
      if (!cancel) setImages(next)
    })()
    return () => { cancel = true }
  }, [db.items, registerId])

  return (
    <section className="stack labels-page">
      <p className="eyebrow">Stickers</p>
      <div className="title-row">
        <h1>{reg ? reg.label : 'All labels'}</h1>
        <button type="button" className="primary" onClick={() => window.print()}>Print</button>
      </div>
      <p className="lede no-print">Each sticker opens that item for sign-out or sign-in.</p>
      <div className="chips no-print">
        <a href="#/labels" className={!registerId ? 'on' : ''}>All</a>
        {REGISTERS.map((item) => (
          <a key={item.id} href={`#/labels/${item.id}`} className={registerId === item.id ? 'on' : ''}>{item.short}</a>
        ))}
      </div>
      <div className="label-grid">
        {rows.map((item) => (
          <article key={item.id} className="label">
            {images[item.token] ? <img src={images[item.token]} alt="" width="120" height="120" /> : <span className="label-wait" />}
            <strong>{item.name}</strong>
            <span>{item.assetId}</span>
            <em>{registerById(item.register)?.short}</em>
          </article>
        ))}
      </div>
    </section>
  )
}

function QuarterBoard({ db, now, quarter }) {
  const tagged = db.items.filter((item) => isTagged(item.register))
  const locked = tagged.filter((item) => itemState(item, now).state === 'locked')
  const dueSoon = tagged.filter((item) => {
    const state = itemState(item, now)
    return state.tag?.dueSoon && state.state !== 'locked'
  })
  const inDate = tagged.filter((item) => tagStatus(item, now).state === 'in_date')

  return (
    <section className="stack">
      <div className={`hero tag-${quarter.tag.id}`}>
        <p className="eyebrow">Tagging schedule</p>
        <h1>{quarter.tag.label} quarter</h1>
        <p>{formatDay(quarter.start)} to {formatDay(quarter.end)}. Electrical, rigging and lifting, and working-at-heights gear need this colour.</p>
      </div>
      <div className="stats">
        <Stat label="In date" value={inDate.length} />
        <Stat label="Locked out" value={locked.length} />
        <Stat label="Due soon" value={dueSoon.length} />
      </div>
      <h2>Locked out</h2>
      <div className="list">
        {locked.length === 0 ? <p className="empty">Every tagged item has this quarter’s colour and date.</p> : null}
        {locked.map((item) => <ItemRow key={item.id} item={item} now={now} />)}
      </div>
      {dueSoon.length ? (
        <>
          <h2>Quarter ends within 14 days</h2>
          <div className="list">
            {dueSoon.map((item) => <ItemRow key={item.id} item={item} now={now} />)}
          </div>
        </>
      ) : null}
      <div className="season-list">
        {TAG_COLOURS.map((tag) => (
          <p key={tag.id} className={tag.id === quarter.tag.id ? 'on' : ''}>
            <span className={`swatch tag-${tag.id}`} />
            {tag.label} · {tag.season}
          </p>
        ))}
      </div>
    </section>
  )
}

function History({ db }) {
  return (
    <section className="stack">
      <p className="eyebrow">Store log</p>
      <h1>History</h1>
      <div className="list">
        {db.moves.length === 0 ? <p className="empty">Sign-outs, returns, and tags will show here.</p> : null}
        {db.moves.map((move) => (
          <article key={move.id} className="row">
            <span className="row-main">
              <strong>{move.name}</strong>
              <em>{move.assetId} · {actionLabel(move.action)}{move.person ? ` · ${move.person}` : ''}</em>
            </span>
            <span className="row-side">
              <b>{formatWhen(move.at)}</b>
              {move.note ? <em>{move.note}</em> : null}
            </span>
          </article>
        ))}
      </div>
    </section>
  )
}

function actionLabel(action) {
  if (action === 'out') return 'Signed out'
  if (action === 'in') return 'Signed in'
  if (action === 'tag') return 'Tagged'
  if (action === 'oos') return 'Out of service'
  if (action === 'service') return 'Back in service'
  if (action === 'add') return 'Added'
  return action
}

function Settings({ db, setDb, commit, setNotice }) {
  const [company, setCompany] = useState(db.company || '')
  const fileRef = useRef(null)

  const saveName = (event) => {
    event.preventDefault()
    commit({ ...db, company: company.trim().slice(0, 80) || 'Site store' }, 'Store name saved.')
  }

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'gear-register.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  const importJson = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text())
      if (!parsed || !Array.isArray(parsed.items)) throw new Error('That file is not a gear register.')
      const next = {
        company: String(parsed.company || 'Site store').slice(0, 80),
        items: parsed.items,
        moves: Array.isArray(parsed.moves) ? parsed.moves : [],
      }
      setDb(next)
      saveState(next)
      setCompany(next.company)
      setNotice('Register imported.')
    } catch (err) {
      setNotice(err.message || 'Could not read that file.')
    }
  }

  const reset = () => {
    if (!window.confirm('Replace this register with the example items? Export first if you need a copy.')) return
    const next = seedState()
    setDb(next)
    saveState(next)
    setCompany(next.company)
    setNotice('Example register loaded.')
  }

  return (
    <section className="stack">
      <p className="eyebrow">This device</p>
      <h1>Store</h1>
      <p className="lede">The register stays on this tablet. Export a copy before you clear the browser or move to another device.</p>
      <form className="panel" onSubmit={saveName}>
        <label className="field">
          <span>Store name</span>
          <input value={company} onChange={(event) => setCompany(event.target.value)} />
        </label>
        <button className="primary" type="submit">Save name</button>
      </form>
      <div className="panel">
        <h2>Copy the register</h2>
        <div className="button-row">
          <button type="button" className="secondary" onClick={exportJson}>Export JSON</button>
          <button type="button" className="secondary" onClick={() => fileRef.current?.click()}>Import JSON</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json" hidden onChange={importJson} />
      </div>
      <a className="scan-cta" href="#/labels">Print all labels</a>
      <button type="button" className="text-btn" onClick={reset}>Load example items</button>
    </section>
  )
}

function AddItem({ registerId, db, now, commit, person }) {
  const start = registerById(registerId) || REGISTERS[0]
  const due = quarterBounds(now)
  const [register, setRegister] = useState(start.id)
  const [name, setName] = useState('')
  const [assetId, setAssetId] = useState('')
  const [location, setLocation] = useState('Store')
  const [notes, setNotes] = useState('')
  const [tagColour, setTagColour] = useState(due.tag.id)
  const [taggedOn, setTaggedOn] = useState(perthDate(now))
  const [error, setError] = useState('')
  const tagged = isTagged(register)

  const save = (event) => {
    event.preventDefault()
    const result = addItem(db, {
      register,
      name,
      assetId,
      location,
      notes,
      tagColour: tagged ? tagColour : '',
      taggedOn: tagged ? taggedOn : '',
      token: newToken(),
      person: person || 'Store',
    }, now)
    if (!result.ok) {
      setError(result.error)
      return
    }
    commit(result.state, `${result.item.name} added.`)
    go(`/i/${result.item.token}`)
  }

  return (
    <section className="stack">
      <p className="eyebrow">New sticker</p>
      <h1>Add item</h1>
      <form className="panel" onSubmit={save}>
        <label className="field">
          <span>Register</span>
          <select value={register} onChange={(event) => setRegister(event.target.value)}>
            {REGISTERS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(event) => setName(event.target.value)} required />
        </label>
        <label className="field">
          <span>Asset ID</span>
          <input value={assetId} onChange={(event) => setAssetId(event.target.value)} required />
        </label>
        <label className="field">
          <span>Location</span>
          <input value={location} onChange={(event) => setLocation(event.target.value)} />
        </label>
        {tagged ? (
          <>
            <div className="colour-row">
              {TAG_COLOURS.map((tag) => (
                <button key={tag.id} type="button" className={`colour tag-${tag.id}${tagColour === tag.id ? ' on' : ''}`} onClick={() => setTagColour(tag.id)}>
                  {tag.label}
                </button>
              ))}
            </div>
            <label className="field">
              <span>Tagged on</span>
              <input type="date" value={taggedOn} onChange={(event) => setTaggedOn(event.target.value)} />
            </label>
          </>
        ) : null}
        <label className="field">
          <span>Notes</span>
          <input value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>
        {error ? <p className="error">{error}</p> : null}
        <button className="primary" type="submit">Save and open sticker</button>
      </form>
    </section>
  )
}

function Empty({ title, text }) {
  return (
    <section className="stack">
      <h1>{title}</h1>
      <p className="lede">{text}</p>
      <a className="text-btn" href="#/">Back to the registers</a>
    </section>
  )
}

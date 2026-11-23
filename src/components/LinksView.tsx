import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpRight, Plus } from 'lucide-react'
import type { Repository } from '../data/repository'
import { normalizeSavedLink, safeWebUrl } from '../lib/saved-links'
import type { LinkDirection, SavedLink } from '../types'
import { WebLink } from './TextLinks'

type Props = {
  active: boolean
  repository: Repository
  onPendingChange: (pending: boolean) => void
}

export function LinksView({ active, repository, onPendingChange }: Props) {
  const [links, setLinks] = useState<SavedLink[] | null>(null)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [error, setError] = useState('')
  const request = useRef(0)
  const writing = useRef(false)
  const pending = busy || Boolean(name.trim() || url.trim())

  useEffect(() => onPendingChange(pending), [pending, onPendingChange])

  const load = useCallback(async () => {
    if (writing.current || document.hidden) return
    const sequence = ++request.current
    try {
      const saved = await repository.getLinks()
      if (sequence === request.current) {
        setLinks(saved)
        setLoadFailed(false)
      }
    } catch {
      if (sequence === request.current) setLoadFailed(true)
    }
  }, [repository])

  useEffect(() => {
    if (!active) return
    void load()
    window.addEventListener('focus', load)
    window.addEventListener('online', load)
    document.addEventListener('visibilitychange', load)
    return () => {
      request.current++
      window.removeEventListener('focus', load)
      window.removeEventListener('online', load)
      document.removeEventListener('visibilitychange', load)
    }
  }, [active, load])

  async function change(action: () => Promise<void>) {
    if (writing.current) return
    writing.current = true
    request.current++
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save links.')
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  function add(event: React.FormEvent) {
    event.preventDefault()
    const title = name.trim()
    if (!title) return
    const address = normalizeSavedLink(url)
    if (!address) {
      setError('Enter a valid HTTP or HTTPS address.')
      return
    }
    void change(async () => {
      const saved = await repository.createLink({ name: title, url: address })
      setLinks(current => [...(current ?? []), saved])
      setName('')
      setUrl('')
    })
  }

  function move(link: SavedLink, direction: LinkDirection) {
    void change(async () => setLinks(await repository.moveLink(link.id, direction)))
  }

  if (!active) return null
  return <section className="links-view" aria-labelledby="links-title">
    <h1 id="links-title">Links</h1>
    <form className="links-compose" onSubmit={add}>
      <input aria-label="Link name" placeholder="Name" value={name} onChange={event => setName(event.target.value)} maxLength={120} required disabled={busy || !links}/>
      <input aria-label="Link URL" placeholder="URL" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={url} onChange={event => setUrl(event.target.value)} maxLength={4096} required disabled={busy || !links}/>
      <button className="button primary" aria-label="Add link" disabled={busy || !links || !name.trim() || !url.trim()}><Plus size={18}/></button>
      {!busy && (name || url) && <button type="button" className="icon-button" aria-label="Clear link draft" onClick={() => { setName(''); setUrl(''); setError('') }}>×</button>}
    </form>
    {error && <p className="form-error" role="alert">{error}</p>}
    {loadFailed && <p className="form-error" role="alert">Could not load your links. <button className="links-retry" onClick={() => void load()}>Retry</button></p>}
    {!links && !loadFailed && <p className="links-empty" role="status">Loading links…</p>}
    {links?.length === 0 && <p className="links-empty">No links yet.</p>}
    {!!links?.length && <ol className="links-list" role="list" aria-label="Saved links">
      {links.map((link, index) => {
        const address = safeWebUrl(link.url)
        return <li key={link.id} className="links-row">
          <div className="links-entry">
            {address ? <WebLink href={address} title={address}>{link.name}<ArrowUpRight size={14} aria-hidden="true"/></WebLink> : <strong>{link.name}</strong>}
            <span>{link.url}</span>
          </div>
          <button type="button" className="icon-button" aria-label={`Move ${link.name} up`} disabled={busy || index === 0} onClick={() => move(link, -1)}><ArrowUp size={16}/></button>
          <button type="button" className="icon-button" aria-label={`Move ${link.name} down`} disabled={busy || index === links.length - 1} onClick={() => move(link, 1)}><ArrowDown size={16}/></button>
        </li>
      })}
    </ol>}
  </section>
}

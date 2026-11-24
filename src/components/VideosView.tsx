import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronDown, FolderPlus, Pencil, Plus, Trash2, X } from 'lucide-react'
import type { Repository } from '../data/repository'
import { normalizeSavedLink, safeWebUrl } from '../lib/saved-links'
import type { LinkDirection, SavedVideo, VideoStatus, VideoWatchlist } from '../types'
import { LinkedText, WebLink } from './TextLinks'

type Props = {
  active: boolean
  repository: Repository
  onPendingChange: (pending: boolean) => void
}

const statuses: Record<VideoStatus, string> = {
  queue: 'Queue',
  watch_again: 'Watch again',
  watched: 'Watched',
}

export function VideosView({ active, repository, onPendingChange }: Props) {
  const [collection, setCollection] = useState<VideoWatchlist | null>(null)
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [description, setDescription] = useState('')
  const [descriptionOpen, setDescriptionOpen] = useState(false)
  const [categoryId, setCategoryId] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [categoryName, setCategoryName] = useState('')
  const [statusFilter, setStatusFilter] = useState<VideoStatus | 'all'>('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [busy, setBusy] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [error, setError] = useState('')
  const titleInput = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  const writing = useRef(false)
  const hasDraft = Boolean(title || url || description || categoryId || editingId)
  const pending = busy || hasDraft || Boolean(categoryName.trim())

  useEffect(() => onPendingChange(pending), [pending, onPendingChange])

  const load = useCallback(async () => {
    if (writing.current || document.hidden) return
    const sequence = ++request.current
    try {
      const saved = await repository.getVideoWatchlist()
      if (sequence === request.current) {
        setCollection(saved)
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
      setError(failure instanceof Error ? failure.message : 'Could not save changes.')
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  function reset() {
    setTitle('')
    setUrl('')
    setDescription('')
    setDescriptionOpen(false)
    setCategoryId('')
    setEditingId(null)
    setError('')
  }

  function edit(video: SavedVideo) {
    setTitle(video.title)
    setUrl(video.url)
    setDescription(video.description)
    setDescriptionOpen(Boolean(video.description))
    setCategoryId(video.category_id ?? '')
    setEditingId(video.id)
    setError('')
    titleInput.current?.focus()
  }

  function setVideos(update: (videos: SavedVideo[]) => SavedVideo[]) {
    setCollection(current => current && { ...current, videos: update(current.videos) })
  }

  function replace(saved: SavedVideo) {
    setVideos(videos => videos.map(video => video.id === saved.id ? saved : video))
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const name = title.trim()
    if (!name) return
    const address = normalizeSavedLink(url)
    if (!address) {
      setError('Enter a valid HTTP or HTTPS video address.')
      return
    }
    const input = { title: name, url: address, description: description.trim(), category_id: categoryId || null }
    void change(async () => {
      if (editingId) {
        replace(await repository.saveVideo(editingId, input))
      } else {
        const saved = await repository.createVideo({ ...input, status: 'queue' })
        setVideos(videos => [...videos, saved])
        if (statusFilter !== 'all' && statusFilter !== 'queue') setStatusFilter('all')
        if (categoryFilter !== 'all' && categoryFilter !== categoryId) setCategoryFilter('all')
      }
      reset()
    })
  }

  function closeCategoryForm() {
    setCategoryOpen(false)
    setCategoryName('')
    setError('')
  }

  function createCategory(event: React.FormEvent) {
    event.preventDefault()
    const name = categoryName.trim()
    if (!name) return
    void change(async () => {
      const category = await repository.createVideoCategory(name)
      setCollection(current => current && { ...current, categories: [...current.categories, category] })
      if (hasDraft) setCategoryId(category.id)
      closeCategoryForm()
    })
  }

  function move(video: SavedVideo, neighbor: SavedVideo | undefined, direction: LinkDirection) {
    if (neighbor) void change(async () => {
      const ordered = await repository.moveVideo(video.id, neighbor.id, direction)
      setVideos(() => ordered)
    })
  }

  function remove(video: SavedVideo) {
    if (!window.confirm(`Remove “${video.title}” from your video watchlist?`)) return
    void change(async () => {
      await repository.removeVideo(video.id)
      setVideos(videos => videos.filter(item => item.id !== video.id))
      if (editingId === video.id) reset()
    })
  }

  if (!active) return null
  const categories = [...(collection?.categories ?? [])].sort((a, b) => a.name.localeCompare(b.name))
  const categoryNames = new Map(categories.map(category => [category.id, category.name]))
  const visible = collection?.videos.filter(video => (statusFilter === 'all' || video.status === statusFilter)
    && (categoryFilter === 'all' || (video.category_id ?? '') === categoryFilter)) ?? []
  const disabled = busy || !collection

  return <section className="videos-view" aria-labelledby="videos-title">
    <h1 id="videos-title">Video watchlist</h1>
    <form className="videos-compose" onSubmit={submit}>
      <div className="videos-inputs">
        <input ref={titleInput} aria-label="Video title" placeholder="Title" value={title} maxLength={200} required disabled={disabled} onChange={event => setTitle(event.target.value)}/>
        <input aria-label="Video URL" placeholder="Video URL" value={url} maxLength={4096} required disabled={disabled} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={event => setUrl(event.target.value)}/>
      </div>
      <div className="videos-compose-actions">
        <select aria-label="Video category" value={categoryId} disabled={disabled} onChange={event => setCategoryId(event.target.value)}>
          <option value="">Uncategorized</option>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
        <button className="icon-button" type="button" aria-label="New category" title="New category" aria-expanded={categoryOpen} disabled={disabled} onClick={() => categoryOpen ? closeCategoryForm() : setCategoryOpen(true)}><FolderPlus size={18}/></button>
        <button className="button primary" aria-label={editingId ? 'Save video' : 'Add video'} disabled={disabled || !title.trim() || !url.trim()}>{editingId ? <Check size={18}/> : <Plus size={18}/>}</button>
        {hasDraft && <button className="icon-button" type="button" aria-label="Cancel video edit" disabled={busy} onClick={reset}><X size={16}/></button>}
      </div>
      <button className="watchlist-description-toggle" type="button" aria-expanded={descriptionOpen} aria-controls="video-description" disabled={disabled} onClick={() => setDescriptionOpen(current => !current)}>
        <ChevronDown size={14} aria-hidden="true"/> Description
      </button>
      <textarea id="video-description" aria-label="Description" className="watchlist-description-input" hidden={!descriptionOpen} rows={2} maxLength={5000} value={description} disabled={disabled} onChange={event => setDescription(event.target.value)}/>
    </form>
    {categoryOpen && <form className="videos-category-form" onSubmit={createCategory}>
      <input aria-label="Category name" placeholder="New category name" value={categoryName} required maxLength={60} disabled={disabled} onChange={event => setCategoryName(event.target.value)}/>
      <button className="button primary" aria-label="Save category" disabled={disabled || !categoryName.trim()}><Check size={17}/></button>
      <button className="icon-button" type="button" aria-label="Cancel new category" disabled={busy} onClick={closeCategoryForm}><X size={16}/></button>
    </form>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {loadFailed && <p className="form-error" role="alert">Could not load your video watchlist. <button className="links-retry" onClick={() => void load()}>Retry</button></p>}
    {!collection && !loadFailed && <p className="links-empty" role="status">Loading videos…</p>}
    {collection && <>
      <div className="videos-filters" role="group" aria-label="Video filters">
        <select aria-label="Filter by video status" value={statusFilter} onChange={event => setStatusFilter(event.target.value as VideoStatus | 'all')}>
          <option value="all">All statuses</option>
          {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select aria-label="Filter by video category" value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}>
          <option value="all">All categories</option>
          <option value="">Uncategorized</option>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
      </div>
      {visible.length === 0 && <p className="links-empty" role="status">{collection.videos.length ? 'No videos match these filters.' : 'No videos yet.'}</p>}
      {visible.length > 0 && <ol className="links-list" role="list" aria-label="Saved videos">
        {visible.map((video, index) => {
          const address = safeWebUrl(video.url)
          return <li className="video-row" key={video.id}>
            <div className="video-row-main">
              <div className="links-entry">
                {address ? <WebLink href={address} title={address}>{video.title}<ArrowUpRight size={14} aria-hidden="true"/></WebLink> : <strong>{video.title}</strong>}
              </div>
              <button className="icon-button" aria-label={`Move ${video.title} up`} disabled={busy || index === 0} onClick={() => move(video, visible[index - 1], -1)}><ArrowUp size={15}/></button>
              <button className="icon-button" aria-label={`Move ${video.title} down`} disabled={busy || index === visible.length - 1} onClick={() => move(video, visible[index + 1], 1)}><ArrowDown size={15}/></button>
              <button className="icon-button" aria-label={`Edit ${video.title}`} disabled={busy || hasDraft} onClick={() => edit(video)}><Pencil size={15}/></button>
              <button className="icon-button" aria-label={`Remove ${video.title}`} disabled={busy} onClick={() => remove(video)}><Trash2 size={15}/></button>
            </div>
            <div className="video-row-meta">
              <select aria-label={`Status for ${video.title}`} value={video.status} disabled={busy} onChange={event => {
                const status = event.target.value as VideoStatus
                void change(async () => replace(await repository.saveVideo(video.id, { status })))
              }}>
                {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              {video.category_id && <span>{categoryNames.get(video.category_id)}</span>}
            </div>
            {video.description && <p className="watchlist-description"><LinkedText text={video.description}/></p>}
          </li>
        })}
      </ol>}
    </>}
  </section>
}

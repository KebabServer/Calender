import { format, addDays, subDays, addHours } from 'date-fns'
import type { CalendarEvent, EventInput, Note, DeletedLink, SavedLink, SavedLinkInput, LinkDirection, Task, TaskInput, TaskUpdates, SavedVideo, VideoCategory, VideoInput, VideoWatchlist, WatchItem, WatchInput, WatchUpdates } from '../types'
import { weeklyCopies } from '../lib/events'
import { nextIntervalTaskRefresh, nextTaskRefresh, refreshDemoTask, taskRefreshDue, TASK_TIMEZONE } from '../lib/task-refresh'
import { supabase } from '../lib/supabase'

type RecordedEpisode = { season: number; episode: number }

export interface Repository {
  getTasks(): Promise<Task[]>
  createTask(input: TaskInput): Promise<Task>
  saveTask(id: string, updates: TaskUpdates): Promise<Task>
  removeTask(id: string): Promise<void>
  restoreTask(task: Task): Promise<Task>
  getLinks(signal?: AbortSignal): Promise<SavedLink[]>
  createLink(input: SavedLinkInput): Promise<SavedLink>
  moveLink(id: string, direction: LinkDirection): Promise<SavedLink[]>
  removeLink(id: string): Promise<DeletedLink>
  restoreLink(link: DeletedLink): Promise<SavedLink[]>
  getVideoWatchlist(signal?: AbortSignal): Promise<VideoWatchlist>
  createVideoCategory(name: string): Promise<VideoCategory>
  createVideo(input: VideoInput): Promise<SavedVideo>
  saveVideo(id: string, updates: Partial<VideoInput>): Promise<SavedVideo>
  moveVideo(id: string, neighbor: string, direction: LinkDirection): Promise<SavedVideo[]>
  removeVideo(id: string): Promise<void>
  getWatchlist(signal?: AbortSignal): Promise<WatchItem[]>
  createWatchItem(input: WatchInput): Promise<WatchItem>
  saveWatchItem(id: string, updates: WatchUpdates, previousEpisode?: RecordedEpisode): Promise<WatchItem>
  removeWatchItem(id: string): Promise<void>
  getNotes(): Promise<Note[]>
  getEvents(): Promise<CalendarEvent[]>
  createNote(): Promise<Note>
  saveNote(id: string, updates: Partial<Pick<Note, 'title' | 'content' | 'pinned'>>): Promise<void>
  removeNote(id: string): Promise<void>
  createEvent(input: EventInput): Promise<CalendarEvent>
  saveEvent(id: string, updates: EventInput): Promise<void>
  saveEventWithCopies(input: EventInput, id: string | undefined, count: number): Promise<CalendarEvent[]>
  removeEvent(id: string): Promise<void>
}

function demoSeed(): { notes: Note[]; events: CalendarEvent[]; tasks: Task[]; watchlist: WatchItem[]; links: SavedLink[]; videoWatchlist: VideoWatchlist } {
  const now = new Date()
  const stamp = now.toISOString()
  const d = (offset: number) => format(addDays(now, offset), 'yyyy-MM-dd')
  const time = (hours: number) => format(addHours(now, hours), 'HH:mm')
  return {
    tasks: [],
    watchlist: [],
    links: [],
    videoWatchlist: { videos: [], categories: [] },
    notes: [
      { id: 'demo-note-1', title: 'A little space to think', content: '## Welcome to Daymark ✨\n\nYour thoughts deserve a calm place to land. Capture ideas, keep plans close, and make space for the important things.\n\n- [x] Explore your notes\n- [ ] Add a new note\n- [ ] Plan something on your calendar\n\n**Tip:** Your demo notes live in this browser. Connect Supabase when you are ready to sync devices.', pinned: true, created_at: stamp, updated_at: stamp },
      { id: 'demo-note-2', title: 'Ideas worth keeping', content: '## Small sparks\n\n- A weekend photo walk\n- Build a morning reading habit\n- Try a new recipe on Sunday\n\n> Good ideas grow when you write them down.', pinned: false, created_at: subDays(now, 2).toISOString(), updated_at: subDays(now, 1).toISOString() },
      { id: 'demo-note-3', title: 'Weekly reset', content: '## This week\n\n- [ ] Clear the inbox\n- [ ] Plan the week ahead\n- [ ] Make time for something creative\n\nA little bit of planning goes a long way.', pinned: false, created_at: subDays(now, 5).toISOString(), updated_at: subDays(now, 3).toISOString() },
    ],
    events: [
      { id: 'demo-event-1', title: 'Weekly planning', description: 'Look over the coming days and set priorities.', event_date: d(0), start_time: time(2), end_time: time(3), all_day: false, color: 'purple', note_id: 'demo-note-3', created_at: stamp, updated_at: stamp },
      { id: 'demo-event-2', title: 'Creative hour', description: 'Time for something new.', event_date: d(2), start_time: '16:00', end_time: '17:00', all_day: false, color: 'mint', note_id: null, created_at: stamp, updated_at: stamp },
      { id: 'demo-event-3', title: 'Slow Sunday', description: 'Keep it easy.', event_date: d(5), start_time: null, end_time: null, all_day: true, color: 'peach', note_id: null, created_at: stamp, updated_at: stamp },
    ],
  }
}

const DEMO_KEY = 'daymark_demo_v1'
function readDemo() {
  try {
    const raw = localStorage.getItem(DEMO_KEY)
    if (raw) {
      const value = JSON.parse(raw) as ReturnType<typeof demoSeed>
      return { ...value, links: value.links ?? [], videoWatchlist: value.videoWatchlist ?? { videos: [], categories: [] }, watchlist: (value.watchlist ?? []).map(item => ({ ...item, description: item.description ?? '', started: item.started ?? false, currently_watching: item.currently_watching ?? false, season: item.season ?? null, episode: item.episode ?? null })), tasks: (value.tasks ?? []).map(task => ({ ...task, description: task.description ?? '', due_date: task.due_date ?? null,
        refresh_weekday: task.refresh_weekday ?? null, refresh_interval_days: task.refresh_interval_days ?? null, refresh_time: task.refresh_time ?? null,
        refresh_timezone: task.refresh_timezone ?? TASK_TIMEZONE, next_refresh_at: task.next_refresh_at ?? null,
        completed_at: task.completed ? task.completed_at ?? task.updated_at : null })) }
    }
  } catch { /* If storage is unavailable, seed fresh data */ }
  const value = demoSeed()
  writeDemo(value)
  return value
}
function writeDemo(value: ReturnType<typeof demoSeed>) {
  localStorage.setItem(DEMO_KEY, JSON.stringify(value))
}

function initialTaskRefresh(task: TaskInput, now: number): string | null {
  if (task.refresh_time == null) return null
  if (task.refresh_interval_days != null) return nextIntervalTaskRefresh(task.refresh_interval_days, task.refresh_time, now)
  return task.refresh_weekday != null ? nextTaskRefresh(task.refresh_weekday, task.refresh_time, now) : null
}

export const demoRepository: Repository = {
  async getTasks() {
    const state = readDemo(), tasks = state.tasks.map(task => refreshDemoTask(task))
    if (tasks.some((task, index) => task !== state.tasks[index])) writeDemo({ ...state, tasks })
    return tasks
  },
  async createTask(input) {
    const state = readDemo()
    const now = new Date().toISOString()
    const task: Task = { ...input, id: crypto.randomUUID(), completed: false, completed_at: null, created_at: now, updated_at: now,
      next_refresh_at: initialTaskRefresh(input, Date.parse(now)) }
    state.tasks.unshift(task); writeDemo(state); return task
  },
  async saveTask(id, updates) {
    const state = readDemo()
    const current = state.tasks.find(t => t.id === id)
    if (!current) throw new Error('Task not found')
    const now = Date.now()
    const updated = { ...current, ...updates }
    const scheduleChanged = updated.refresh_interval_days !== current.refresh_interval_days
      || updated.refresh_weekday !== current.refresh_weekday
      || updated.refresh_time !== current.refresh_time
      || updated.refresh_timezone !== current.refresh_timezone
    const base = scheduleChanged ? current : refreshDemoTask(current, now)
    const saved = { ...base, ...updates, updated_at: new Date(now).toISOString() }
    saved.completed_at = saved.completed ? base.completed_at ?? saved.updated_at : null
    if (scheduleChanged) saved.next_refresh_at = initialTaskRefresh(saved, now)
    state.tasks = state.tasks.map(t => t.id === id ? saved : t)
    writeDemo(state); return saved
  },
  async restoreTask(task) {
    const state = readDemo()
    const existing = state.tasks.find(t => t.id === task.id)
    if (existing) return existing
    const restored = refreshDemoTask(task)
    state.tasks.push(restored); writeDemo(state); return restored
  },
  async removeTask(id) {
    const state = readDemo(); state.tasks = state.tasks.filter(t => t.id !== id); writeDemo(state)
  },
  async getLinks() { return readDemo().links },
  async createLink(input) {
    const state = readDemo()
    const link = { ...input, id: crypto.randomUUID() }
    state.links.push(link)
    writeDemo(state)
    return link
  },
  async moveLink(id, direction) {
    const state = readDemo()
    const index = state.links.findIndex(link => link.id === id)
    if (index < 0) throw new Error('Link unavailable')
    const target = index + direction
    if (target >= 0 && target < state.links.length) {
      const [link] = state.links.splice(index, 1)
      state.links.splice(target, 0, link)
      writeDemo(state)
    }
    return state.links
  },
  async removeLink(id) {
    const state = readDemo()
    const position = state.links.findIndex(link => link.id === id)
    if (position < 0) throw new Error('Link unavailable')
    const [removed] = state.links.splice(position, 1)
    writeDemo(state)
    return { ...removed, sort_position: position }
  },
  async restoreLink({ sort_position, ...link }) {
    const state = readDemo()
    if (!state.links.some(existing => existing.id === link.id)) {
      state.links.splice(sort_position, 0, link)
      writeDemo(state)
    }
    return state.links
  },
  async getVideoWatchlist() { return readDemo().videoWatchlist },
  async createVideoCategory(name) {
    const state = readDemo()
    if (state.videoWatchlist.categories.some(category => category.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('A category with this name already exists.')
    }
    const category = { id: crypto.randomUUID(), name }
    state.videoWatchlist.categories.push(category)
    writeDemo(state)
    return category
  },
  async createVideo(input) {
    const state = readDemo()
    const video = { ...input, id: crypto.randomUUID() }
    state.videoWatchlist.videos.push(video)
    writeDemo(state)
    return video
  },
  async saveVideo(id, updates) {
    const state = readDemo()
    const item = state.videoWatchlist.videos.find(video => video.id === id)
    if (!item) throw new Error('Video unavailable')
    Object.assign(item, updates)
    writeDemo(state)
    return item
  },
  async moveVideo(id, neighbor, direction) {
    const state = readDemo()
    const { videos } = state.videoWatchlist
    const from = videos.findIndex(video => video.id === id)
    const to = videos.findIndex(video => video.id === neighbor)
    if (from < 0 || to < 0) throw new Error('Video unavailable')
    if (Math.sign(to - from) === direction) {
      const video = videos[from]
      videos[from] = videos[to]
      videos[to] = video
      writeDemo(state)
    }
    return videos
  },
  async removeVideo(id) {
    const state = readDemo()
    state.videoWatchlist.videos = state.videoWatchlist.videos.filter(video => video.id !== id)
    writeDemo(state)
  },
  async getWatchlist() { return readDemo().watchlist },
  async createWatchItem(input) {
    const state = readDemo()
    const item: WatchItem = { ...input, id: crypto.randomUUID(), started: false, currently_watching: false, watched_on: null, created_at: new Date().toISOString() }
    state.watchlist.unshift(item)
    writeDemo(state)
    return item
  },
  async saveWatchItem(id, updates, previousEpisode) {
    const state = readDemo()
    const current = state.watchlist.find(item => item.id === id)
    if (!current) throw new Error('This title was removed.')
    if (previousEpisode && (current.kind !== 'show' || current.season !== previousEpisode.season || current.episode !== previousEpisode.episode)) {
      throw new Error('Episode progress changed. Try again with the latest value.')
    }
    const saved = { ...current, ...updates }
    state.watchlist = state.watchlist.map(item => item.id === id ? saved : item)
    writeDemo(state)
    return saved
  },
  async removeWatchItem(id) {
    const state = readDemo()
    state.watchlist = state.watchlist.filter(item => item.id !== id)
    writeDemo(state)
  },
  async getNotes() { return readDemo().notes },
  async getEvents() { return readDemo().events },
  async createNote() {
    const state = readDemo()
    const now = new Date().toISOString()
    const note: Note = { id: crypto.randomUUID(), title: '', content: '', pinned: false, created_at: now, updated_at: now }
    state.notes.unshift(note)
    writeDemo(state)
    return note
  },
  async saveNote(id, updates) {
    const state = readDemo()
    if (!state.notes.some(note => note.id === id)) throw new Error('This note was deleted. Your draft is still here; copy it into a new note or export your data.')
    state.notes = state.notes.map(n => n.id === id ? { ...n, ...updates, updated_at: new Date().toISOString() } : n)
    writeDemo(state)
  },
  async removeNote(id) {
    const state = readDemo()
    state.notes = state.notes.filter(n => n.id !== id)
    state.events = state.events.map(e => e.note_id === id ? { ...e, note_id: null } : e)
    writeDemo(state)
  },
  async createEvent(input) {
    const state = readDemo()
    const now = new Date().toISOString()
    const event: CalendarEvent = { ...input, id: crypto.randomUUID(), created_at: now, updated_at: now }
    state.events.push(event)
    writeDemo(state)
    return event
  },
  async saveEventWithCopies(input, id, count) {
    const copies = weeklyCopies(input, count)
    const state = readDemo()
    const original = id ? state.events.find(e => e.id === id) : undefined
    if (id && !original) throw new Error('Event not found')
    const now = new Date().toISOString()
    const source: CalendarEvent = { ...input, recurrence: 'none', repeat_until: null, id: id ?? crypto.randomUUID(), created_at: original?.created_at ?? now, updated_at: now }
    const created: CalendarEvent[] = copies.map(copy => ({ ...copy, id: crypto.randomUUID(), created_at: now, updated_at: now }))
    state.events = [...state.events.filter(e => e.id !== source.id), source, ...created]
    writeDemo(state)
    return [source, ...created]
  },
  async saveEvent(id, updates) {
    const state = readDemo()
    if (!state.events.some(event => event.id === id)) throw new Error('This event was deleted. Your changes have not been saved.')
    state.events = state.events.map(e => e.id === id ? { ...e, ...updates, updated_at: new Date().toISOString() } : e)
    writeDemo(state)
  },
  async removeEvent(id) {
    const state = readDemo()
    state.events = state.events.filter(e => e.id !== id)
    writeDemo(state)
  },
}

function assertNoError(error: { message: string } | null) {
  if (error) throw new Error(error.message)
}

export function createCloudRepository(userId: string): Repository {
  if (!supabase) throw new Error('Cloud is not configured')
  const client = supabase
  const taskColumns = 'id,title,description,due_date,refresh_weekday,refresh_interval_days,refresh_time,refresh_timezone,next_refresh_at,completed,completed_at,created_at,updated_at'
  const linkColumns = 'id,name,url'
  const videoColumns = 'id,title,url,description,category_id,status'
  const watchColumns = 'id,title,kind,description,started,currently_watching,season,episode,watched_on,created_at'
  return {
    async getTasks() {
      const read = () => client.from('tasks').select(taskColumns).eq('user_id', userId).order('created_at', { ascending: false })
      const { data, error } = await read()
      assertNoError(error)
      if ((data as Task[] | null)?.some(task => taskRefreshDue(task))) {
        const { error: refreshError } = await client.rpc('refresh_weekly_tasks')
        assertNoError(refreshError)
        const refreshed = await read()
        assertNoError(refreshed.error); return (refreshed.data || []) as Task[]
      }
      return (data || []) as Task[]
    },
    async createTask(input) {
      const { data, error } = await client.from('tasks').insert({ ...input, user_id: userId, completed: false }).select(taskColumns).single()
      assertNoError(error); return data as Task
    },
    async saveTask(id, updates) {
      const { data, error } = await client.from('tasks').update({ ...updates, updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', userId).select(taskColumns).single()
      assertNoError(error); return data as Task
    },
    async restoreTask(task) {
      // Ignore an existing ID: another device may have already restored/edited it.
      const { data, error } = await client.from('tasks').upsert({ id: task.id, user_id: userId, title: task.title, description: task.description, due_date: task.due_date,
        refresh_weekday: task.refresh_weekday, refresh_interval_days: task.refresh_interval_days, refresh_time: task.refresh_time, refresh_timezone: task.refresh_timezone, next_refresh_at: task.next_refresh_at,
        completed: task.completed, completed_at: task.completed_at, created_at: task.created_at, updated_at: new Date().toISOString() }, { onConflict: 'id', ignoreDuplicates: true }).select(taskColumns)
      assertNoError(error)
      if (data?.[0]) return data[0] as Task
      const { data: existing, error: readError } = await client.from('tasks').select(taskColumns).eq('id', task.id).eq('user_id', userId).single()
      assertNoError(readError); return existing as Task
    },
    async removeTask(id) {
      const { error } = await client.from('tasks').delete().eq('id', id).eq('user_id', userId)
      assertNoError(error)
    },
    async getLinks(signal) {
      const query = client.from('saved_links').select(linkColumns).eq('user_id', userId).order('position')
      const { data, error } = await (signal ? query.abortSignal(signal) : query)
      assertNoError(error)
      return data || []
    },
    async createLink(input) {
      const { data, error } = await client.from('saved_links').insert(input).select(linkColumns).single()
      assertNoError(error)
      return data as SavedLink
    },
    async moveLink(id, direction) {
      const { data, error } = await client.rpc('move_saved_link', { p_id: id, p_direction: direction })
      assertNoError(error)
      return (data ?? []) as SavedLink[]
    },
    async removeLink(id) {
      const { data, error } = await client.rpc('remove_saved_link', { p_id: id }).maybeSingle()
      assertNoError(error)
      if (!data) throw new Error('Link unavailable')
      return data as DeletedLink
    },
    async restoreLink(link) {
      const { data, error } = await client.rpc('restore_saved_link', {
        p_id: link.id, p_name: link.name, p_url: link.url, p_position: link.sort_position,
      })
      assertNoError(error)
      return (data ?? []) as SavedLink[]
    },
    async getVideoWatchlist(signal) {
      const videos = client.from('saved_videos').select(videoColumns).eq('user_id', userId).order('position')
      const categories = client.from('video_categories').select('id,name').eq('user_id', userId).order('name')
      const [savedVideos, savedCategories] = await Promise.all([
        signal ? videos.abortSignal(signal) : videos, signal ? categories.abortSignal(signal) : categories,
      ])
      assertNoError(savedVideos.error)
      assertNoError(savedCategories.error)
      return { videos: (savedVideos.data ?? []) as SavedVideo[], categories: savedCategories.data ?? [] }
    },
    async createVideoCategory(name) {
      const { data, error } = await client.from('video_categories').insert({ name }).select('id,name').single()
      if (error?.code === '23505') throw new Error('A category with this name already exists.')
      assertNoError(error)
      return data as VideoCategory
    },
    async createVideo(input) {
      const { data, error } = await client.from('saved_videos').insert(input).select(videoColumns).single()
      assertNoError(error)
      return data as SavedVideo
    },
    async saveVideo(id, updates) {
      const { data, error } = await client.from('saved_videos').update(updates).eq('id', id).eq('user_id', userId).select(videoColumns).single()
      assertNoError(error)
      return data as SavedVideo
    },
    async moveVideo(id, neighbor, direction) {
      const { data, error } = await client.rpc('move_saved_video', { p_id: id, p_neighbor: neighbor, p_direction: direction })
      assertNoError(error)
      return (data ?? []) as SavedVideo[]
    },
    async removeVideo(id) {
      const { error } = await client.from('saved_videos').delete().eq('id', id).eq('user_id', userId)
      assertNoError(error)
    },
    async getWatchlist(signal) {
      const query = client.from('watchlist').select(watchColumns).eq('user_id', userId).order('created_at', { ascending: false })
      const { data, error } = await (signal ? query.abortSignal(signal) : query)
      assertNoError(error)
      return (data || []) as WatchItem[]
    },
    async createWatchItem(input) {
      const { data, error } = await client.from('watchlist').insert({ ...input, user_id: userId }).select(watchColumns).single()
      assertNoError(error)
      return data as WatchItem
    },
    async saveWatchItem(id, updates, previousEpisode) {
      const query = client.from('watchlist').update(updates).eq('id', id).eq('user_id', userId)
      if (previousEpisode) query.eq('kind', 'show').eq('season', previousEpisode.season).eq('episode', previousEpisode.episode)
      const { data, error } = await query.select(watchColumns).maybeSingle()
      assertNoError(error)
      if (!data) throw new Error(previousEpisode
        ? 'Episode progress changed on another device. Try again with the latest value.'
        : 'This title was removed on another device.')
      return data as WatchItem
    },
    async removeWatchItem(id) {
      const { error } = await client.from('watchlist').delete().eq('id', id).eq('user_id', userId)
      assertNoError(error)
    },
    async getNotes() {
      const { data, error } = await client.from('notes').select('id,title,content,pinned,created_at,updated_at').eq('user_id', userId).order('updated_at', { ascending: false })
      assertNoError(error)
      return (data || []) as Note[]
    },
    async getEvents() {
      const { data, error } = await client.from('events').select('id,title,description,event_date,start_time,end_time,all_day,color,note_id,recurrence,repeat_until,created_at,updated_at').eq('user_id', userId).order('event_date')
      assertNoError(error)
      return (data || []) as CalendarEvent[]
    },
    async createNote() {
      const { data, error } = await client.from('notes').insert({ user_id: userId, title: '', content: '', pinned: false }).select('id,title,content,pinned,created_at,updated_at').single()
      assertNoError(error)
      return data as Note
    },
    async saveNote(id, updates) {
      const { data, error } = await client.from('notes').update({ ...updates, updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', userId).select('id').maybeSingle()
      assertNoError(error)
      if (!data) throw new Error('This note was deleted on another device. Your draft is still here; copy it into a new note or export your data.')
    },
    async removeNote(id) {
      const { error } = await client.from('notes').delete().eq('id', id).eq('user_id', userId)
      assertNoError(error)
    },
    async createEvent(input) {
      const { data, error } = await client.from('events').insert({ ...input, user_id: userId }).select('id,title,description,event_date,start_time,end_time,all_day,color,note_id,recurrence,repeat_until,created_at,updated_at').single()
      assertNoError(error)
      return data as CalendarEvent
    },
    async saveEventWithCopies(input, id, count) {
      weeklyCopies(input, count) // Validate the same bounds as demo mode before sending.
      const { data, error } = await client.rpc('save_event_with_copies', { p_event_id: id ?? null, p_input: input, p_copy_count: count })
      assertNoError(error)
      return data as CalendarEvent[]
    },
    async saveEvent(id, updates) {
      const { data, error } = await client.from('events').update({ ...updates, updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', userId).select('id').maybeSingle()
      assertNoError(error)
      if (!data) throw new Error('This event was deleted on another device. Your changes have not been saved.')
    },
    async removeEvent(id) {
      const { error } = await client.from('events').delete().eq('id', id).eq('user_id', userId)
      assertNoError(error)
    },
  }
}

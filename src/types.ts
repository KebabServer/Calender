export type Note = {
  id: string
  title: string
  content: string
  pinned: boolean
  created_at: string
  updated_at: string
}

export type CalendarEvent = {
  id: string
  title: string
  description: string
  event_date: string // YYYY-MM-DD, independent of device timezone
  start_time: string | null // local wall-clock time, HH:mm
  end_time: string | null // null on a timed event means unknown duration
  all_day: boolean
  color: string
  recurrence?: 'none' | 'weekly' // Missing on older browser demo records.
  repeat_until?: string | null // Inclusive final date; null means no end.
  note_id: string | null
  created_at: string
  updated_at: string
}

export type Task = {
  id: string
  title: string
  description: string
  due_date: string | null // Calendar date, YYYY-MM-DD; no timezone conversion.
  refresh_weekday: number | null // ISO weekday: Monday=1 through Sunday=7.
  refresh_interval_days: number | null
  refresh_time: string | null
  refresh_timezone: string
  next_refresh_at: string | null
  completed: boolean
  completed_at: string | null
  created_at: string
  updated_at: string
}

export type TaskInput = Pick<Task, 'title' | 'description' | 'due_date' | 'refresh_weekday' | 'refresh_interval_days' | 'refresh_time' | 'refresh_timezone'>
export type TaskUpdates = Partial<TaskInput & Pick<Task, 'completed'>>

export type WatchItem = {
  id: string
  title: string
  kind: 'movie' | 'show'
  description: string
  started: boolean
  currently_watching: boolean
  season: number | null
  episode: number | null
  watched_on: string | null
  created_at: string
}
export type WatchInput = Pick<WatchItem, 'title' | 'kind' | 'description' | 'season' | 'episode'>
export type WatchUpdates = Partial<WatchInput & Pick<WatchItem, 'started' | 'currently_watching' | 'watched_on'>>

export type SavedLink = { id: string; name: string; url: string }
export type DeletedLink = SavedLink & { sort_position: number }
export type SavedLinkInput = Pick<SavedLink, 'name' | 'url'>
export type LinkDirection = -1 | 1

export type VideoStatus = 'queue' | 'watch_again' | 'watched'
export type VideoCategory = { id: string; name: string }
export type SavedVideo = {
  id: string
  title: string
  url: string
  description: string
  category_id: string | null
  status: VideoStatus
}
export type VideoInput = Omit<SavedVideo, 'id'>
export type VideoWatchlist = { videos: SavedVideo[]; categories: VideoCategory[] }

export type View = 'notes' | 'calendar' | 'tasks' | 'weather' | 'food' | 'watchlist' | 'links' | 'videos'
export type NoteFilter = 'all' | 'pinned'
export type EventInput = Omit<CalendarEvent, 'id' | 'created_at' | 'updated_at'>

import { CalendarDays, NotebookPen, Settings2, ListTodo, CloudSun, Film, Utensils, Link2, Video } from 'lucide-react'
import type { View } from '../types'

type Props = {
  active: View
  onNavigate: (view: View) => void
  onOpenSettings: () => void
}

export function Sidebar({ active, onNavigate, onOpenSettings }: Props) {
  return <header className="workspace-header">
    <nav className="workspace-tabs" aria-label="Main navigation">
      <button aria-current={active === 'calendar' ? 'page' : undefined} onClick={() => onNavigate('calendar')}><CalendarDays size={17}/>Calendar</button>
      <button aria-current={active === 'notes' ? 'page' : undefined} onClick={() => onNavigate('notes')}><NotebookPen size={17}/>Notes</button>
      <button aria-current={active === 'tasks' ? 'page' : undefined} onClick={() => onNavigate('tasks')}><ListTodo size={17}/>To-do</button>
      <button aria-current={active === 'weather' ? 'page' : undefined} onClick={() => onNavigate('weather')}><CloudSun size={17}/>Weather</button>
      <button aria-current={active === 'food' ? 'page' : undefined} onClick={() => onNavigate('food')}><Utensils size={17}/>Food</button>
      <button aria-current={active === 'links' ? 'page' : undefined} onClick={() => onNavigate('links')}><Link2 size={17}/>Links</button>
      <button aria-current={active === 'watchlist' ? 'page' : undefined} onClick={() => onNavigate('watchlist')}><Film size={17}/>Watchlist</button>
      <button aria-current={active === 'videos' ? 'page' : undefined} onClick={() => onNavigate('videos')}><Video size={17}/>Videos</button>
    </nav>
    <button className="icon-button" aria-label="Settings" onClick={onOpenSettings}><Settings2 size={20}/></button>
  </header>
}

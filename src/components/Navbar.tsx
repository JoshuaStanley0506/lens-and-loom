import { Archive, Focus, LockKeyhole, ScanSearch, Timer } from 'lucide-react'

const tabs = [
  { id: 'deconstruct', label: 'Deconstruct a Post', short: 'Deconstruct', Icon: ScanSearch },
  { id: 'session', label: 'Mindful Session', short: 'Session', Icon: Timer },
  { id: 'vault', label: 'Curiosity Vault & Insights', short: 'Vault & Insights', Icon: Archive },
] as const
export type View = typeof tabs[number]['id']

export function getView(): View {
  const route = window.location.hash.slice(1)
  return tabs.find(({ id }) => id === route)?.id ?? 'deconstruct'
}

export function Navbar({ view }: { view: View | undefined }) {
  return (
    <header className="site-header">
      <div className="shell header-inner">
        <a className="brand" href="#deconstruct" aria-label="Lens & Loom home">
          <span className="brand-mark"><Focus size={21} strokeWidth={1.7} /></span>
          <span>Lens <span className="amp">&</span> Loom</span>
        </a>
        <nav aria-label="Main navigation" className="site-nav">
          {tabs.map(({ id, label, short, Icon }) => (
            <a key={id} href={'#' + id} aria-label={label} aria-current={view === id ? 'page' : undefined}>
              <Icon size={16} aria-hidden="true" />
              <span className="nav-full">{label}</span><span className="nav-short">{short}</span>
            </a>
          ))}
        </nav>
        <span className="local-label"><LockKeyhole size={14} aria-hidden="true" /> Local only</span>
      </div>
    </header>
  )
}

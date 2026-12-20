import type { LucideIcon } from 'lucide-react'

export function PageHeading({ eyebrow, title, description, Icon }: {
  eyebrow: string; title: string; description: string; Icon: LucideIcon
}) {
  return (
    <header className="page-heading">
      <div>
        <p className="eyebrow"><span />{eyebrow}</p>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
      </div>
      <div className="heading-art" aria-hidden="true">
        <div className="art-ring art-outer" /><div className="art-ring art-inner" />
        <div className="art-center"><Icon size={48} strokeWidth={1.15} /></div>
        <span className="art-star">✦</span><span className="art-dot" />
      </div>
    </header>
  )
}

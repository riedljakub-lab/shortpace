import type { BadgeId } from '../../config/badges'
import type { BadgeView } from '../../domain/badges'
import { BADGE_PIXELS, pixelBadge } from '../../ui/pixelBadges'

function PixelBadge({ id, earned }: { id: BadgeId; earned: boolean }) {
  return (
    <svg
      viewBox={`0 0 ${BADGE_PIXELS} ${BADGE_PIXELS}`}
      width={BADGE_PIXELS * 3}
      height={BADGE_PIXELS * 3}
      shapeRendering="crispEdges"
      className="shrink-0"
      aria-hidden="true"
      focusable="false"
    >
      {pixelBadge(id, earned).map((p) => (
        <rect key={`${p.x},${p.y}`} x={p.x} y={p.y} width={p.w} height={1} fill={p.fill} />
      ))}
    </svg>
  )
}

/** Earned first, then what the rest still need. They bring no XP or coins. */
export function BadgesCard({ badges }: { badges: BadgeView[] }) {
  const sorted = [...badges.filter((b) => b.earned), ...badges.filter((b) => !b.earned)]
  const earned = badges.filter((b) => b.earned).length
  return (
    <section
      aria-labelledby="badges-heading"
      className="flex flex-col gap-4 rounded-xl border border-hairline bg-surface p-5 shadow-card"
    >
      <div>
        <h2 id="badges-heading" className="text-xl font-bold">
          Badges{' '}
          <span className="font-normal text-muted">
            ({earned} of {badges.length})
          </span>
        </h2>
        <p className="text-sm text-muted">Yours to keep. They earn no XP or coins.</p>
      </div>
      <ul className="grid grid-cols-2 gap-2 min-[400px]:grid-cols-3 sm:grid-cols-4">
        {sorted.map((b) => (
          <li
            key={b.id}
            className={`flex min-w-0 flex-col items-center gap-1.5 rounded-lg p-2 pt-3 text-center ${b.earned ? 'bg-accent-soft' : 'border border-dashed border-line'}`}
          >
            <PixelBadge id={b.id} earned={b.earned} />
            <span
              className={`text-sm leading-tight font-semibold break-words ${b.earned ? '' : 'text-muted'}`}
            >
              {b.name}
              <span className="sr-only">{b.earned ? ', earned' : ', not yet'}</span>
            </span>
            <span className="text-xs leading-snug text-muted">
              {b.earned ? (
                b.about
              ) : (
                <>
                  <span className="sr-only">{b.about} </span>
                  {b.progress}
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

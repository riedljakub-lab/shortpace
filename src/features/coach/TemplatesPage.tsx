import { useState } from 'react'
import type { CoachDesk } from '../../data/coachDesk'
import { useData } from '../../data/dataContext'
import { useLoad } from '../../data/useLoad'
import { TEMPLATE_LIMITS, targetsText, type SessionTemplate } from '../../domain/template'
import { Button } from '../../ui/Button'
import { CARD, EmptyState, PageHead } from '../../ui/Card'
import { PlanIcon, PlusIcon } from '../../ui/icons'
import { RunTag } from '../../ui/RunTag'
import { CoachError, CoachLoading } from './CoachLoad'
import { TAG_IDS } from './sessionDraft'
import { TemplateEditor } from './TemplateEditor'

/** Which one is open: 'new', a template's id, or none. */
type Open = string | null

/**
 * The coach's library: sessions written once, by category, to put on any runner's day. The
 * category only helps to find them; the note and the targets are what the runner sees.
 */
export function TemplatesPage() {
  const { source } = useData()
  const desk = source.coach as CoachDesk // CoachOnly guards these screens
  const { data, failed, reload } = useLoad('templates', () => desk.templates())
  const [open, setOpen] = useState<Open>(null)
  const full = (data?.length ?? 0) >= TEMPLATE_LIMITS.count

  const after = (action: () => Promise<boolean>) => async () => {
    const ok = await action()
    if (ok) {
      setOpen(null)
      reload()
    }
    return ok
  }

  const groups = TAG_IDS.map((tag) => ({
    tag,
    list: (data ?? []).filter((t) => t.tag === tag),
  })).filter((g) => g.list.length)

  const item = (t: SessionTemplate) =>
    open === t.id ? (
      <li key={t.id}>
        <TemplateEditor
          template={t}
          onSave={(edit) => after(() => desk.saveTemplate(edit, t.id))()}
          onRemove={after(() => desk.removeTemplate(t.id))}
          onCancel={() => setOpen(null)}
        />
      </li>
    ) : (
      <li key={t.id} className={`${CARD} flex items-start gap-3 p-4`}>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="font-semibold">{t.title}</h3>
          {targetsText(t) ? <p className="text-sm text-muted">{targetsText(t)}</p> : null}
          {t.detail ? <p className="line-clamp-2 text-sm whitespace-pre-line">{t.detail}</p> : null}
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setOpen(t.id)}
          aria-label={`Edit ${t.title}`}
        >
          Edit
        </Button>
      </li>
    )

  return (
    <section className="flex flex-col gap-6">
      <PageHead
        eyebrow="Coach"
        title="Templates"
        intro="Write a session once, then put it on any runner’s day."
        stats={data?.length ? [{ label: 'Templates', value: data.length }] : undefined}
      />
      {failed ? <CoachError onRetry={reload} /> : !data ? <CoachLoading /> : null}
      {data && open === 'new' ? (
        <TemplateEditor
          template={null}
          onSave={(edit) => after(() => desk.saveTemplate(edit))()}
          onCancel={() => setOpen(null)}
        />
      ) : data && data.length && !full ? (
        <div>
          <Button variant="cta" onClick={() => setOpen('new')}>
            <PlusIcon width={18} height={18} aria-hidden="true" /> New template
          </Button>
        </div>
      ) : null}
      {full ? (
        <p className="text-sm text-muted">
          You have {TEMPLATE_LIMITS.count} templates, the most there can be. Delete one to add
          another.
        </p>
      ) : null}
      {data && !data.length && open !== 'new' ? (
        <EmptyState
          title="No templates yet"
          icon={<PlanIcon width={28} height={28} />}
          action={
            <Button variant="cta" onClick={() => setOpen('new')}>
              Write your first template
            </Button>
          }
        >
          <p>For example “Easy 45 min, heart rate 120–140” or your favourite hill session.</p>
        </EmptyState>
      ) : null}
      {groups.map(({ tag, list }) => (
        <section key={tag} aria-labelledby={`templates-${tag}`} className="flex flex-col gap-3">
          <h2 id={`templates-${tag}`} className="text-base">
            <RunTag id={tag} />
          </h2>
          <ul className="flex flex-col gap-3">{list.map(item)}</ul>
        </section>
      ))}
    </section>
  )
}

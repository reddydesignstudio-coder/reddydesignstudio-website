// Lead list: a colourful table on wide screens (columns drop away as space shrinks, so there is no sideways scrolling)
// and stacked cards on phones.
import { useNavigate } from 'react-router-dom'
import { needsAttention, type Lead } from './model'
import { AttentionDot, Avatar, ContactButtons, FollowUp, SourceChip, StatusPill, TempChip, codeOf, relDay, toneOf } from './look'

export type SortKey = 'createdAt' | 'leadNumber' | 'fullName' | 'status' | 'followUpAt'

export default function LeadList({ leads, sort, onSort }: {
  leads: Lead[]
  sort: { key: SortKey; desc: boolean }
  onSort: (k: SortKey) => void
}) {
  const navigate = useNavigate()
  const th = (key: SortKey, label: string, cls = '') => (
    <th scope="col" className={`px-3 py-3 text-left text-[0.7rem] font-semibold uppercase tracking-wider ${cls}`}
      aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
      <button type="button" className={`inline-flex items-center gap-1 uppercase tracking-wider transition hover:text-ink ${sort.key === key ? 'text-ink' : ''}`} onClick={() => onSort(key)}>
        {label}<span className="text-[0.65rem]">{sort.key === key ? (sort.desc ? '▼' : '▲') : ''}</span>
      </button>
    </th>
  )

  return (
    <>
      {/* Phones: cards */}
      <ul className="space-y-2 sm:hidden">
        {leads.map((l) => (
          <li key={l.id}>
            <button type="button" onClick={() => navigate(l.id)}
              className={`w-full rounded-2xl border-l-4 bg-white p-3 text-left shadow-sm ring-1 ring-black/[0.05] transition active:scale-[0.99] ${toneOf(l.status).accent}`}>
              <div className="flex items-center gap-3">
                <Avatar name={l.fullName} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{l.fullName}</p>
                  <p className="truncate text-xs text-stone">{codeOf(l)} · {relDay(l.createdAt)}</p>
                </div>
                <StatusPill status={l.status} size="xs" />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1">
                <SourceChip source={l.source} /><TempChip t={l.temperature} /><AttentionDot lead={l} />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs">
                <FollowUp lead={l} />
                <ContactButtons lead={l} />
              </div>
            </button>
          </li>
        ))}
      </ul>

      {/* Tablets and up: table */}
      <div className="hidden overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.05] sm:block">
        <table className="w-full table-fixed text-sm">
          <thead className="bg-gradient-to-r from-neutral-50 to-stone-100/60 text-stone">
            <tr>
              {th('fullName', 'Lead', 'w-[34%] lg:w-[28%]')}
              {th('status', 'Stage', 'w-[18%] lg:w-[15%]')}
              <th scope="col" className="hidden px-3 py-3 text-left text-[0.7rem] font-semibold uppercase tracking-wider lg:table-cell lg:w-[14%]">Source</th>
              {th('followUpAt', 'Next step', 'w-[24%] lg:w-[18%]')}
              <th scope="col" className="hidden px-3 py-3 text-left text-[0.7rem] font-semibold uppercase tracking-wider xl:table-cell xl:w-[12%]">Assigned</th>
              {th('createdAt', 'Received', 'hidden md:table-cell md:w-[12%] lg:w-[10%]')}
              <th scope="col" className="w-[24%] px-3 py-3 text-right text-[0.7rem] font-semibold uppercase tracking-wider md:w-[12%]"><span className="sr-only">Contact</span></th>
            </tr>
          </thead>
          <tbody>
            {leads.map((l) => (
              <tr key={l.id} onClick={() => navigate(l.id)}
                className="group cursor-pointer border-t border-black/[0.05] transition hover:bg-gradient-to-r hover:from-amber-50/60 hover:to-transparent">
                <td className={`border-l-4 px-3 py-3 ${toneOf(l.status).accent}`}>
                  <div className="flex items-center gap-3">
                    <Avatar name={l.fullName} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold group-hover:underline">{l.fullName}</p>
                      <p className="truncate text-xs text-stone">{codeOf(l)}{l.location ? ` · ${l.location}` : ''}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <TempChip t={l.temperature} />
                        {l.duplicateOf && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[0.7rem] font-medium text-amber-800">Possible duplicate</span>}
                        <span className="lg:hidden"><SourceChip source={l.source} /></span>
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3"><StatusPill status={l.status} /></td>
                <td className="hidden px-3 py-3 lg:table-cell">
                  <SourceChip source={l.source} />
                  {l.campaign && <p className="mt-1 truncate text-xs text-stone">{l.campaign}</p>}
                </td>
                <td className="px-3 py-3 text-xs">
                  {needsAttention(l) ? <AttentionDot lead={l} /> : <FollowUp lead={l} />}
                </td>
                <td className="hidden truncate px-3 py-3 text-xs text-stone xl:table-cell">{l.assignedName || <span className="text-stone/60">Not assigned</span>}</td>
                <td className="hidden px-3 py-3 text-xs text-stone md:table-cell">{relDay(l.createdAt)}</td>
                <td className="px-3 py-3 text-right"><ContactButtons lead={l} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

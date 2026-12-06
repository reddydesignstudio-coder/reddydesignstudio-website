import { Link } from 'react-router-dom'
import type { MarketingModule } from './modules'
import { Badge, Card, PageTitle } from '../components/ui'

/** A module that is planned but not built yet. It says so plainly and lists what it is waiting for. */
export default function PlannedModule({ module: m }: { module: MarketingModule }) {
  return (
    <>
      <PageTitle title={m.label} intro={m.summary} actions={<Badge tone="amber">Planned · Phase {m.phase}</Badge>} />
      <Card title="Not built yet" help={`This module is delivered in Phase ${m.phase} of the PRDS AI Marketing Manager roadmap. Nothing on this page is connected or sending data yet.`}>
        {m.needs.length > 0 ? (
          <div>
            <p className="text-sm font-medium">Needed before it can work</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-stone">
              {m.needs.map((n) => <li key={n}>{n}</li>)}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-stone">No outside accounts are needed for this module.</p>
        )}
        <p className="text-sm">
          <Link className="underline" to="/admin/marketing/integrations">See connection status and spending limits</Link>
        </p>
      </Card>
    </>
  )
}

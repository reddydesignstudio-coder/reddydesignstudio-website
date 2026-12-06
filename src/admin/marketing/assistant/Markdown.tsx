// A small, safe Markdown renderer for assistant replies and reports: headings, paragraphs, bullet and
// numbered lists, tables, bold, italics, inline code and links. Builds React elements only (no raw HTML).
import { Fragment, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

function inline(text: string, key = ''): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|_[^_\s][^_]*_|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g
  let last = 0
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const t = m[0]
    const k = `${key}-${i++}`
    if (t.startsWith('**')) out.push(<strong key={k} className="font-semibold">{t.slice(2, -2)}</strong>)
    else if (t.startsWith('`')) out.push(<code key={k} className="rounded bg-black/[0.06] px-1 text-[0.9em]">{t.slice(1, -1)}</code>)
    else if (t.startsWith('[')) {
      const [, label, href] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(t)!
      if (href.startsWith('/admin/')) out.push(<Link key={k} to={href} className="font-medium text-indigo-700 underline">{label}</Link>)
      else if (/^https:\/\//.test(href)) out.push(<a key={k} href={href} target="_blank" rel="noreferrer noopener" className="font-medium text-indigo-700 underline">{label}</a>)
      else out.push(label)
    } else out.push(<em key={k}>{t.slice(1, -1)}</em>)
    last = m.index + t.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export default function Markdown({ text, className = '' }: { text: string; className?: string }) {
  const lines = text.replace(/\r/g, '').split('\n')
  const blocks: ReactNode[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    const h = /^(#{1,4})\s+(.*)$/.exec(line)
    if (h) {
      const size = h[1].length <= 2 ? 'text-base font-semibold' : 'text-sm font-semibold'
      blocks.push(<p key={i} className={`${size} mt-1`}>{inline(h[2], `h${i}`)}</p>)
      i++
      continue
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows: string[][] = []
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        const cells = lines[i].trim().slice(1, -1).split('|').map((c) => c.trim())
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells)
        i++
      }
      const [head, ...body] = rows
      blocks.push(
        <div key={i} className="max-w-full overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-black/10">{head.map((c, j) => <th key={j} className="px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-stone">{inline(c, `th${i}${j}`)}</th>)}</tr></thead>
            <tbody>{body.map((r, ri) => <tr key={ri} className="border-b border-black/[0.05] last:border-0">{r.map((c, j) => <td key={j} className="px-2 py-1.5 align-top">{inline(c, `td${i}${ri}${j}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      )
      continue
    }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]/.test(line)
      const items: string[] = []
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, ''))
        i++
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) { items[items.length - 1] += ` ${lines[i].trim()}`; i++ }
      }
      const List = ordered ? 'ol' : 'ul'
      blocks.push(
        <List key={i} className={`space-y-1 pl-5 ${ordered ? 'list-decimal' : 'list-disc'} marker:text-stone`}>
          {items.map((it, j) => <li key={j}>{inline(it, `li${i}${j}`)}</li>)}
        </List>,
      )
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*\||\s*([-*•]|\d+[.)])\s+)/.test(lines[i])) { para.push(lines[i]); i++ }
    blocks.push(<p key={i}>{para.map((p, j) => <Fragment key={j}>{j > 0 && <br />}{inline(p, `p${i}${j}`)}</Fragment>)}</p>)
  }
  return <div className={`space-y-2.5 break-words leading-relaxed ${className}`}>{blocks}</div>
}

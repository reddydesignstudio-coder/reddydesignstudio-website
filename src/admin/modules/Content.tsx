import { Link, NavLink, useParams } from 'react-router-dom'
import {
  DEFAULT_ABOUT,
  DEFAULT_CAREERS_PAGE,
  DEFAULT_CONTACT_PAGE,
  DEFAULT_FURNITURE,
  DEFAULT_HOME,
  DEFAULT_PRIVACY,
  DEFAULT_TEAM_PAGE,
} from '../../lib/defaults'
import { PageTitle, Spinner } from '../components/ui'
import { SchemaForm, type SectionDef } from '../components/Form'
import { SaveBar, useDocEditor } from '../components/useDocEditor'

interface PageDef {
  title: string
  intro: string
  path: string
  defaults: object
  sections: SectionDef[]
}

const simple = (what: string): SectionDef[] => [
  {
    title: 'Text',
    fields: [
      { key: 'heading', label: 'Page heading', type: 'text' },
      { key: 'intro', label: 'Introduction', type: 'textarea', rows: 3 },
      ...(what === 'privacy' ? [{ key: 'body', label: 'Policy text', type: 'textarea' as const, rows: 18, help: 'Separate sections with an empty line. A short first line followed by text becomes a section heading.' }] : []),
    ],
  },
]

const PAGES: Record<string, PageDef> = {
  home: {
    title: 'Home page',
    intro: 'The studio name and tagline are edited in Site-wide content.',
    path: '/',
    defaults: DEFAULT_HOME,
    sections: [
      {
        title: 'Hero (top of the page)',
        fields: [
          { key: 'heroImage', label: 'Hero photograph', type: 'image', help: 'A wide, high-quality architectural photo. If empty, the first featured project’s cover is used.' },
          { key: 'heroIntro', label: 'Short introduction', type: 'textarea', rows: 3 },
          { key: 'primaryCta', label: 'Button 1 text (goes to Projects)', type: 'text' },
          { key: 'secondaryCta', label: 'Button 2 text (goes to the enquiry form)', type: 'text' },
        ],
      },
      {
        title: 'Studio introduction',
        fields: [
          { key: 'introHeading', label: 'Heading', type: 'text' },
          { key: 'introBody', label: 'Text', type: 'textarea', rows: 6, help: 'Separate paragraphs with an empty line.' },
          { key: 'introImage', label: 'Photograph', type: 'image' },
        ],
      },
      {
        title: 'Services and projects sections',
        fields: [
          { key: 'servicesHeading', label: 'Services heading', type: 'text' },
          { key: 'servicesIntro', label: 'Services introduction', type: 'textarea', rows: 2 },
          { key: 'projectsHeading', label: 'Selected projects heading', type: 'text' },
          { key: 'projectsIntro', label: 'Selected projects introduction', type: 'textarea', rows: 2 },
        ],
      },
      {
        title: 'Design process',
        help: 'Shown on the homepage and About page. Not every project includes every stage, so keep the wording flexible.',
        fields: [
          { key: 'processHeading', label: 'Heading', type: 'text' },
          { key: 'processIntro', label: 'Introduction', type: 'textarea', rows: 2 },
          { key: 'processStages', label: 'Stages', type: 'stages' },
        ],
      },
      {
        title: 'Quote and belief',
        help: 'Shown in its own section near the top of the home page.',
        fields: [
          { key: 'quote', label: 'Quote', type: 'textarea', rows: 3 },
          { key: 'quoteAuthor', label: 'Quote by', type: 'text' },
          { key: 'belief', label: 'What the studio believes', type: 'textarea', rows: 3 },
        ],
      },
      {
        title: 'Testimonials and closing invitation',
        fields: [
          { key: 'testimonialsHeading', label: 'Testimonials heading', type: 'text', help: 'The section only appears once a testimonial is featured.' },
          { key: 'ctaHeading', label: 'Closing heading', type: 'text' },
          { key: 'ctaBody', label: 'Closing text', type: 'textarea', rows: 2 },
        ],
      },
    ],
  },
  about: {
    title: 'About page',
    intro: 'Facts here come from the studio’s company profile. Only add facts the studio has confirmed.',
    path: '/about',
    defaults: DEFAULT_ABOUT,
    sections: [
      { title: 'Introduction', fields: [{ key: 'heading', label: 'Page heading', type: 'text' }, { key: 'intro', label: 'Introduction', type: 'textarea', rows: 3 }, { key: 'images', label: 'Studio photographs (first two are shown)', type: 'images' }] },
      { title: 'Company overview figures', help: 'Each item: the big figure as the title, the short label as the description.', fields: [{ key: 'statsHeading', label: 'Heading', type: 'text' }, { key: 'stats', label: 'Figures', type: 'stages' }] },
      { title: 'Company history', help: 'Each item: the year and name as the title, e.g. “2012 · The beginning”.', fields: [{ key: 'historyHeading', label: 'Heading', type: 'text' }, { key: 'history', label: 'Milestones', type: 'stages' }] },
      { title: 'Philosophy and approach', fields: [{ key: 'philosophyHeading', label: 'Philosophy heading', type: 'text' }, { key: 'philosophy', label: 'Design philosophy', type: 'textarea', rows: 5 }, { key: 'approachHeading', label: 'Approach heading', type: 'text' }, { key: 'approach', label: 'Approach to client requirements', type: 'textarea', rows: 5 }] },
      { title: 'Values', fields: [{ key: 'valuesHeading', label: 'Heading', type: 'text' }, { key: 'values', label: 'Values', type: 'stages' }] },
      { title: 'Our team', fields: [{ key: 'teamHeading', label: 'Heading', type: 'text' }, { key: 'teamBody', label: 'Text', type: 'textarea', rows: 5 }] },
      { title: 'Founder (optional)', help: 'Hidden until text is added. Add only details you are happy to publish.', fields: [{ key: 'founderHeading', label: 'Heading', type: 'text' }, { key: 'founderBio', label: 'Biography', type: 'textarea', rows: 6 }] },
      { title: 'Workflow', help: 'The stages themselves are edited on the Home page form.', fields: [{ key: 'workflowHeading', label: 'Heading', type: 'text' }, { key: 'workflowIntro', label: 'Introduction', type: 'textarea', rows: 2 }] },
    ],
  },
  furniture: {
    title: 'Imported Furniture page',
    intro: 'A design and procurement service. There is no shop or checkout.',
    path: '/imported-furniture',
    defaults: DEFAULT_FURNITURE,
    sections: [
      { title: 'Introduction', fields: [{ key: 'heading', label: 'Page heading', type: 'text' }, { key: 'intro', label: 'Introduction', type: 'textarea', rows: 3 }, { key: 'images', label: 'Photographs (first three are shown)', type: 'images' }, { key: 'body', label: 'Main text', type: 'textarea', rows: 6 }] },
      { title: 'Sourcing regions', fields: [{ key: 'originsHeading', label: 'Heading', type: 'text' }, { key: 'origins', label: 'Regions', type: 'stages' }] },
      { title: 'How it works', fields: [{ key: 'stepsHeading', label: 'Heading', type: 'text' }, { key: 'steps', label: 'Steps', type: 'stages' }, { key: 'note', label: 'Small print', type: 'textarea', rows: 2 }] },
    ],
  },
  careers: {
    title: 'Careers page',
    intro: 'Applications arrive in Job applications. Switch the page off in Page visibility if you are not hiring.',
    path: '/careers',
    defaults: DEFAULT_CAREERS_PAGE,
    sections: [
      { title: 'Introduction', fields: [{ key: 'heading', label: 'Page heading', type: 'text' }, { key: 'intro', label: 'Introduction', type: 'textarea', rows: 3 }, { key: 'image', label: 'Round photograph', type: 'image', help: 'Leave empty to hide the photo.' }] },
      {
        title: 'Current openings',
        help: 'Add one item per opening. Title: the role and type, e.g. “Junior Architect · Full time”. Description: a few lines about the role. Leave the list empty when there are no specific openings.',
        fields: [{ key: 'openingsHeading', label: 'Heading', type: 'text' }, { key: 'openings', label: 'Openings', type: 'stages' }, { key: 'noOpenings', label: 'Text shown when there are no openings', type: 'textarea', rows: 3 }],
      },
      { title: 'Application form', fields: [{ key: 'formHeading', label: 'Heading', type: 'text' }, { key: 'formIntro', label: 'Text under the heading', type: 'textarea', rows: 2 }] },
    ],
  },
  team: { title: 'Team page text', intro: 'Team members are added under Team.', path: '/team', defaults: DEFAULT_TEAM_PAGE, sections: simple('team') },
  contact: { title: 'Contact page text', intro: 'Locations are edited under Contact locations.', path: '/contact', defaults: DEFAULT_CONTACT_PAGE, sections: simple('contact') },
  privacy: { title: 'Privacy policy', intro: 'Review this with the studio before launch and remove the placeholder note.', path: '/privacy', defaults: DEFAULT_PRIVACY, sections: simple('privacy') },
}

const MORE = ['team', 'contact', 'privacy']

export default function ContentEditor() {
  const { page = 'home' } = useParams()
  const key = page === 'more' ? 'team' : page
  const def = PAGES[key]
  if (!def) return <p>Unknown page. <Link to="/admin" className="underline">Back</Link></p>
  return (
    <>
      {MORE.includes(key) && (
        <nav className="mb-6 flex gap-2" aria-label="Other pages">
          {MORE.map((k) => (
            <NavLink key={k} to={`/admin/content/${k}`} className={({ isActive }) => `rounded-full px-3 py-1 text-sm ${isActive || (page === 'more' && k === 'team') ? 'bg-ink text-white' : 'bg-white ring-1 ring-black/10'}`}>
              {PAGES[k].title}
            </NavLink>
          ))}
        </nav>
      )}
      <Editor key={key} pageKey={key} def={def} />
    </>
  )
}

function Editor({ pageKey, def }: { pageKey: string; def: PageDef }) {
  const ed = useDocEditor('content', pageKey, def.defaults as Record<string, unknown>)
  if (ed.loading) return <Spinner />
  return (
    <>
      <PageTitle title={def.title} intro={def.intro} actions={<a href={def.path} target="_blank" rel="noopener" className="a-btn">View page</a>} />
      <SchemaForm sections={def.sections} values={ed.values} onChange={ed.setValues} />
      <SaveBar dirty={ed.dirty} saving={ed.saving} onSave={() => ed.save()} onCancel={ed.reset} />
    </>
  )
}

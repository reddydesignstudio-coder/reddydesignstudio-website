// Starter content. It is shown until the studio saves its own text in the admin dashboard,
// and the admin "Install starter content" button copies it into Firestore.
// It describes services in general terms only. It contains no addresses, phone numbers,
// people, clients, awards, statistics or project facts.
import type {
  AboutContent,
  FurnitureContent,
  HomeContent,
  PageKey,
  PageVisibility,
  Service,
  SimplePageContent,
  SiteSettings,
  SocialLink,
} from './types'

export const STUDIO_NAME = 'Prashanth Reddy Design Studio'
export const TAGLINE = 'YOUR PERSONALITY! YOUR SPACE! OUR INSPIRATION!'

export const PAGE_LABELS: Record<PageKey, { label: string; path: string }> = {
  projects: { label: 'Projects', path: '/projects' },
  services: { label: 'Services', path: '/services' },
  about: { label: 'About', path: '/about' },
  team: { label: 'Team', path: '/team' },
  furniture: { label: 'Imported Furniture', path: '/imported-furniture' },
  testimonials: { label: 'Testimonials', path: '/testimonials' },
  contact: { label: 'Contact', path: '/contact' },
  privacy: { label: 'Privacy Policy', path: '/privacy' },
}

export const NAV_ORDER: PageKey[] = ['projects', 'services', 'about', 'team', 'furniture', 'contact']

export const DEFAULT_PAGES: PageVisibility = {
  projects: true,
  services: true,
  about: true,
  // Team and Testimonials start Off until real, approved profiles and reviews are added.
  team: false,
  furniture: true,
  testimonials: false,
  contact: true,
  privacy: true,
}

export const DEFAULT_SITE: SiteSettings = {
  studioName: STUDIO_NAME,
  tagline: TAGLINE,
  shortIntro:
    'An architecture and interior design studio in Hyderabad, creating residential and commercial spaces shaped around the people who use them.',
  defaultShareImage: '',
  footerNote: '',
  seo: {
    home: {
      title: 'Prashanth Reddy Design Studio | Architecture and Interior Design, Hyderabad',
      description:
        'Prashanth Reddy Design Studio is an architecture and interior design studio in Hyderabad, India, designing residential and commercial spaces.',
    },
    projects: {
      title: 'Projects | Prashanth Reddy Design Studio',
      description: 'Residential and commercial architecture and interior projects by Prashanth Reddy Design Studio, Hyderabad.',
    },
    services: {
      title: 'Services | Prashanth Reddy Design Studio',
      description:
        'Architectural design, interior design, turnkey construction, landscaping and imported furniture sourcing from Prashanth Reddy Design Studio.',
    },
    about: {
      title: 'About | Prashanth Reddy Design Studio',
      description: 'The design philosophy and approach of Prashanth Reddy Design Studio, Hyderabad.',
    },
    team: { title: 'Team | Prashanth Reddy Design Studio', description: 'The team at Prashanth Reddy Design Studio.' },
    furniture: {
      title: 'Imported Furniture | Prashanth Reddy Design Studio',
      description:
        'Luxury furniture sourcing and procurement from international suppliers in China, Italy and Turkey, by Prashanth Reddy Design Studio.',
    },
    testimonials: {
      title: 'Client Words | Prashanth Reddy Design Studio',
      description: 'What clients say about working with Prashanth Reddy Design Studio.',
    },
    contact: {
      title: 'Contact | Prashanth Reddy Design Studio',
      description: 'Start a project with Prashanth Reddy Design Studio, Hyderabad.',
    },
    privacy: {
      title: 'Privacy Policy | Prashanth Reddy Design Studio',
      description: 'How Prashanth Reddy Design Studio handles information sent through this website.',
    },
  },
}

export const DEFAULT_SOCIAL: SocialLink[] = [
  { id: 'instagram', label: 'Instagram', url: '', enabled: false },
  { id: 'facebook', label: 'Facebook', url: '', enabled: false },
  { id: 'linkedin', label: 'LinkedIn', url: '', enabled: false },
  { id: 'youtube', label: 'YouTube', url: '', enabled: false },
  { id: 'pinterest', label: 'Pinterest', url: '', enabled: false },
]

export const DEFAULT_PROCESS = [
  {
    title: 'Initial Consultation',
    description: 'We listen first: how you live or work, what you love, what the space must do, and the budget and timeline in mind.',
  },
  {
    title: 'Site Visit and Requirements',
    description: 'We study the site or existing space, its orientation, light and constraints, and agree a written brief.',
  },
  {
    title: 'Concept and Design Direction',
    description: 'Early sketches, plans, references and material ideas set the character of the project for your review.',
  },
  {
    title: 'Design Development',
    description: 'The chosen direction is refined into resolved layouts, elevations, materials, lighting and furniture.',
  },
  {
    title: 'Detailed Drawings and Coordination',
    description: 'Working drawings and specifications are prepared and coordinated with consultants and vendors.',
  },
  {
    title: 'Execution and Site Coordination',
    description: 'Where the scope includes it, we coordinate work on site so the built result stays true to the design.',
  },
  {
    title: 'Final Review and Handover',
    description: 'A final walkthrough, snag review and handover of the completed space.',
  },
]

export const DEFAULT_HOME: HomeContent = {
  heroIntro:
    'Architecture and interiors for homes and workplaces in Hyderabad, designed around the personality of the people who live and work in them.',
  heroImage: null,
  primaryCta: 'Explore Projects',
  secondaryCta: 'Start a Project',
  introHeading: 'Spaces that begin with you',
  introBody:
    'Every project starts with a conversation about the people who will use the space: their routines, their taste and their ambitions. From there we shape architecture and interiors that feel considered, calm and personal.\n\nWe work across residential and commercial projects, from new buildings to complete interiors, and stay closely involved from the first sketch to the final detail.',
  introImage: null,
  servicesHeading: 'What we do',
  servicesIntro: 'Design and delivery under one roof, scaled to what each project needs.',
  projectsHeading: 'Selected work',
  projectsIntro: 'A selection of residential and commercial projects.',
  processHeading: 'How a project unfolds',
  processIntro:
    'A clear, collaborative process from the first meeting to handover. The stages a project includes depend on its scope.',
  processStages: DEFAULT_PROCESS,
  testimonialsHeading: 'In our clients’ words',
  ctaHeading: 'Have a space in mind?',
  ctaBody: 'Tell us about your project. We will get back to you to discuss how we can help.',
  carouselAutoplay: true,
}

export const DEFAULT_ABOUT: AboutContent = {
  heading: 'About the studio',
  intro:
    'Prashanth Reddy Design Studio is an architecture and interior design studio based in Hyderabad, India, working on residential and commercial projects.',
  philosophyHeading: 'Design philosophy',
  philosophy:
    'We believe a space should reflect the person it is made for. Our work favours clarity of plan, honest materials, natural light and carefully considered detail over passing trends.',
  approachHeading: 'Our approach to your requirements',
  approach:
    'We start by understanding how you use a space and what matters most to you. Requirements, budget and timeline are discussed openly, and design decisions are reviewed with you at each stage.',
  workflowHeading: 'How we work',
  workflowIntro: 'The stages below are a guide. The exact scope of each project is agreed with the client.',
  valuesHeading: 'What we value',
  values: [
    { title: 'Personal', description: 'Design that responds to the individual, not a template.' },
    { title: 'Considered', description: 'Every material, junction and light fitting chosen with intent.' },
    { title: 'Collaborative', description: 'Clear communication with clients, consultants and craftspeople.' },
    { title: 'Enduring', description: 'Spaces built to age well and stay useful for years.' },
  ],
  founderHeading: 'Founder',
  founderBio: '',
  images: [],
}

export const DEFAULT_FURNITURE: FurnitureContent = {
  heading: 'Imported Furniture',
  intro:
    'A design-led sourcing and procurement service for luxury furniture from international suppliers, including China, Italy and Turkey.',
  body:
    'Furniture completes a space. Alongside our design work, we help clients select and procure furniture from international suppliers so that each piece suits the design, the proportions of the room and the way it will be used.\n\nThis is a consultative service, not an online store. Selections, specifications and procurement are discussed and agreed with each client.',
  originsHeading: 'Sourcing regions',
  origins: [
    { title: 'Italy', description: 'Pieces sourced from suppliers in Italy.' },
    { title: 'Turkey', description: 'Pieces sourced from suppliers in Turkey.' },
    { title: 'China', description: 'Pieces sourced from suppliers in China.' },
  ],
  stepsHeading: 'How sourcing works',
  steps: [
    { title: 'Brief', description: 'We understand the space, style, quantities and budget.' },
    { title: 'Selection', description: 'We shortlist pieces, finishes and fabrics that suit the design.' },
    { title: 'Specification', description: 'Sizes, materials and finishes are confirmed with you.' },
    { title: 'Procurement', description: 'Orders are coordinated with suppliers. Terms are agreed per project.' },
  ],
  note: 'Availability, lead times and costs vary by supplier and are confirmed for each project.',
  images: [],
}

export const DEFAULT_TEAM_PAGE: SimplePageContent = {
  heading: 'The team',
  intro: 'The people behind the studio’s work.',
  body: '',
}

export const DEFAULT_CONTACT_PAGE: SimplePageContent = {
  heading: 'Start a project',
  intro: 'Tell us about your space and what you have in mind. Fields marked “Required” are needed so we can reply.',
  body: '',
}

export const DEFAULT_PRIVACY: SimplePageContent = {
  heading: 'Privacy Policy',
  intro: 'How Prashanth Reddy Design Studio handles information you send through this website.',
  body:
    'What we collect\nWhen you send an enquiry, we receive the details you enter in the form, such as your name, email address, phone number and information about your project.\n\nHow we use it\nWe use these details only to respond to your enquiry and to discuss your project. We do not sell your information.\n\nWhere it is stored\nEnquiries are stored securely in Google Firebase (Cloud Firestore). Only authorised studio administrators can read them.\n\nCookies\nThis website does not use advertising or analytics cookies. Signing in to the admin area uses Google sign-in, which may store information in your browser.\n\nMaps\nThe Contact page may show maps from OpenStreetMap or Google Maps. Those services may collect information under their own privacy policies.\n\nYour choices\nYou can ask us to update or delete the information you sent by contacting the studio.\n\n[Placeholder: the studio should review this policy and add its contact details before launch.]',
}

export const DEFAULT_SERVICES: Service[] = [
  {
    id: 'architectural-design',
    title: 'Architectural Design',
    summary: 'Buildings planned around their site, their users and the way light and space move through them.',
    body:
      'Architectural design begins with the site and the brief. We study orientation, climate, access, regulations and context, then develop a plan that responds to how you want to live or work.\n\nThe design is developed from concept through detailed drawings, with structure, services and materials coordinated along the way, so the building is clear to build and comfortable to use.',
    highlights: [
      'Site study and space planning',
      'Concept design and design development',
      'Elevations, sections and material strategy',
      'Working drawings and consultant coordination',
    ],
    image: null,
    visible: true,
    order: 1,
    seoTitle: '',
    seoDescription: '',
  },
  {
    id: 'interior-design',
    title: 'Interior Design',
    summary: 'Cohesive interiors where layout, materials, light and furniture work together.',
    body:
      'Interior design shapes how a space feels day to day. We plan layouts around your routines, then bring together materials, finishes, lighting, joinery and furniture into one cohesive whole.\n\nDrawings, finish schedules and specifications make the design clear for everyone involved in building it.',
    highlights: [
      'Interior planning and furniture layouts',
      'Materials, finishes and colour',
      'Lighting design',
      'Custom joinery and furniture selection',
    ],
    image: null,
    visible: true,
    order: 2,
    seoTitle: '',
    seoDescription: '',
  },
  {
    id: 'turnkey-construction',
    title: 'Turnkey Construction',
    summary: 'Design and execution brought together, with a scope defined for each project.',
    body:
      'For clients who want design and execution handled together, the studio can coordinate the delivery of a project from design through to completion.\n\nThe exact scope of turnkey work is project-dependent and is agreed in writing with each client before work begins.',
    highlights: [
      'Scope agreed per project',
      'Coordination of design and execution',
      'Site coordination and quality reviews',
      'Handover of the completed space',
    ],
    image: null,
    visible: true,
    order: 3,
    seoTitle: '',
    seoDescription: '',
  },
  {
    id: 'landscaping',
    title: 'Landscaping',
    summary: 'Outdoor spaces designed as part of the architecture, not an afterthought.',
    body:
      'Landscape design connects a building to its surroundings. We plan gardens, courtyards, terraces and approaches that extend the living space outdoors and respond to climate and use.\n\nPlanting, paving, water, lighting and shade are considered together with the architecture and interiors.',
    highlights: ['Landscape planning', 'Courtyards, terraces and gardens', 'Hardscape and planting concepts', 'Outdoor lighting'],
    image: null,
    visible: true,
    order: 4,
    seoTitle: '',
    seoDescription: '',
  },
  {
    id: 'imported-furniture',
    title: 'Imported Furniture',
    summary: 'Luxury furniture sourced and procured from international suppliers, including China, Italy and Turkey.',
    body: DEFAULT_FURNITURE.body,
    highlights: ['Design-led selection', 'International suppliers', 'Specification and procurement', 'Not an online store'],
    image: null,
    visible: true,
    order: 5,
    seoTitle: '',
    seoDescription: '',
  },
]

export const SERVICE_OPTIONS = [
  'Architectural Design',
  'Interior Design',
  'Turnkey Construction',
  'Landscaping',
  'Imported Furniture',
  'Other',
]

/** Path for a service: Imported Furniture has its own page. */
export function servicePath(id: string): string {
  return id === 'imported-furniture' ? '/imported-furniture' : `/services/${id}`
}

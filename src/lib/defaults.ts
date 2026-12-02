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
    'An architecture and interior design studio in Hyderabad, creating homes, workplaces, landscapes and interiors shaped around the people who use them.',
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
    description:
      'We begin by listening. How you live or work, the spaces you love, what this project must achieve, and the budget and timeline you have in mind.',
  },
  {
    title: 'Site Visit and Brief',
    description:
      'We walk the site or the existing space with you, studying orientation, light, views and constraints, and then agree a clear written brief.',
  },
  {
    title: 'Concept and Design Direction',
    description:
      'Sketches, plans, references and early material ideas set out the character of the project, so you can see and shape the direction before it is developed.',
  },
  {
    title: 'Design Development',
    description:
      'The chosen direction is refined into resolved plans, elevations, materials, lighting and furniture, reviewed with you at each step.',
  },
  {
    title: 'Detailed Drawings and Coordination',
    description:
      'Working drawings, specifications and finish schedules are prepared and coordinated with consultants and vendors, so the design is clear to build.',
  },
  {
    title: 'Execution and Site Coordination',
    description:
      'Where the scope includes it, we stay closely involved on site, reviewing work and resolving details so the finished space stays true to the design.',
  },
  {
    title: 'Final Review and Handover',
    description:
      'A final walkthrough together, a careful review of finishes and details, and the handover of a space that is ready to be lived in or worked in.',
  },
]

export const DEFAULT_HOME: HomeContent = {
  heroIntro:
    'Architecture and interiors in Hyderabad, designed around the personality of the people who live and work in them.',
  heroImage: null,
  primaryCta: 'Explore Projects',
  secondaryCta: 'Start a Project',
  introHeading: 'Spaces that begin with you',
  introBody:
    'Every project starts with a conversation about the people who will use the space: their routines, their taste and their ambitions. A home should feel like the family it shelters. A workplace should express the character of the business it houses.\n\nFrom that understanding we shape architecture and interiors that feel considered, calm and personal. We work across residential and commercial projects, from new buildings to complete interiors, landscapes and furniture, and stay closely involved from the first sketch to the final detail.',
  introImage: null,
  servicesHeading: 'What we do',
  servicesIntro:
    'Architecture, interiors, landscape, construction and furniture, brought together under one roof so that every part of a project speaks the same design language.',
  projectsHeading: 'Selected work',
  projectsIntro: 'Homes and workplaces shaped around the people who use them.',
  processHeading: 'How a project unfolds',
  processIntro:
    'A clear, collaborative process from the first meeting to handover. You always know what happens next, and the stages each project includes depend on its scope.',
  processStages: DEFAULT_PROCESS,
  testimonialsHeading: 'In our clients’ words',
  ctaHeading: 'Have a space in mind?',
  ctaBody:
    'Whether it is a new home, a workplace, an interior or a garden, tell us about it. We will get back to you to talk through your ideas and how we can help.',
  carouselAutoplay: true,
}

export const DEFAULT_ABOUT: AboutContent = {
  heading: 'About the studio',
  intro:
    'Prashanth Reddy Design Studio is an architecture and interior design studio in Hyderabad, India. We design homes, workplaces and the spaces around them, guided by one simple belief: your personality, your space, our inspiration.',
  philosophyHeading: 'Design philosophy',
  philosophy:
    'We believe a space should reflect the person it is made for. Good design is not a style applied from outside. It grows from how people live, what they value and the place they are building in.\n\nOur work favours clarity of plan, honest materials, natural light and carefully considered detail over passing trends. We look for proportion, calm and craft, so that spaces feel right on the first day and keep feeling right for years.',
  approachHeading: 'Our approach to your requirements',
  approach:
    'We start by understanding how you use a space and what matters most to you. Requirements, budget and timeline are discussed openly from the first meeting, so that design decisions are grounded in what is practical as well as what is beautiful.\n\nYou are involved at every stage. Drawings, materials and samples are reviewed together, and nothing moves forward without your approval. Architecture, interiors, landscape and furniture can all be handled by one studio, which keeps the design consistent and the conversation simple.',
  workflowHeading: 'How we work',
  workflowIntro: 'The stages below are a guide. The exact scope of each project is agreed with the client before work begins.',
  valuesHeading: 'What we value',
  values: [
    { title: 'Personal', description: 'Design that responds to the individual and the family, never a template repeated from one project to the next.' },
    { title: 'Considered', description: 'Every material, junction, light fitting and piece of furniture chosen with intent.' },
    { title: 'Collaborative', description: 'Open, regular communication with clients, consultants, vendors and craftspeople.' },
    { title: 'Enduring', description: 'Spaces designed to age gracefully, stay useful and be enjoyed for years.' },
  ],
  founderHeading: 'Founder',
  founderBio: '',
  images: [],
}

export const DEFAULT_FURNITURE: FurnitureContent = {
  heading: 'Imported Furniture',
  intro:
    'A design-led sourcing and procurement service for luxury furniture from international suppliers in Italy, Turkey and China.',
  body:
    'Furniture completes a space. The right sofa, dining table or light can bring an interior together; the wrong one can undo careful design. Alongside our architecture and interior work, we help clients select and procure furniture from international suppliers, so that every piece suits the design, the proportions of the room and the way it will be used.\n\nBecause we select furniture as designers, each piece is considered as part of the whole space: its scale, material, colour and finish, and how it sits with everything around it.\n\nThis is a consultative service, not an online store. Selections, specifications and procurement are discussed and agreed with each client.',
  originsHeading: 'Sourcing regions',
  origins: [
    { title: 'Italy', description: 'Refined design, fine upholstery, leather and finishes from Italian suppliers.' },
    { title: 'Turkey', description: 'Upholstery, case goods and decorative pieces that balance craft and value.' },
    { title: 'China', description: 'A wide range of contemporary furniture, lighting and made-to-specification pieces.' },
  ],
  stepsHeading: 'How sourcing works',
  steps: [
    { title: 'Brief', description: 'We understand the space, style, quantities, budget and timeline.' },
    { title: 'Selection', description: 'We shortlist pieces, finishes and fabrics that suit the design and present them to you.' },
    { title: 'Specification', description: 'Sizes, materials, finishes and quantities are confirmed with you in writing.' },
    { title: 'Procurement', description: 'Orders are coordinated with suppliers through to delivery. Terms are agreed for each project.' },
  ],
  note: 'Availability, lead times and costs vary by supplier and are confirmed for each project.',
  images: [],
}

export const DEFAULT_TEAM_PAGE: SimplePageContent = {
  heading: 'The team',
  intro: 'The architects, designers and coordinators behind the studio’s work.',
  body: '',
}

export const DEFAULT_CONTACT_PAGE: SimplePageContent = {
  heading: 'Start a project',
  intro:
    'Tell us about your space and what you have in mind. A few details help us understand your project before we speak. Fields marked “Required” are needed so we can reply.',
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
      'Architectural design begins with the site and the brief. We study orientation, climate, access, regulations and context, then develop a plan that responds to how you want to live or work: where the morning light falls, how rooms connect, where privacy matters and where the house should open up.\n\nThe design is developed from concept through detailed drawings, with structure, services and materials coordinated along the way, so the building is clear to build, comfortable in the Hyderabad climate and a pleasure to use for years.\n\nWe design independent homes and villas, apartments, and commercial and workplace buildings, and can carry the same design thinking through into the interiors and landscape.',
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
      'Interior design shapes how a space feels day to day. We plan layouts around your routines, then bring together materials, finishes, lighting, joinery and furniture into one cohesive whole that reflects your personality rather than a passing trend.\n\nFrom living rooms, kitchens and bedrooms to offices, showrooms and hospitality spaces, every surface and detail is considered: how it looks, how it feels to the touch and how it will wear over time.\n\nDrawings, finish schedules and specifications make the design clear for everyone involved in building it, and where needed we source furniture internationally through our imported furniture service.',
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
      'For clients who want design and execution handled together, the studio can take a project from design through to completion. One team, one point of contact and one shared vision help keep decisions quick, quality consistent and the finished space true to the design.\n\nWe coordinate the trades, vendors and suppliers involved, review work on site and keep you informed as the project progresses, through to a final walkthrough and handover.\n\nThe exact scope of turnkey work depends on the project and is agreed in writing with each client before work begins.',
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
      'Landscape design connects a building to its surroundings. We plan gardens, courtyards, terraces, balconies and approaches that extend the living space outdoors and respond to the climate and to how the space will be used, morning and evening.\n\nPlanting, paving, water, lighting and shade are considered together with the architecture and interiors, so indoors and outdoors read as one continuous place. We favour planting suited to the local climate, which looks better for longer and is easier to maintain.',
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

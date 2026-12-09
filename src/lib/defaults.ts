// Starter content. It is shown until the studio saves its own text in the admin dashboard,
// and the admin "Install starter content" button copies it into Firestore.
// Studio facts (history, recognition, figures, contact details) come from the studio's own
// company profile (2025) supplied by Prashanth Reddy. Do not add facts from anywhere else.
import type {
  ImageAsset,
  AboutContent,
  CareersPageContent,
  FurnitureContent,
  HomeContent,
  PageKey,
  PageVisibility,
  Service,
  SimplePageContent,
  SiteSettings,
  SocialLink,
} from './types'

/** A photo that ships with the website (public/images). An 800px copy sits beside each one for phones. */
const img = (name: string, alt: string, width: number, height: number): ImageAsset => ({
  id: `starter-${name}`,
  src: `/images/${name}.jpg`,
  alt,
  width,
  height,
  visible: true,
})

export const STARTER_IMAGES = {
  hero: img('home-hero', 'Contemporary villa with a reflecting pool at dusk', 1672, 940),
  intro: img('home-intro', 'Calm living room corner with a linen sofa and a terracotta vase', 1024, 1280),
  about: [
    img('about-1', 'Architectural drawings, a card model of a house and material samples on a desk', 1448, 1086),
    img('about-2', 'Material palette of stone, teak, linen, cane, terracotta and brass', 1024, 1365),
  ],
  furniture: [
    img('furniture-1', 'Lounge armchair in cognac leather with a walnut frame', 1024, 1365),
    img('furniture-2', 'Curved sage velvet sofa on a walnut base', 1086, 1448),
    img('furniture-3', 'Round travertine dining table with two upholstered chairs and a paper pendant', 1086, 1448),
  ],
  services: {
    'architectural-design': img('service-architectural-design', 'Front facade of a modern home with a terracotta jaali screen', 1672, 940),
    'interior-design': img('service-interior-design', 'Living and dining room with a walnut table, cane chairs and a brass pendant', 1672, 940),
    'turnkey-construction': img('service-turnkey-construction', 'Contemporary house under construction with stone and timber stacked on site', 1672, 940),
    landscaping: img('service-landscaping', 'Courtyard garden with a water channel, frangipani tree and stepping stones', 1672, 940),
    'imported-furniture': img('service-imported-furniture', 'Living room with a cream sofa, leather armchairs and a marble coffee table', 1672, 940),
  } as Record<string, ImageAsset>,
}

export const STUDIO_NAME = 'Prashanth Reddy Design Studio'
export const TAGLINE = 'YOUR PERSONALITY! YOUR SPACE! OUR INSPIRATION!'

export const PAGE_LABELS: Record<PageKey, { label: string; path: string }> = {
  projects: { label: 'Projects', path: '/projects' },
  services: { label: 'Services', path: '/services' },
  about: { label: 'About', path: '/about' },
  team: { label: 'Team', path: '/team' },
  furniture: { label: 'Imported Furniture', path: '/imported-furniture' },
  testimonials: { label: 'Testimonials', path: '/testimonials' },
  careers: { label: 'Careers', path: '/careers' },
  contact: { label: 'Contact', path: '/contact' },
  privacy: { label: 'Privacy Policy', path: '/privacy' },
}

export const NAV_ORDER: PageKey[] = ['projects', 'services', 'about', 'team', 'furniture', 'careers', 'contact']

export const DEFAULT_PAGES: PageVisibility = {
  projects: true,
  services: true,
  about: true,
  // Team and Testimonials start Off until real, approved profiles and reviews are added.
  team: false,
  furniture: true,
  testimonials: false,
  careers: true,
  contact: true,
  privacy: true,
}

export const DEFAULT_SITE: SiteSettings = {
  studioName: STUDIO_NAME,
  tagline: TAGLINE,
  shortIntro:
    'A Hyderabad-based architecture, interior design and construction firm, crafting spaces that blend comfort, individuality and functionality.',
  defaultShareImage: '/images/share-image.jpg',
  footerNote: 'Madhapur, Hyderabad, India',
  phone: '+91 88860 23222',
  whatsapp: '918886023222',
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
  { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/reddydesignstudio/', enabled: true },
  { id: 'facebook', label: 'Facebook', url: 'https://www.facebook.com/reddydesignstudio', enabled: true },
  { id: 'pinterest', label: 'Pinterest', url: 'https://www.pinterest.com/reddydesignstudio', enabled: true },
  { id: 'x', label: 'X (Twitter)', url: 'https://twitter.com/prdesignstudio', enabled: true },
  { id: 'houzz', label: 'Houzz', url: 'https://www.houzz.com/pro/reddydesignstudio', enabled: true },
  { id: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/in/reddydesignstudio/', enabled: true },
  { id: 'youtube', label: 'YouTube', url: '', enabled: false },
]

export const DEFAULT_PROCESS = [
  {
    title: 'You Approach Us',
    description: 'It starts with a call, a message or a visit. Tell us about your plot, your home or your workplace, and what you hope it could become.',
  },
  {
    title: 'Initial Discussion and Needs Assessment',
    description: 'We meet to understand how you live or work, your taste, your must-haves, and the budget and timeline in mind, and we visit the site.',
  },
  {
    title: 'Proposal and Agreement',
    description: 'We set out the scope, deliverables, fees and schedule in a clear written proposal, so everyone agrees before design begins.',
  },
  {
    title: 'Concept Development',
    description: 'The first ideas take shape: zoning, planning and the overall character of the space, developed around your brief.',
  },
  {
    title: 'Mood Drawings and Boards',
    description: 'Sketches, references, materials and colours bring the mood of the design to life, so you can see and shape its direction.',
  },
  {
    title: '2D Drawings and Floor Plans',
    description: 'Detailed floor plans, elevations and sections fix every dimension, opening and detail, ready for approvals and construction.',
  },
  {
    title: '3D Renderings',
    description: 'Realistic 3D views let you walk through your future space and finalise finishes, furniture and lighting before work begins.',
  },
  {
    title: 'Execution and Implementation',
    description: 'From foundation to finishing touches, our team builds and coordinates on site with precision, so the finished space matches the design.',
  },
]

export const DEFAULT_HOME: HomeContent = {
  heroIntro:
    'Architecture and interiors in Hyderabad, designed around the personality of the people who live and work in them.',
  heroImage: STARTER_IMAGES.hero,
  primaryCta: 'Explore Projects',
  secondaryCta: 'Start a Project',
  introHeading: 'Who we are',
  introBody:
    'Prashanth Reddy Design Studio is a Hyderabad-based architecture, interior design and construction firm, dedicated to crafting spaces that blend comfort, individuality and functionality. Guided by our philosophy, Your Personality! Your Space! Our Inspiration!, we create designs that reflect your unique identity.\n\nRecognised among the Top 10 Most Promising Architects in Hyderabad in 2025, we bring creativity, innovation and a personalised approach to every project. From concept to construction, our mission is to turn your vision into a space you will love to live, work and thrive in.',
  introImage: STARTER_IMAGES.intro,
  servicesHeading: 'What we do',
  servicesIntro:
    'Architecture, interiors, landscape, construction and furniture, brought together under one roof so that every part of a project speaks the same design language.',
  projectsHeading: 'Selected work',
  projectsIntro: 'Homes and workplaces shaped around the people who use them.',
  processHeading: 'How a project unfolds',
  processIntro:
    'A clear, collaborative process from the first conversation to the finished space. You always know what happens next, and the stages each project includes depend on its scope.',
  processStages: DEFAULT_PROCESS,
  quote: 'As an architect, you design for the present, with an awareness of the past, for a future which is essentially unknown.',
  quoteAuthor: 'Norman Foster',
  belief:
    'This idea guides every project we take on. We also believe a space is not only about how it looks. How it works matters just as much, so we give equal care to both.',
  testimonialsHeading: 'In our clients’ words',
  ctaHeading: 'Let’s create your dream property',
  ctaBody:
    'Whether it is a new home, a workplace, an interior or a garden, tell us about it. We will get back to you to talk through your ideas and how we can help.',
  carouselAutoplay: true,
}

export const DEFAULT_ABOUT: AboutContent = {
  heading: 'Who we are',
  intro:
    'Prashanth Reddy Design Studio is a Hyderabad-based architecture, interior design and construction firm, dedicated to crafting spaces that blend comfort, individuality and functionality.',
  statsHeading: 'Company overview',
  stats: [
    { title: 'Since 2012', description: 'Experience in architecture, interior design and construction' },
    { title: '240+', description: 'Featured projects' },
    { title: 'Top 10', description: 'Most Promising Architects in Hyderabad, 2025' },
    { title: 'Citywide', description: 'Projects across Hyderabad and beyond' },
  ],
  historyHeading: 'Company history',
  history: [
    { title: '2012 · The beginning', description: 'We began our journey as Vivid Design Studio India Pvt. Ltd., earning recognition for our innovative designs and meticulous attention to detail.' },
    { title: '2021 · A new identity', description: 'We rebranded as Prashanth Reddy Design Studio to embody our founder’s personal design philosophy and the highly customised, signature approach that now defines our work.' },
    { title: '2025 · Recognition of excellence', description: 'We were honoured among the Top 10 Most Promising Architects in Hyderabad, a testament to our creativity, innovation and client-focused approach.' },
  ],
  philosophyHeading: 'Our philosophy',
  philosophy:
    'Your Personality! Your Space! Our Inspiration! Every home and workplace we design starts with the people who will use it. We create designs that reflect your unique identity, turning personal stories into timeless spaces.\n\nWe are driven by the passion to craft spaces that are beautiful, functional and deeply personal, in harmony with their environment and context. Our vision is architecture and interiors that inspire today and remain timeless in form, function and quality for generations to come.',
  approachHeading: 'Our approach to your requirements',
  approach:
    'We start by understanding how you use a space and what matters most to you. Requirements, budget and timeline are discussed openly from the first meeting, so design decisions are grounded in what is practical as well as what is beautiful.\n\nYou are involved at every stage. Mood boards, drawings and 3D views are reviewed together, and nothing moves forward without your approval. Because architecture, interiors and construction are handled by one studio, the design stays consistent and the conversation stays simple.',
  workflowHeading: 'Our process',
  workflowIntro: 'From the first conversation to the finished space. The exact scope of each project is agreed with the client before work begins.',
  valuesHeading: 'Company virtues',
  values: [
    { title: 'Personalised Design', description: 'Every project reflects the client’s individuality, turning personal stories into timeless spaces.' },
    { title: 'Creative Excellence', description: 'We merge innovation, aesthetics and functionality to craft inspiring environments.' },
    { title: 'Integrity and Commitment', description: 'From concept to completion, we work with honesty, precision and an unwavering dedication to quality.' },
  ],
  teamHeading: 'Our team',
  teamBody:
    'Our team brings together young, creative architects, experienced structural designers and skilled contractors, so every project is both visionary and structurally sound.\n\nFrom concept to execution, we work seamlessly to design and deliver spaces that inspire and endure. United by passion and precision, we transform ideas into remarkable realities.',
  founderHeading: 'Founder',
  founderBio: '',
  images: STARTER_IMAGES.about,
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
  images: STARTER_IMAGES.furniture,
}

export const DEFAULT_TEAM_PAGE: SimplePageContent = {
  heading: 'The team',
  intro: 'Young, creative architects, experienced structural designers and skilled contractors, united by passion and precision.',
  body: '',
}

export const DEFAULT_CONTACT_PAGE: SimplePageContent = {
  heading: 'Start a project',
  intro:
    'Tell us about your space and what you have in mind. A few details help us understand your project before we speak. Fields marked “Required” are needed so we can reply.',
  body: '',
}

export const DEFAULT_CAREERS_PAGE: CareersPageContent = {
  heading: 'Grow with us',
  intro:
    'We are always glad to hear from architects, interior designers, site engineers and students who care about thoughtful, well-made spaces. Tell us about yourself and share your work.',
  image: STARTER_IMAGES.about[0] ?? null,
  openingsHeading: 'Current openings',
  openings: [],
  noOpenings:
    "There are no specific openings listed right now, but we're always happy to hear from talented people. Apply below and we'll keep your details on file.",
  formHeading: 'Tell us about yourself',
  formIntro: 'Your details are only used to consider your application.',
}

export const DEFAULT_PRIVACY: SimplePageContent = {
  heading: 'Privacy Policy',
  intro: 'How Prashanth Reddy Design Studio handles information you send through this website.',
  body:
    'What we collect\nWhen you send an enquiry, we receive the details you enter in the form, such as your name, email address, phone number and information about your project.\n\nHow we use it\nWe use these details only to respond to your enquiry and to discuss your project. We do not sell your information.\n\nWhere it is stored\nEnquiries are stored securely in Google Firebase (Cloud Firestore). Only authorised studio administrators can read them.\n\nCookies\nThis website uses Google Analytics to count visits and see which pages are useful. It sets analytics cookies, does not use Google signals or ad personalisation, and never receives the details you type into the enquiry form. You can block these cookies in your browser settings. This website does not use advertising cookies. Signing in to the admin area uses Google sign-in, which may store information in your browser.\n\nMaps\nThe Contact page may show maps from OpenStreetMap or Google Maps. Those services may collect information under their own privacy policies.\n\nYour choices\nYou can ask us to update or delete the information you sent by contacting the studio.\n\n[Placeholder: the studio should review this policy and add its contact details before launch.]',
}

export const DEFAULT_SERVICES: Service[] = [
  {
    id: 'architectural-design',
    title: 'Architectural Design',
    summary: 'Buildings planned around their site, their users and the way light and space move through them.',
    body:
      'We are driven by the passion to craft spaces that are beautiful, functional and deeply personal, in harmony with their environment and context. Our vision is architecture that inspires in the present and remains timeless in form, function and quality for generations to come.\n\nArchitectural design begins with the site and the brief. We study orientation, climate, access, regulations and context, then develop a plan that responds to how you want to live or work: where the morning light falls, how rooms connect, where privacy matters and where the house should open up.\n\nThe design is developed from concept through detailed drawings, with structure, services and materials coordinated along the way, so the building is clear to build, comfortable in the Hyderabad climate and a pleasure to use for years.\n\nWe design independent homes and villas, apartments, and commercial and workplace buildings, and can carry the same design thinking through into the interiors and landscape.',
    highlights: [
      'Site study and space planning',
      'Concept design and design development',
      'Elevations, sections and material strategy',
      'Working drawings and consultant coordination',
    ],
    image: STARTER_IMAGES.services['architectural-design'],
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
      'We craft captivating interiors that combine style, comfort and practicality. Through innovative design and thoughtfully curated furniture, we transform ordinary spaces into extraordinary environments that inspire daily living, elevate lifestyles and enrich the experience of everyone who steps inside.\n\nInterior design shapes how a space feels day to day. We plan layouts around your routines, then bring together materials, finishes, lighting, joinery and furniture into one cohesive whole that reflects your personality rather than a passing trend.\n\nFrom living rooms, kitchens and bedrooms to offices, showrooms and hospitality spaces, every surface and detail is considered: how it looks, how it feels to the touch and how it will wear over time.\n\nDrawings, finish schedules and specifications make the design clear for everyone involved in building it, and where needed we source furniture internationally through our imported furniture service.',
    highlights: [
      'Interior planning and furniture layouts',
      'Materials, finishes and colour',
      'Lighting design',
      'Custom joinery and furniture selection',
    ],
    image: STARTER_IMAGES.services['interior-design'],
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
      'We deliver construction with precision, quality and attention to detail at every stage. From foundation to finishing touches, our skilled team makes sure each project is built to last, combining structural integrity with flawless execution to bring architectural visions to life.\n\nFor clients who want design and execution handled together, the studio can take a project from design through to completion. One team, one point of contact and one shared vision help keep decisions quick, quality consistent and the finished space true to the design.\n\nWe coordinate the trades, vendors and suppliers involved, review work on site and keep you informed as the project progresses, through to a final walkthrough and handover.\n\nThe exact scope of turnkey work depends on the project and is agreed in writing with each client before work begins.',
    highlights: [
      'Scope agreed per project',
      'Coordination of design and execution',
      'Site coordination and quality reviews',
      'Handover of the completed space',
    ],
    image: STARTER_IMAGES.services['turnkey-construction'],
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
    image: STARTER_IMAGES.services['landscaping'],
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
    image: STARTER_IMAGES.services['imported-furniture'],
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

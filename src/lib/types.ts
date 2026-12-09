// Shared data shapes. Each one matches a Firestore document (see docs/DATA-MODEL.md).

export interface ImageAsset {
  id: string
  /** Full image address (Cloudinary URL, or a path such as /images/photo.jpg). Empty = placeholder. */
  src: string
  alt: string
  caption?: string
  width?: number
  height?: number
  /** Gallery images only: hide one image without deleting it. */
  visible?: boolean
  /** The part of the photo to keep in view when it is cropped to fit a shape, in % from the left and top. Default 50/50 (centre). */
  focusX?: number
  focusY?: number
  /** 'contain' shows the whole photo with plain margins instead of cropping it. */
  fit?: 'cover' | 'contain'
}

export type ProjectCategory = 'residential' | 'commercial'
export type PublishStatus = 'draft' | 'published'

export interface Project {
  /** The document id is the URL slug, e.g. "lakeside-residence". */
  id: string
  title: string
  category: ProjectCategory
  status: PublishStatus
  /** Show on the public Projects page. A published project can still be hidden from the list. */
  showInPortfolio: boolean
  featured: boolean
  featuredOrder: number
  order: number
  summary: string
  /** Paragraphs separated by a blank line. */
  story: string
  location: string
  showLocation: boolean
  builtUpAreaSqft: number | null
  plotAreaSqyd: number | null
  interiorAreaSqft: number | null
  cost: string
  showCost: boolean
  services: string[]
  year: string
  projectStatus: string
  cover: ImageAsset | null
  gallery: ImageAsset[]
  seoTitle: string
  seoDescription: string
  /** Notes used by the admin's description writer. Not shown on the website. */
  rooms?: string
  materials?: string
  designStyle?: string
  designNotes?: string
  createdAt?: number
  updatedAt?: number
}

export interface Service {
  /** Document id is the slug, e.g. "interior-design". */
  id: string
  title: string
  summary: string
  /** Paragraphs separated by a blank line. */
  body: string
  /** One item per line. */
  highlights: string[]
  image: ImageAsset | null
  visible: boolean
  order: number
  seoTitle: string
  seoDescription: string
}

export interface TeamMember {
  id: string
  name: string
  role: string
  bio: string
  image: ImageAsset | null
  links: { label: string; url: string }[]
  order: number
  visible: boolean
}

export interface Testimonial {
  id: string
  name: string
  text: string
  projectId: string
  projectTitle: string
  date: string
  image: ImageAsset | null
  visible: boolean
  featured: boolean
  order: number
}

export interface ContactLocation {
  id: string
  label: string
  address: string
  phone: string
  email: string
  mapUrl: string
  lat: number | null
  lng: number | null
  visible: boolean
  order: number
}

export type EnquiryStatus = 'new' | 'in-progress' | 'closed'

export interface Enquiry {
  id: string
  fullName: string
  email: string
  phone: string
  preferredContact: string
  projectType: string
  services: string[]
  location: string
  propertyStage: string
  area: string
  areaUnit: string
  budget: string
  timeline: string
  message: string
  consent: boolean
  status: EnquiryStatus
  adminNotes?: string
  createdAt?: number
}

export type ApplicationStatus = 'new' | 'shortlisted' | 'closed'
export type ApplicationKind = 'job' | 'internship'

export interface Application {
  id: string
  kind: ApplicationKind
  role: string
  fullName: string
  email: string
  phone: string
  city: string
  areas: string[]
  experience: string
  available: string
  cvLink: string
  message: string
  consent: boolean
  status: ApplicationStatus
  adminNotes?: string
  createdAt?: number
}

export interface CareersPageContent {
  heading: string
  intro: string
  image: ImageAsset | null
  openingsHeading: string
  openings: ProcessStage[]
  noOpenings: string
  formHeading: string
  formIntro: string
}

export interface SocialLink {
  id: string
  label: string
  url: string
  enabled: boolean
}

export type PageKey =
  | 'projects'
  | 'services'
  | 'about'
  | 'team'
  | 'furniture'
  | 'testimonials'
  | 'careers'
  | 'contact'
  | 'privacy'

export type PageVisibility = Record<PageKey, boolean>

export interface SeoEntry {
  title: string
  description: string
}

export interface SiteSettings {
  studioName: string
  tagline: string
  shortIntro: string
  defaultShareImage: string
  seo: Record<string, SeoEntry>
  /** Contact details shown in the footer, if supplied. */
  footerNote: string
  /** Phone number shown in the home page header and menu, e.g. +91 88860 23222. */
  phone: string
  /** WhatsApp number with country code, digits only, e.g. 918886023222. */
  whatsapp: string
  /** Logo and phone watermark added to uploaded (Cloudinary) photos as they are shown. Originals stay clean. */
  watermark?: Watermark
}

export interface Watermark {
  enabled: boolean
  /** Cloudinary id of the uploaded watermark image. */
  overlayId: string
  size?: 'small' | 'medium' | 'large'
}

export interface ProcessStage {
  title: string
  description: string
}

export interface HomeContent {
  heroIntro: string
  heroImage: ImageAsset | null
  primaryCta: string
  secondaryCta: string
  introHeading: string
  introBody: string
  introImage: ImageAsset | null
  servicesHeading: string
  servicesIntro: string
  projectsHeading: string
  projectsIntro: string
  processHeading: string
  processIntro: string
  processStages: ProcessStage[]
  /** A quote the studio lives by, its author, and the studio's own belief beneath it. */
  quote: string
  quoteAuthor: string
  belief: string
  testimonialsHeading: string
  ctaHeading: string
  ctaBody: string
  carouselAutoplay: boolean
}

export interface AboutContent {
  heading: string
  intro: string
  philosophyHeading: string
  philosophy: string
  approachHeading: string
  approach: string
  workflowHeading: string
  workflowIntro: string
  valuesHeading: string
  values: ProcessStage[]
  founderHeading: string
  founderBio: string
  images: ImageAsset[]
  /** Short headline figures, e.g. value "Since 2012" and label "Designing in Hyderabad". */
  statsHeading: string
  stats: ProcessStage[]
  historyHeading: string
  /** Milestones: title is the year and short name, description is the text. */
  history: ProcessStage[]
  teamHeading: string
  teamBody: string
}

export interface FurnitureContent {
  heading: string
  intro: string
  body: string
  originsHeading: string
  origins: ProcessStage[]
  stepsHeading: string
  steps: ProcessStage[]
  note: string
  images: ImageAsset[]
}

export interface SimplePageContent {
  heading: string
  intro: string
  body: string
}

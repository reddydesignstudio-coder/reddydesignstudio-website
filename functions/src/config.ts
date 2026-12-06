// Settings shared by every marketing function. No secrets live here: API keys are read from
// Google Secret Manager at run time, through defineSecret() in the phase that adds each provider.

/** Region for all marketing functions. Change only together with docs/MARKETING-SETUP.md. */
export const REGION = 'asia-south1'

/** Never more than this many copies of a function at once, so a loop or attack cannot run up a bill. */
export const MAX_INSTANCES = 3

export const ROLES = ['super_admin', 'admin', 'marketing', 'sales', 'viewer'] as const
export type Role = (typeof ROLES)[number]

/** Paid providers tracked in the cost ledger. Each has its own monthly cap in marketingSettings/budgets. */
export const PROVIDERS = {
  metaAds: { capField: 'metaAdsMonthlyInr', label: 'Facebook and Instagram ads' },
  claude: { capField: 'claudeMonthlyInr', label: 'Claude API' },
  images: { capField: 'imagesMonthlyInr', label: 'Image generation' },
  video: { capField: 'videoMonthlyInr', label: 'Video generation' },
  voice: { capField: 'voiceMonthlyInr', label: 'Voiceover' },
  whatsapp: { capField: 'whatsappMonthlyInr', label: 'WhatsApp messages' },
  other: { capField: 'otherMonthlyInr', label: 'Other services' },
} as const
export type Provider = keyof typeof PROVIDERS

/** Starting limits until a super admin saves their own (approved 6 Dec 2026). */
export const DEFAULT_BUDGETS: Record<string, number> = {
  metaAdsMonthlyInr: 2000,
  claudeMonthlyInr: 500,
  imagesMonthlyInr: 400,
  videoMonthlyInr: 2000,
  voiceMonthlyInr: 100,
  whatsappMonthlyInr: 200,
  otherMonthlyInr: 100,
  alertAtPercent: 80,
}

/** Every integration shown on the Integrations page, with the phase that connects it. */
export const INTEGRATIONS = [
  { id: 'firebase', label: 'Firebase (database and server)', phase: 2 },
  { id: 'claude', label: 'Claude API', phase: 5 },
  { id: 'metaBusiness', label: 'Meta Business Portfolio', phase: 4 },
  { id: 'facebookAds', label: 'Facebook Ads (Marketing API)', phase: 4 },
  { id: 'instagram', label: 'Instagram professional account', phase: 7 },
  { id: 'whatsapp', label: 'WhatsApp Business Platform', phase: 9 },
  { id: 'imageGeneration', label: 'Image generation (Gemini, Nano Banana)', phase: 6 },
  { id: 'videoGeneration', label: 'Video generation (Kling)', phase: 8 },
  { id: 'voiceover', label: 'Voiceover (Sarvam)', phase: 8 },
  { id: 'googleAnalytics', label: 'Google Analytics 4', phase: 10 },
  { id: 'googleDrive', label: 'Google Drive', phase: 10 },
] as const

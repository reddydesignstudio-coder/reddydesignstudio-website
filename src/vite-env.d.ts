/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY?: string
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string
  readonly VITE_FIREBASE_PROJECT_ID?: string
  readonly VITE_FIREBASE_APP_ID?: string
  readonly VITE_CLOUDINARY_CLOUD_NAME?: string
  readonly VITE_CLOUDINARY_UPLOAD_PRESET?: string
  readonly VITE_SITE_URL?: string
  readonly VITE_USE_EMULATORS?: string
  readonly VITE_GA_MEASUREMENT_ID?: string
  /** Public Web Push key (Firebase console → Project settings → Cloud Messaging → Web Push certificates). */
  readonly VITE_FCM_VAPID_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

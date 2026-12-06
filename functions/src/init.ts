// Runs before any function is defined. Every module that defines functions imports this first, because
// ES module imports are evaluated before the importing file's own code: options set later in index.ts
// would not reach functions defined in other files (they would silently land in us-central1).
import { initializeApp, getApps } from 'firebase-admin/app'
import { setGlobalOptions } from 'firebase-functions/options'
import { MAX_INSTANCES, REGION } from './config.js'

if (!getApps().length) initializeApp()
setGlobalOptions({ region: REGION, maxInstances: MAX_INSTANCES, memory: '256MiB', timeoutSeconds: 60 })

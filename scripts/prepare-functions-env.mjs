// Emulator-only settings for npm run test:functions. Both files are git-ignored (*.local) and are never deployed:
// the Meta calls go to the fake Meta server in scripts/test-meta.mjs, with made-up credentials.
import { writeFileSync } from 'node:fs'
writeFileSync('functions/.env.local', 'META_GRAPH_BASE=http://127.0.0.1:7781\n')
writeFileSync('functions/.secret.local', 'META_SYSTEM_USER_TOKEN=fake-test-token\nMETA_APP_SECRET=fake-test-secret\n')

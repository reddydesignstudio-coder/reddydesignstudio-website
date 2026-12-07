// Emulator-only settings for npm run test:functions. Both files are git-ignored (*.local) and are never deployed:
// Meta and Claude calls go to the fake servers in scripts/test-meta.mjs and scripts/test-assistant.mjs and scripts/test-images.mjs, scripts/test-reels.mjs, with made-up credentials.
import { writeFileSync } from 'node:fs'
writeFileSync('functions/.env.local', 'META_GRAPH_BASE=http://127.0.0.1:7781\nCLAUDE_API_BASE=http://127.0.0.1:7782\nGEMINI_API_BASE=http://127.0.0.1:7783\nKLING_API_BASE=http://127.0.0.1:7784\nSARVAM_API_BASE=http://127.0.0.1:7785\nCLOUDINARY_API_BASE=http://127.0.0.1:7786\nCLOUDINARY_DELIVERY_BASE=http://127.0.0.1:7786\nFFMPEG_PRESET=ultrafast\n')
writeFileSync('functions/.secret.local', 'META_SYSTEM_USER_TOKEN=fake-test-token\nMETA_APP_SECRET=fake-test-secret\nANTHROPIC_API_KEY=fake-claude-key\nGEMINI_API_KEY=fake-gemini-key\nKLING_ACCESS_KEY=fake-kling-ak\nKLING_SECRET_KEY=fake-kling-sk\nSARVAM_API_KEY=fake-sarvam-key\n')

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { lanSyncPlugin } from './scripts/syncPlugin.mjs'
export default defineConfig({plugins:[react(), lanSyncPlugin()]})

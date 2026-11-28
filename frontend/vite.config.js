import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig } from 'vite'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

// https://vite.dev/config/
export default defineConfig(({ command }) => {
  const mkcertDirectory = join(homedir(), '.vite-plugin-mkcert')
  const keyPath = join(mkcertDirectory, 'dev.pem')
  const certPath = join(mkcertDirectory, 'cert.pem')
  const httpsCredentials = command === 'serve' && existsSync(keyPath) && existsSync(certPath)
    ? { key: readFileSync(keyPath), cert: readFileSync(certPath) }
    : undefined

  return {
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] })
    ],
    server: {
      ...(httpsCredentials ? { https: httpsCredentials } : {}),
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:5000',
          changeOrigin: true
        }
      },
      headers: {
        "Cross-Origin-Opener-Policy": "same-origin-allow-popups"
      }
    }
  }
})

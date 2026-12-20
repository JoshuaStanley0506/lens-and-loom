import { cp } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { build } from 'vite'

const root = fileURLToPath(new URL('.', import.meta.url))
const outDir = resolve(root, 'dist')
const common = { root, base: './', configFile: false, publicDir: false }

await build({ ...common, plugins: [react()], build: { outDir, emptyOutDir: true, target: 'chrome120', modulePreload: false } })

for (const [entry, name] of [
  ['src/background/serviceWorker.ts', 'serviceWorker'],
  ['src/content/interceptor.ts', 'interceptor'],
]) {
  await build({
    ...common,
    build: {
      outDir, emptyOutDir: false, target: 'chrome120', minify: 'esbuild',
      lib: { entry: resolve(root, entry), name, fileName: () => name + '.js', formats: ['iife'] },
    },
  })
}

await cp(resolve(root, 'manifest.json'), resolve(outDir, 'manifest.json'))
await cp(resolve(root, 'icons'), resolve(outDir, 'icons'), { recursive: true })

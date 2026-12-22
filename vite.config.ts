import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig, type Plugin } from 'vite'

/** Runs playground/fakeServer.ts inside the dev server, so everyone connected shares one game. */
const fakeServer: Plugin = {
  name: 'fake-server',
  configureServer(vite) {
    vite.middlewares.use('/fake', async (request, response) => {
      response.setHeader('Content-Type', 'application/json')
      try {
        let body = ''
        for await (const chunk of request) body += chunk
        const { game, call, me, args } = JSON.parse(body)
        const { handle } = await vite.ssrLoadModule('/playground/fakeServer.ts')
        response.end(JSON.stringify(await handle(game, call, me, args)))
      } catch (e) {
        response.statusCode = 400
        response.end(JSON.stringify({ error: (e as Error).message }))
      }
    })
  },
}

export default defineConfig({ plugins: [vue(), tailwindcss(), fakeServer] })

import {defineConfig} from 'vite'

// The landing page is index.html, the game is play.html (served as /play).
export default defineConfig({
  build:{rollupOptions:{input:['index.html','play.html']}}
})

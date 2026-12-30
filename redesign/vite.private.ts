import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import {resolve} from 'node:path'
export default defineConfig({
  plugins:[{name:'external-sonner-css',enforce:'pre',transform(code,id){
    if(id.endsWith('/sonner/dist/index.mjs'))return code.replace(/^__insertCSS\(.*$/m,'')
  }},react(),tailwind()],publicDir:false,resolve:{alias:{'@':resolve('src')}},
  build:{cssCodeSplit:false,assetsInlineLimit:5000000,rollupOptions:{input:resolve('src/private.tsx'),output:{codeSplitting:false,entryFileNames:'ui.js',assetFileNames:'style.css'}}}
})

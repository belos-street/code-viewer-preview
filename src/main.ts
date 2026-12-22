import './assets/main.css'
import 'virtual:uno.css'
import '../packages/core/src/styles/index.css'
import '../packages/core/src/styles/plugin.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'

const app = createApp(App)

app.use(createPinia())

app.mount('#app')

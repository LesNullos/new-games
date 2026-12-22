import { createApp, h } from 'vue'
import SplitTheGPage from '../games/split-the-g/SplitTheGPage.vue'
import { fakeSplitTheG } from './fakeServer'
import './style.css'

createApp({ render: () => h(SplitTheGPage, { api: fakeSplitTheG }) }).mount('#app')

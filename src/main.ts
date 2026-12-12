import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'

// Enable fluid full-width layout only on mobile browsers (e.g., Firefox for Android),
// keeping explicit 380px popup dimensions on all desktop browsers (including touchscreen laptops).
if (typeof navigator !== 'undefined' && /Android|Mobile/i.test(navigator.userAgent)) {
  document.documentElement.classList.add('orvex-mobile')
}

const app = mount(App, {
  target: document.getElementById('app')!,
})

export default app

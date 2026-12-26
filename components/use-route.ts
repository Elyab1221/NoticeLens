'use client'
import { useSyncExternalStore } from 'react'

// Always derive the view from the current URL. History API updates need not
// dispatch hashchange, and a restored tab can retain old React state.
function currentRoute() {
  const hash = window.location.hash
    .slice(1)
    .trim()
    .replace(/^\/+|\/+$/g, '')
  const [first, ...rest] = hash.split('/')
  const page = first.toLowerCase()
  return [page === 'saved' ? 'offline' : page || 'home', ...rest].join('/')
}
function subscribe(refresh: () => void) {
  const navigation = (window as Window & { navigation?: EventTarget }).navigation
  const events = ['hashchange', 'popstate', 'pageshow']
  for (const event of events) window.addEventListener(event, refresh)
  navigation?.addEventListener('currententrychange', refresh)
  return () => {
    for (const event of events) window.removeEventListener(event, refresh)
    navigation?.removeEventListener('currententrychange', refresh)
  }
}
export function useRoute() {
  return useSyncExternalStore(subscribe, currentRoute, () => 'home')
}

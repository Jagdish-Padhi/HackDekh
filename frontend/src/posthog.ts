import posthog from 'posthog-js'

const posthogKey = import.meta.env.VITE_POSTHOG_KEY?.trim()
const posthogHost = import.meta.env.VITE_POSTHOG_HOST?.trim() || 'https://us.i.posthog.com'
export const isPostHogEnabled = Boolean(posthogKey)

if (!posthogKey) {
  console.warn('[PostHog] VITE_POSTHOG_KEY is not configured; analytics disabled.')
} else {
  posthog.init(posthogKey, {
    api_host: posthogHost,
    defaults: '2026-08-30',
    capture_pageview: 'history_change',
    logs: {
      serviceName: 'hackdekh-frontend',
      environment: import.meta.env.MODE,
    },
  })
}

export const posthogLog = posthog.logger

export default posthog

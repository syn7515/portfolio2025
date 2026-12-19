"use client"

import { Analytics, type BeforeSendEvent } from '@vercel/analytics/react'

// Keeps the owner's own devices out of Web Analytics. Home (and office) networks are already
// excluded by a Vercel Firewall rule on /_vercel/insights; this covers a device wherever it is,
// like a phone on cellular. A device opts out by storing `va-disable` (the key Vercel's docs use),
// and since a phone has no console to set it from, opening any page once with `?va-disable=1`
// stores it and `?va-disable=0` clears it. It drops page views and track() events alike.

const KEY = 'va-disable'

function optedOut(): boolean {
  try {
    const param = new URLSearchParams(window.location.search).get(KEY)
    if (param === '0') localStorage.removeItem(KEY)
    else if (param !== null) localStorage.setItem(KEY, '1')
    return localStorage.getItem(KEY) !== null
  } catch {
    // Storage blocked (some private modes): nothing was stored, so the visit counts as usual.
    return false
  }
}

// Module-level so the reference is stable: <Analytics> re-registers beforeSend whenever it changes.
function beforeSend(event: BeforeSendEvent) {
  return optedOut() ? null : event
}

export default function SiteAnalytics() {
  return <Analytics beforeSend={beforeSend} />
}

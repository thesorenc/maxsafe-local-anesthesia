/**
 * Anonymous, aggregate usage counters (GoatCounter).
 *
 * PRIVACY CONTRACT — read before adding an event:
 *   Nothing patient-derived ever leaves the browser. No weight, no age, no
 *   drug identity, no dose, no cartridge count, no free text. Only the fixed
 *   event names enumerated in EVENTS below are ever sent, and each one fires
 *   at most once per page load so a single session cannot be reconstructed
 *   from event volume. GoatCounter itself sets no cookies and stores no IP.
 *
 * The counters exist to answer one question for the technical-note literature:
 * is a free point-of-care LA calculator actually used, and are its
 * multi-agent / pediatric paths the ones that get used?
 */

// Set after registering the site at https://www.goatcounter.com (free,
// non-commercial). Until it is set, every call here is a no-op.
export const GOATCOUNTER_CODE = import.meta.env.VITE_GOATCOUNTER_CODE || '';

export const EVENTS = {
  CALC_STARTED: 'calc-started',       // first cartridge added this session
  CALC_MULTI_AGENT: 'calc-multi-agent', // 2+ distinct agents combined
  MODE_PEDIATRIC: 'mode-pediatric',   // pediatric mode engaged
  WARN_LA: 'warn-la-threshold',       // cumulative LA toxicity crossed 100%
  WARN_EPI: 'warn-epi-threshold',     // epinephrine limit crossed
  PWA_STANDALONE: 'pwa-standalone',   // launched as an installed app
};

const fired = new Set();

/** True when it is appropriate to count anything at all. */
function permitted() {
  if (!GOATCOUNTER_CODE) return false;
  if (typeof window === 'undefined') return false;
  // Never count development or preview hosts.
  const h = window.location.hostname;
  if (h === 'localhost' || h === '127.0.0.1' || h === '') return false;
  // Honour Do Not Track.
  if (window.doNotTrack === '1' || navigator.doNotTrack === '1') return false;
  return true;
}

function enabled() {
  return permitted() && typeof window.goatcounter?.count === 'function';
}

/**
 * Inject the GoatCounter script, but only once and only when counting is
 * permitted. Called from init(); nothing loads for opted-out or local
 * visitors, so no third-party request is made at all in those cases.
 */
function loadCounter() {
  if (!permitted()) return;
  if (document.getElementById('goatcounter-script')) return;
  const s = document.createElement('script');
  s.id = 'goatcounter-script';
  s.async = true;
  s.src = '//gc.zgo.at/count.js';
  s.setAttribute('data-goatcounter', `https://${GOATCOUNTER_CODE}.goatcounter.com/count`);
  s.addEventListener('load', flush);
  document.head.appendChild(s);
}

/**
 * Events recorded before the counter script finished loading. Bounded by the
 * EVENTS allowlist, so this can never grow past a handful of entries.
 */
const pending = [];

function flush() {
  if (!enabled()) return;
  while (pending.length) send(pending.shift());
}

function send(event) {
  try {
    window.goatcounter.count({ path: event, title: event, event: true });
  } catch {
    // Analytics must never break the calculator.
  }
}

/**
 * Record one anonymous event. Silently does nothing if analytics are not
 * configured, the visitor opted out, or the event already fired this session.
 */
export function track(event) {
  if (!Object.values(EVENTS).includes(event)) return; // allowlist only
  if (fired.has(event)) return;
  fired.add(event);
  if (!permitted()) return;
  // Queue until the counter script is ready, then send in order.
  if (!enabled()) { pending.push(event); return; }
  send(event);
}

/**
 * Load the counter (if permitted) and record how the app was launched.
 * Safe to call on every mount; the script is injected at most once.
 */
export function trackLaunchMode() {
  if (typeof window === 'undefined') return;
  loadCounter();
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  if (standalone) track(EVENTS.PWA_STANDALONE);
}

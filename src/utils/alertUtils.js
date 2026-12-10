let audioContext = null

export function formatClock(timestamp) {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function createEvent(partial) {
  return {
    id: crypto.randomUUID(),
    timestamp: Date.now(),
    ...partial,
  }
}

/** Short Web Audio beep. Reuses one AudioContext so repeated alerts stay reliable. */
export function playAlertTone(level = 'alert') {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return
  if (!audioContext) audioContext = new AudioContextClass()
  if (audioContext.state === 'suspended') {
    audioContext.resume().catch(() => {})
  }
  const now = audioContext.currentTime
  const oscillator = audioContext.createOscillator()
  const gain = audioContext.createGain()
  oscillator.type = 'sine'
  oscillator.connect(gain)
  gain.connect(audioContext.destination)
  const peak = level === 'alert' ? 0.07 : 0.045
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(peak, now + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + (level === 'alert' ? 0.55 : 0.28))
  if (level === 'alert') {
    oscillator.frequency.setValueAtTime(880, now)
    oscillator.frequency.setValueAtTime(660, now + 0.16)
    oscillator.frequency.setValueAtTime(880, now + 0.32)
  } else {
    oscillator.frequency.setValueAtTime(520, now)
  }
  oscillator.start(now)
  oscillator.stop(now + 0.6)
}

let repeatTimer = null
const activeNodes = []

export function stopAlarm() {
  if (repeatTimer) clearInterval(repeatTimer)
  repeatTimer = null
  while (activeNodes.length) {
    const node = activeNodes.pop()
    try {
      node.stop()
    } catch {
      // The oscillator may already have stopped.
    }
  }
}

function pulse(priority) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return
  if (!audioContext) audioContext = new AudioContextClass()
  if (audioContext.state === 'suspended') audioContext.resume().catch(() => {})
  const now = audioContext.currentTime
  const oscillator = audioContext.createOscillator()
  const gain = audioContext.createGain()
  oscillator.type = priority === 'critical' ? 'square' : 'sine'
  oscillator.connect(gain)
  gain.connect(audioContext.destination)
  const peak = priority === 'critical' ? 0.18 : priority === 'high' ? 0.09 : 0.045
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(peak, now + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + (priority === 'critical' ? 0.28 : 0.2))
  oscillator.frequency.setValueAtTime(priority === 'critical' ? 740 : 520, now)
  if (priority === 'critical') oscillator.frequency.setValueAtTime(520, now + 0.12)
  oscillator.start(now)
  oscillator.stop(now + 0.34)
  activeNodes.push(oscillator)
}

/** Critical repeats until stopAlarm or acknowledge. High repeats until the next alarm or stop. */
export function startAlarm(priority = 'normal') {
  stopAlarm()
  if (typeof window === 'undefined') return
  pulse(priority)
  if (priority === 'critical') repeatTimer = setInterval(() => pulse('critical'), 700)
  else if (priority === 'high') repeatTimer = setInterval(() => pulse('high'), 1400)
}

export function trackingLostMessage(lostAt, lastSeenAt) {
  const lostLabel = formatClock(lostAt || Date.now())
  const seenLabel = lastSeenAt ? formatClock(lastSeenAt) : ''
  if (!seenLabel || seenLabel === lostLabel) return `BABY TRACKING LOST at ${lostLabel}.`
  return `BABY TRACKING LOST at ${lostLabel}. Last seen at ${seenLabel}.`
}

export function cameraDisconnectEvent() {
  return {
    type: 'camera',
    level: 'warning',
    priority: 'high',
    message: 'Camera disconnected.',
  }
}

export function notificationSupport() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return Notification.permission
}

export async function requestNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'granted') return 'granted'
  if (Notification.permission === 'denied') return 'denied'
  try {
    return await Notification.requestPermission()
  } catch {
    return 'denied'
  }
}

export function showBrowserNotification(title, body, tag) {
  if (typeof window === 'undefined' || !('Notification' in window)) return
  if (Notification.permission !== 'granted') return
  try {
    new Notification(title, { body, tag })
  } catch {
    // Some browsers only allow notifications from a service worker. The in-app banner still shows.
  }
}

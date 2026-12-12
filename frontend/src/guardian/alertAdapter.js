import { apiRequest } from '../lib/api';

/**
 * SafeRoute AI Guardian Alert Adapter
 * --------------------------------------------------------------------------
 * Dispatches emergency check-in alerts & all-clear messages to trusted contacts
 * via the SafeRoute backend (`/api/guardian/dispatch`), which sends real SMS
 * through Twilio or Fast2SMS when configured and otherwise records a dispatch log.
 */

export async function sendAlert({
  userName,
  destination,
  reason = 'missed check-in',
  lastLocation,
  trail = [],
  contacts = [],
  trackingUrl,
  type = 'ALERT', // 'ALERT' | 'ALL_CLEAR'
}) {
  const recentTrail = trail.slice(-10);
  const destinationLabel =
    destination?.name || destination?.display_name || 'Unspecified destination';

  try {
    return await apiRequest('/guardian/dispatch', {
      method: 'POST',
      body: JSON.stringify({
        userName: userName || 'SafeRoute Traveler',
        destination: destinationLabel,
        reason,
        type,
        lastLocation: lastLocation ? { lat: lastLocation.lat, lng: lastLocation.lng } : null,
        trail: recentTrail,
        trackingUrl,
        contacts: contacts.map((c) => ({
          id: c.id ? String(c.id) : undefined,
          name: c.name,
          phone: c.phone || null,
          email: c.email || null,
        })),
      }),
    });
  } catch {
    // Offline/backend-unreachable fallback so UI never stalls
    const timestamp = new Date().toISOString();
    const mapsLink = lastLocation
      ? `https://www.google.com/maps?q=${lastLocation.lat},${lastLocation.lng}`
      : null;

    const message =
      type === 'ALL_CLEAR'
        ? `ALL CLEAR from ${userName || 'SafeRoute Traveler'}: I have checked in safely.`
        : type === 'ARRIVED'
        ? `SAFE ARRIVAL: ${userName || 'SafeRoute Traveler'} has reached their final destination (${destinationLabel}).${mapsLink ? ` Map: ${mapsLink}` : ''}`
        : [
            `URGENT GUARDIAN ALERT (${reason}) for ${userName || 'SafeRoute Traveler'}`,
            `Destination: ${destinationLabel}`,
            lastLocation
              ? `Last GPS: ${lastLocation.lat.toFixed(5)}, ${lastLocation.lng.toFixed(5)}`
              : 'Last GPS: Unavailable',
            mapsLink ? `Map: ${mapsLink}` : null,
            trackingUrl ? `Live Link: ${trackingUrl}` : null,
            `Trail points: ${recentTrail.length}`,
          ]
            .filter(Boolean)
            .join(' | ');

    const targetContacts =
      contacts.length > 0
        ? contacts
        : [{ id: 'self-fallback', name: 'Emergency Relative', phone: 'No phone provided' }];

    return {
      dispatchedCount: targetContacts.length,
      simulated: true,
      logs: targetContacts.map((contact) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        status: 'SIMULATED_SMS_SENT',
        provider: 'offline_fallback',
        recipientName: contact.name,
        recipientPhone: contact.phone || contact.email || 'No phone provided',
        timestamp,
        message,
        payload: {
          userName: userName || 'SafeRoute Traveler',
          destination: destinationLabel,
          reason,
          lastLocation,
          mapsLink,
          trackingUrl,
          trail: recentTrail,
        },
      })),
    };
  }
}

export function playGuardianChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [587.33, 880, 587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.22);
      gain.gain.setValueAtTime(0.001, now + idx * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.22 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.22 + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.22);
      osc.stop(now + idx * 0.22 + 0.21);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1100);
  } catch {
    // Autoplay or audio blocked
  }
}

export function triggerGuardianNotification(title, body) {
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  } catch {
    // Notification API unavailable
  }
}

export function vibrateGuardian(pattern = [250, 120, 250, 120, 400]) {
  try {
    const canVibrate = !navigator.userActivation || navigator.userActivation.hasBeenActive;
    if (navigator.vibrate && canVibrate) navigator.vibrate(pattern);
  } catch {
    // Vibration unavailable
  }
}

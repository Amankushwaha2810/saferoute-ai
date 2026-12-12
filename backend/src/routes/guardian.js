import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { env } from '../config/env.js';
import { optionalAuth } from '../middleware/auth.js';

const router = express.Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ALERT_LOG_PATH = process.env.VERCEL
  ? '/tmp/guardian_alerts.jsonl'
  : path.resolve(__dirname, '../../data/guardian_alerts.jsonl');

const dispatchSchema = z.object({
  userName: z.string().trim().max(120).optional().default('SafeRoute Traveler'),
  destination: z.string().trim().max(250).optional().default('Unspecified destination'),
  reason: z.string().trim().max(180).optional().default('missed check-in'),
  type: z.enum(['ALERT', 'ALL_CLEAR', 'ARRIVED']).optional().default('ALERT'),
  lastLocation: z
    .object({
      lat: z.number(),
      lng: z.number(),
    })
    .nullable()
    .optional(),
  trail: z
    .array(
      z.object({
        lat: z.number(),
        lng: z.number(),
        timestamp: z.string().optional(),
      })
    )
    .optional()
    .default([]),
  trackingUrl: z.string().optional().nullable(),
  contacts: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string(),
        phone: z.string().optional().nullable(),
        email: z.string().optional().nullable(),
      })
    )
    .optional()
    .default([]),
});

async function sendViaTwilio(toPhone, body) {
  const url = `https://api.twilio.com/2010-04-01/Accounts/${env.twilioAccountSid}/Messages.json`;
  const auth = Buffer.from(`${env.twilioAccountSid}:${env.twilioAuthToken}`).toString('base64');
  const params = new URLSearchParams({
    To: toPhone,
    From: env.twilioFromNumber,
    Body: body,
  });
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
    signal: AbortSignal.timeout(8000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || `Twilio HTTP ${res.status}`);
  return { provider: 'twilio', sid: json.sid };
}

async function sendViaFast2Sms(toPhone, body) {
  const digits = toPhone.replace(/\D/g, '').slice(-10);
  const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
    method: 'POST',
    headers: {
      authorization: env.fast2SmsApiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      route: 'q',
      message: body,
      language: 'english',
      numbers: digits,
    }),
    signal: AbortSignal.timeout(8000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.return === false) {
    throw new Error(json.message || `Fast2SMS HTTP ${res.status}`);
  }
  return { provider: 'fast2sms', requestId: json.request_id };
}

router.post('/dispatch', optionalAuth, async (req, res, next) => {
  try {
    const input = dispatchSchema.parse(req.body);
    const timestamp = new Date().toISOString();
    const recentTrail = input.trail.slice(-10);
    const mapsLink = input.lastLocation
      ? `https://www.google.com/maps?q=${input.lastLocation.lat},${input.lastLocation.lng}`
      : null;

    const message =
      input.type === 'ALL_CLEAR'
        ? `ALL CLEAR from ${input.userName}: I have checked in safely. Guardian Mode stopped (${new Date(timestamp).toLocaleTimeString()}).`
        : input.type === 'ARRIVED'
        ? `SAFE ARRIVAL: ${input.userName} has reached their final destination (${input.destination}) at ${new Date(timestamp).toLocaleTimeString()}.${mapsLink ? ` Map: ${mapsLink}` : ''}`
        : [
            `URGENT GUARDIAN ALERT (${input.reason}) for ${input.userName}`,
            `Destination: ${input.destination}`,
            input.lastLocation
              ? `Last GPS: ${input.lastLocation.lat.toFixed(5)}, ${input.lastLocation.lng.toFixed(5)}`
              : 'Last GPS: Unavailable',
            mapsLink ? `Map: ${mapsLink}` : null,
            input.trackingUrl ? `Live Link: ${input.trackingUrl}` : null,
            `Trail points: ${recentTrail.length}`,
          ]
            .filter(Boolean)
            .join(' | ');

    const targets =
      input.contacts.length > 0
        ? input.contacts
        : [{ id: 'fallback', name: 'Emergency Relative', phone: '' }];

    const hasTwilio = Boolean(env.twilioAccountSid && env.twilioAuthToken && env.twilioFromNumber);
    const hasFast2Sms = Boolean(env.fast2SmsApiKey);

    const logs = [];
    for (const contact of targets) {
      const phone = (contact.phone || '').trim();
      let status = 'SIMULATED_SMS_SENT';
      let provider = 'simulated_log';
      let errorDetail = null;

      if (phone && hasTwilio) {
        try {
          await sendViaTwilio(phone, message);
          status = 'SMS_SENT';
          provider = 'twilio';
        } catch (err) {
          status = 'SMS_FAILED_FALLBACK';
          errorDetail = err.message;
        }
      } else if (phone && hasFast2Sms) {
        try {
          await sendViaFast2Sms(phone, message);
          status = 'SMS_SENT';
          provider = 'fast2sms';
        } catch (err) {
          status = 'SMS_FAILED_FALLBACK';
          errorDetail = err.message;
        }
      }

      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type: input.type,
        status,
        provider,
        errorDetail,
        recipientName: contact.name,
        recipientPhone: phone || contact.email || 'No phone number provided',
        timestamp,
        message,
        payload: {
          userName: input.userName,
          destination: input.destination,
          reason: input.reason,
          lastLocation: input.lastLocation,
          mapsLink,
          trackingUrl: input.trackingUrl,
          trail: recentTrail,
        },
      };
      logs.push(entry);
    }

    await fs.mkdir(path.dirname(ALERT_LOG_PATH), { recursive: true });
    await fs.appendFile(
      ALERT_LOG_PATH,
      logs.map((l) => JSON.stringify(l)).join('\n') + '\n',
      'utf8'
    );

    res.json({
      dispatchedCount: logs.length,
      simulated: !hasTwilio && !hasFast2Sms,
      logs,
    });
  } catch (err) {
    next(err);
  }
});

export default router;

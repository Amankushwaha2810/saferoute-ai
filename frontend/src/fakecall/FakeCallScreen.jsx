import { useState } from 'react';
import {
  Grid,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FAKECALL_PHASE, useFakeCall } from './FakeCallContext';

function getInitials(name) {
  const parts = String(name || 'P').trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

function formatCallDuration(totalSec) {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function FakeCallScreen() {
  const {
    config,
    phase,
    callSeconds,
    voiceActive,
    acceptCall,
    declineOrEndCall,
    toggleVoiceScript,
  } = useFakeCall();

  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [keypadOpen, setKeypadOpen] = useState(false);

  if (
    phase !== FAKECALL_PHASE.RINGING &&
    phase !== FAKECALL_PHASE.IN_CALL &&
    phase !== FAKECALL_PHASE.MISSED
  ) {
    return null;
  }

  const callerName = config.callerName?.trim() || 'Papa';
  const initials = getInitials(callerName);

  // Full-screen native-looking phone call UI with ZERO app branding
  return (
    <div className="fixed inset-0 z-[2000] flex flex-col justify-between bg-gradient-to-b from-slate-950 via-slate-900 to-black px-6 py-12 text-white">
      {/* Top Caller Info */}
      <div className="mt-8 flex flex-col items-center text-center">
        <div className="relative flex h-28 w-28 items-center justify-center">
          {phase === FAKECALL_PHASE.RINGING && (
            <>
              <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/20" />
              <span className="absolute -inset-3 animate-pulse rounded-full border border-white/10" />
            </>
          )}
          <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-slate-700 to-slate-800 text-3xl font-semibold tracking-wide text-white shadow-2xl">
            {initials}
          </div>
        </div>

        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-white">{callerName}</h1>
        <p className="mt-1.5 text-sm text-slate-400">
          {phase === FAKECALL_PHASE.RINGING
            ? 'mobile'
            : phase === FAKECALL_PHASE.MISSED
            ? 'Missed call'
            : formatCallDuration(callSeconds)}
        </p>
      </div>

      {/* Middle Controls (In-Call Only) */}
      {phase === FAKECALL_PHASE.IN_CALL && (
        <div className="mx-auto w-full max-w-xs space-y-5">
          {keypadOpen ? (
            <div className="grid grid-cols-3 gap-3 text-center">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((k) => (
                <button
                  key={k}
                  type="button"
                  className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-xl font-medium active:bg-white/25"
                >
                  {k}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-4 text-center">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="flex flex-col items-center gap-2"
              >
                <span
                  className={`flex h-14 w-14 items-center justify-center rounded-full transition ${
                    muted ? 'bg-white text-slate-950' : 'bg-white/10 text-white'
                  }`}
                >
                  {muted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
                </span>
                <span className="text-xs text-slate-300">Mute</span>
              </button>

              <button
                type="button"
                onClick={() => setKeypadOpen(true)}
                className="flex flex-col items-center gap-2"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-white">
                  <Grid className="h-6 w-6" />
                </span>
                <span className="text-xs text-slate-300">Keypad</span>
              </button>

              <button
                type="button"
                onClick={() => setSpeaker((s) => !s)}
                className="flex flex-col items-center gap-2"
              >
                <span
                  className={`flex h-14 w-14 items-center justify-center rounded-full transition ${
                    speaker ? 'bg-white text-slate-950' : 'bg-white/10 text-white'
                  }`}
                >
                  {speaker ? <Volume2 className="h-6 w-6" /> : <VolumeX className="h-6 w-6" />}
                </span>
                <span className="text-xs text-slate-300">Speaker</span>
              </button>
            </div>
          )}

          {keypadOpen && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setKeypadOpen(false)}
                className="text-xs font-medium text-slate-300 hover:text-white"
              >
                Hide Keypad
              </button>
            </div>
          )}

          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={toggleVoiceScript}
              className={`rounded-full border px-4 py-2 text-xs font-medium transition ${
                voiceActive
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/15 bg-white/10 text-slate-200 hover:bg-white/15'
              }`}
            >
              {voiceActive ? 'Stop voice' : 'Play voice'}
            </button>
          </div>
        </div>
      )}

      {/* Bottom Action Buttons */}
      <div className="mb-8 flex items-center justify-center gap-14">
        {phase === FAKECALL_PHASE.RINGING && (
          <>
            <button
              type="button"
              onClick={declineOrEndCall}
              className="flex flex-col items-center gap-2"
            >
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white shadow-xl transition hover:bg-red-500 active:scale-95">
                <PhoneOff className="h-7 w-7" />
              </span>
              <span className="text-xs text-slate-300">Decline</span>
            </button>

            <button
              type="button"
              onClick={acceptCall}
              className="flex flex-col items-center gap-2"
            >
              <span className="flex h-16 w-16 animate-pulse items-center justify-center rounded-full bg-emerald-500 text-white shadow-xl transition hover:bg-emerald-400 active:scale-95">
                <Phone className="h-7 w-7" />
              </span>
              <span className="text-xs text-slate-300">Accept</span>
            </button>
          </>
        )}

        {phase === FAKECALL_PHASE.IN_CALL && (
          <button
            type="button"
            onClick={declineOrEndCall}
            className="flex flex-col items-center gap-2"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white shadow-xl transition hover:bg-red-500 active:scale-95">
              <PhoneOff className="h-7 w-7" />
            </span>
            <span className="text-xs text-slate-300">End</span>
          </button>
        )}

        {phase === FAKECALL_PHASE.MISSED && (
          <button
            type="button"
            onClick={declineOrEndCall}
            className="rounded-full bg-white/15 px-8 py-3 text-sm font-semibold text-white hover:bg-white/25"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}

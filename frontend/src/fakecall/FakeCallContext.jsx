import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  CALLER_PROFILES,
  VOICE_SCRIPTS,
  inferGenderForCaller,
  loadFakeCallConfig,
  saveFakeCallConfig,
} from './fakeCallConfig';
import {
  primeAudioContext,
  speakScript,
  startRingLoop,
  stopRingLoop,
  stopSpeech,
} from './fakeCallAudio';

export const FAKECALL_PHASE = {
  IDLE: 'IDLE',
  SCHEDULED: 'SCHEDULED',
  RINGING: 'RINGING',
  IN_CALL: 'IN_CALL',
  MISSED: 'MISSED',
};

const FakeCallContext = createContext(null);

export function FakeCallProvider({ children }) {
  const [config, setConfig] = useState(() => loadFakeCallConfig());
  const [modalOpen, setModalOpen] = useState(false);
  const [phase, setPhase] = useState(FAKECALL_PHASE.IDLE);
  const [scheduledTargetMs, setScheduledTargetMs] = useState(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [callSeconds, setCallSeconds] = useState(0);
  const [voiceActive, setVoiceActive] = useState(false);

  const ringTimeoutRef = useRef(null);
  const autoVoiceTimeoutRef = useRef(null);
  const configRef = useRef(config);
  configRef.current = config;

  // Warm up speechSynthesis voices list early
  useEffect(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
  }, []);

  useEffect(() => {
    saveFakeCallConfig(config);
  }, [config]);

  const updateConfig = useCallback((partial) => {
    setConfig((prev) => {
      const next = { ...prev, ...partial };
      if (partial.scriptPreset && VOICE_SCRIPTS[partial.scriptPreset] && partial.customScript === undefined) {
        next.customScript = VOICE_SCRIPTS[partial.scriptPreset];
      }
      return next;
    });
  }, []);

  const selectCallerPreset = useCallback((presetName) => {
    const profile = CALLER_PROFILES[presetName];
    if (!profile) {
      updateConfig({ callerName: presetName });
      return;
    }
    updateConfig({
      callerName: profile.name,
      voiceGender: profile.gender,
      scriptPreset: profile.scriptPreset,
      customScript: profile.script,
    });
  }, [updateConfig]);

  const beginRinging = useCallback(() => {
    setScheduledTargetMs(null);
    setRemainingSec(0);
    setModalOpen(false);
    setPhase(FAKECALL_PHASE.RINGING);
    startRingLoop(configRef.current.ringtone);

    if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
    ringTimeoutRef.current = setTimeout(() => {
      stopRingLoop();
      setPhase((cur) => (cur === FAKECALL_PHASE.RINGING ? FAKECALL_PHASE.MISSED : cur));
    }, 40_000);
  }, []);

  const triggerFakeCall = useCallback(
    (delaySeconds = 0) => {
      primeAudioContext();
      if (delaySeconds <= 0) {
        beginRinging();
        return;
      }
      const target = Date.now() + delaySeconds * 1000;
      setScheduledTargetMs(target);
      setRemainingSec(delaySeconds);
      setPhase(FAKECALL_PHASE.SCHEDULED);
      setModalOpen(false);
    },
    [beginRinging]
  );

  const cancelScheduled = useCallback(() => {
    setScheduledTargetMs(null);
    setRemainingSec(0);
    setPhase(FAKECALL_PHASE.IDLE);
  }, []);

  const playConfiguredVoice = useCallback(() => {
    const cfg = configRef.current;
    const text =
      cfg.customScript ||
      VOICE_SCRIPTS[cfg.scriptPreset] ||
      CALLER_PROFILES.Papa.script;
    const gender = inferGenderForCaller(cfg.callerName, cfg.voiceGender);
    setVoiceActive(true);
    const ok = speakScript(text, () => setVoiceActive(false), { gender });
    if (!ok) setVoiceActive(false);
  }, []);

  const acceptCall = useCallback(() => {
    if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
    if (autoVoiceTimeoutRef.current) clearTimeout(autoVoiceTimeoutRef.current);
    stopRingLoop();
    setCallSeconds(0);
    setVoiceActive(false);
    setPhase(FAKECALL_PHASE.IN_CALL);

    if (configRef.current.autoPlayVoiceOnAccept !== false) {
      autoVoiceTimeoutRef.current = setTimeout(() => {
        playConfiguredVoice();
      }, 450);
    }
  }, [playConfiguredVoice]);

  const declineOrEndCall = useCallback(() => {
    if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
    if (autoVoiceTimeoutRef.current) clearTimeout(autoVoiceTimeoutRef.current);
    stopRingLoop();
    stopSpeech();
    setVoiceActive(false);
    setCallSeconds(0);
    setPhase(FAKECALL_PHASE.IDLE);
  }, []);

  const toggleVoiceScript = useCallback(() => {
    if (voiceActive) {
      stopSpeech();
      setVoiceActive(false);
      return;
    }
    playConfiguredVoice();
  }, [voiceActive, playConfiguredVoice]);

  useEffect(() => {
    if (phase !== FAKECALL_PHASE.SCHEDULED || !scheduledTargetMs) return;
    const id = setInterval(() => {
      const rem = Math.ceil((scheduledTargetMs - Date.now()) / 1000);
      if (rem <= 0) {
        clearInterval(id);
        beginRinging();
      } else {
        setRemainingSec(rem);
      }
    }, 250);
    return () => clearInterval(id);
  }, [phase, scheduledTargetMs, beginRinging]);

  useEffect(() => {
    if (phase !== FAKECALL_PHASE.IN_CALL) return;
    const id = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    function handleKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        triggerFakeCall(0);
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [triggerFakeCall]);

  useEffect(() => {
    return () => {
      if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
      if (autoVoiceTimeoutRef.current) clearTimeout(autoVoiceTimeoutRef.current);
      stopRingLoop();
      stopSpeech();
    };
  }, []);

  return (
    <FakeCallContext.Provider
      value={{
        config,
        updateConfig,
        selectCallerPreset,
        modalOpen,
        setModalOpen,
        phase,
        remainingSec,
        callSeconds,
        voiceActive,
        triggerFakeCall,
        cancelScheduled,
        acceptCall,
        declineOrEndCall,
        toggleVoiceScript,
      }}
    >
      {children}
    </FakeCallContext.Provider>
  );
}

export function useFakeCall() {
  const ctx = useContext(FakeCallContext);
  if (!ctx) throw new Error('useFakeCall must be used within FakeCallProvider');
  return ctx;
}

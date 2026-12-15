import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { resolveSpeechLocale } from "../services/voice/transcriptionProvider";

/**
 * Reusable React Text-to-Speech (TTS) hook powered by `window.speechSynthesis`.
 * Supports voice enumeration/selection, configurable playback rate, replay,
 * stop controls, completion callbacks, and strict unmount cleanup.
 */
export const useSpeechSynthesis = ({
  language = "English",
  initialRate = 1.0,
  startupTimeoutMs = 2500,
} = {}) => {
  const synth = useMemo(
    () =>
      typeof window !== "undefined" && "speechSynthesis" in window
        ? window.speechSynthesis
        : null,
    []
  );

  const UtteranceCtor =
    typeof window !== "undefined" ? window.SpeechSynthesisUtterance || null : null;

  const isSupported = Boolean(synth && UtteranceCtor);

  const [voices, setVoices] = useState([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState("");
  const [rate, setRate] = useState(initialRate);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState(null);

  const lastSpokenRef = useRef({ text: "", options: {} });
  const mountedRef = useRef(true);
  const utteranceRef = useRef(null);
  const startupTimerRef = useRef(null);

  const clearStartupTimer = useCallback(() => {
    if (startupTimerRef.current !== null) {
      clearTimeout(startupTimerRef.current);
      startupTimerRef.current = null;
    }
  }, []);

  const targetLocale = useMemo(() => resolveSpeechLocale(language), [language]);

  useEffect(() => {
    if (!isSupported) return undefined;

    const loadVoices = () => {
      try {
        const list = synth.getVoices?.() || [];
        if (!mountedRef.current) return;
        setVoices(list);
        if (list.length > 0 && !selectedVoiceURI) {
          const langPrefix = targetLocale.split("-")[0].toLowerCase();
          const preferred =
            list.find((v) => v.lang?.toLowerCase() === targetLocale.toLowerCase()) ||
            list.find((v) => v.lang?.toLowerCase().startsWith(langPrefix)) ||
            list[0];
          if (preferred?.voiceURI) {
            setSelectedVoiceURI(preferred.voiceURI);
          }
        }
      } catch {
        // ignore getVoices exceptions on restricted browsers
      }
    };

    loadVoices();
    if ("onvoiceschanged" in synth) {
      synth.addEventListener?.("voiceschanged", loadVoices);
    }

    return () => {
      if ("onvoiceschanged" in synth) {
        synth.removeEventListener?.("voiceschanged", loadVoices);
      }
    };
  }, [isSupported, synth, targetLocale, selectedVoiceURI]);

  const stop = useCallback(() => {
    clearStartupTimer();
    if (synth) {
      try {
        synth.cancel();
      } catch {
        // ignore cancel failure
      }
    }
    utteranceRef.current = null;
    if (mountedRef.current) {
      setIsSpeaking(false);
    }
  }, [synth, clearStartupTimer]);

  const speak = useCallback(
    (text, { onStart, onEnd, onError } = {}) => {
      const clean = String(text || "").trim();
      if (!clean) {
        if (typeof onEnd === "function") onEnd();
        return false;
      }

      lastSpokenRef.current = { text: clean, options: { onStart, onEnd, onError } };
      setError(null);

      if (!isSupported) {
        const errObj = {
          code: "TTS_UNSUPPORTED",
          message: "Text-to-speech is unavailable in this browser. Read the question on screen.",
        };
        setError(errObj);
        if (typeof onError === "function") onError(errObj);
        return false;
      }

      try {
        synth.cancel();

        const utterance = new UtteranceCtor(clean);
        utterance.lang = targetLocale;
        utterance.rate = Math.max(0.75, Math.min(1.5, Number(rate) || 1.0));

        const chosenVoice = voices.find((v) => v.voiceURI === selectedVoiceURI);
        if (chosenVoice) {
          utterance.voice = chosenVoice;
        }

        utterance.onstart = () => {
          clearStartupTimer();
          if (!mountedRef.current) return;
          setIsSpeaking(true);
          if (typeof onStart === "function") onStart();
        };

        utterance.onend = () => {
          clearStartupTimer();
          utteranceRef.current = null;
          if (!mountedRef.current) return;
          setIsSpeaking(false);
          if (typeof onEnd === "function") onEnd();
        };

        utterance.onerror = (event) => {
          clearStartupTimer();
          utteranceRef.current = null;
          if (!mountedRef.current) return;
          setIsSpeaking(false);
          // Browsers emit 'interrupted' or 'canceled' when stop() cancels playback intentionally
          const errType = String(event?.error || "");
          if (errType === "interrupted" || errType === "canceled") {
            if (typeof onEnd === "function") onEnd();
            return;
          }
          const errObj = {
            code: "TTS_FAILED",
            message: "Unable to play spoken audio for this question. You can read the question text directly.",
          };
          setError(errObj);
          if (typeof onError === "function") onError(errObj);
        };

        utteranceRef.current = utterance;
        clearStartupTimer();
        if (startupTimeoutMs > 0) {
          startupTimerRef.current = setTimeout(() => {
            startupTimerRef.current = null;
            if (!mountedRef.current || utteranceRef.current !== utterance) return;
            // Only recover when browser speechSynthesis silently dropped/stalled without speaking
            if (!synth.speaking) {
              try {
                synth.cancel();
              } catch {
                // ignore
              }
              utteranceRef.current = null;
              setIsSpeaking(false);
              const errObj = {
                code: "TTS_SILENT_TIMEOUT",
                message: "Audio playback did not start in this browser. Read the question on screen.",
              };
              setError(errObj);
              if (typeof onError === "function") onError(errObj);
            }
          }, startupTimeoutMs);
        }
        synth.speak(utterance);
        return true;
      } catch {
        setIsSpeaking(false);
        const errObj = {
          code: "TTS_FAILED",
          message: "Speech synthesis failed. You can read the question on screen.",
        };
        setError(errObj);
        if (typeof onError === "function") onError(errObj);
        return false;
      }
    },
    [isSupported, synth, UtteranceCtor, targetLocale, rate, voices, selectedVoiceURI, clearStartupTimer, startupTimeoutMs]
  );

  const replay = useCallback(() => {
    if (!lastSpokenRef.current.text) return false;
    return speak(lastSpokenRef.current.text, lastSpokenRef.current.options);
  }, [speak]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearStartupTimer();
      if (synth) {
        try {
          synth.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [synth, clearStartupTimer]);

  return {
    isSupported,
    isSpeaking,
    voices,
    selectedVoiceURI,
    setSelectedVoiceURI,
    rate,
    setRate,
    error,
    setError,
    speak,
    replay,
    stop,
  };
};

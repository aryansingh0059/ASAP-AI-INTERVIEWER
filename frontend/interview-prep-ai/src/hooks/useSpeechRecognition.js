import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BROWSER_SPEECH_PRIVACY_NOTICE,
  createTranscriptionProvider,
  normalizeRecognitionError,
} from "../services/voice/transcriptionProvider";

/**
 * Reusable React Speech-to-Text hook built atop the replaceable
 * `transcriptionProvider` interface, with real Web Audio RMS metering and
 * automatic microphone resource cleanup.
 */
export const useSpeechRecognition = ({
  language = "English",
  providerKind = "browser",
  providerInstance = null,
} = {}) => {
  const provider = useMemo(
    () => providerInstance || createTranscriptionProvider(providerKind),
    [providerInstance, providerKind]
  );

  const isSupported = useMemo(() => Boolean(provider?.isSupported?.()), [provider]);
  const privacyNotice = useMemo(
    () => provider?.getPrivacyNotice?.() || BROWSER_SPEECH_PRIVACY_NOTICE,
    [provider]
  );

  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [permissionState, setPermissionState] = useState(() =>
    isSupported ? "prompt" : "unsupported"
  );
  const [interimTranscript, setInterimTranscript] = useState("");
  const [finalTranscript, setFinalTranscript] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState(null);

  const mediaStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const rafIdRef = useRef(null);
  const mountedRef = useRef(true);
  const isStartingRef = useRef(false);

  const cleanupAudioMeter = useCallback(() => {
    if (rafIdRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    if (mediaStreamRef.current) {
      try {
        for (const track of mediaStreamRef.current.getTracks()) {
          track.stop();
        }
      } catch {
        // ignore cleanup failure
      }
      mediaStreamRef.current = null;
    }

    if (audioCtxRef.current) {
      try {
        if (audioCtxRef.current.state !== "closed") {
          audioCtxRef.current.close().catch(() => {});
        }
      } catch {
        // ignore close failure
      }
      audioCtxRef.current = null;
    }

    if (mountedRef.current) {
      setAudioLevel(0);
    }
  }, []);

  const startAudioMeter = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      return { ok: true, skippedMeter: true };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (!mountedRef.current) {
        for (const track of stream.getTracks()) track.stop();
        return { ok: false, aborted: true };
      }

      mediaStreamRef.current = stream;
      setPermissionState("granted");

      const AudioCtx =
        typeof window !== "undefined"
          ? window.AudioContext || window.webkitAudioContext
          : null;

      if (AudioCtx && typeof requestAnimationFrame === "function") {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!mountedRef.current || !audioCtxRef.current) return;
          analyser.getByteTimeDomainData(dataArray);
          let sumSquares = 0;
          for (let i = 0; i < dataArray.length; i += 1) {
            const normalized = (dataArray[i] - 128) / 128;
            sumSquares += normalized * normalized;
          }
          const rms = Math.sqrt(sumSquares / dataArray.length);
          const scaled = Math.min(100, Math.round(rms * 280));
          setAudioLevel(scaled);
          rafIdRef.current = requestAnimationFrame(tick);
        };
        rafIdRef.current = requestAnimationFrame(tick);
      }

      return { ok: true };
    } catch (err) {
      const name = String(err?.name || "").toLowerCase();
      if (name === "notallowederror" || name === "permissiondeniederror") {
        setPermissionState("denied");
        const norm = normalizeRecognitionError("not-allowed");
        setError(norm);
        return { ok: false, error: norm };
      }
      if (name === "notfounderror" || name === "devicesnotfounderror") {
        const norm = normalizeRecognitionError("audio-capture");
        setError(norm);
        return { ok: false, error: norm };
      }
      // If only AudioContext failed or device probe isn't fatal, allow SpeechRecognition to decide
      return { ok: true, skippedMeter: true };
    }
  }, []);

  const stopListening = useCallback(() => {
    provider.stop();
    cleanupAudioMeter();
    if (mountedRef.current) {
      setIsListening(false);
      setIsTranscribing(false);
      setInterimTranscript("");
    }
  }, [provider, cleanupAudioMeter]);

  const abortListening = useCallback(() => {
    provider.abort();
    cleanupAudioMeter();
    if (mountedRef.current) {
      setIsListening(false);
      setIsTranscribing(false);
      setInterimTranscript("");
    }
  }, [provider, cleanupAudioMeter]);

  const startListening = useCallback(
    async ({ languageOverride = null } = {}) => {
      if (!isSupported) {
        const unsupported = {
          code: "NOT_SUPPORTED",
          message:
            "Speech recognition is not supported in this browser. Switch to Text Mode to type your answer.",
        };
        setPermissionState("unsupported");
        setError(unsupported);
        return false;
      }

      if (isListening || isStartingRef.current) {
        return false;
      }

      isStartingRef.current = true;
      setError(null);
      setInterimTranscript("");

      try {
        const meterResult = await startAudioMeter();
        if (!meterResult.ok) {
          return false;
        }

        const started = provider.start({
          language: languageOverride || language,
          interimResults: true,
          continuous: true,
          onStart: () => {
            if (!mountedRef.current) return;
            setPermissionState("granted");
            setIsListening(true);
          },
          onInterim: (interim) => {
            if (!mountedRef.current) return;
            setIsTranscribing(Boolean(interim));
            setInterimTranscript(interim);
          },
          onFinal: (finalChunk) => {
            if (!mountedRef.current || !finalChunk) return;
            setIsTranscribing(false);
            setInterimTranscript("");
            setFinalTranscript((prev) =>
              prev ? `${prev.trim()} ${finalChunk}`.trim() : finalChunk
            );
          },
          onError: (normErr) => {
            if (!mountedRef.current) return;
            if (normErr?.code === "PERMISSION_DENIED") {
              setPermissionState("denied");
            }
            if (normErr?.code !== "ABORTED") {
              setError(normErr);
            }
            cleanupAudioMeter();
            setIsListening(false);
            setIsTranscribing(false);
            setInterimTranscript("");
          },
          onEnd: () => {
            cleanupAudioMeter();
            if (!mountedRef.current) return;
            setIsListening(false);
            setIsTranscribing(false);
            setInterimTranscript("");
          },
        });

        if (!started) {
          cleanupAudioMeter();
          return false;
        }
        return true;
      } finally {
        isStartingRef.current = false;
      }
    },
    [
      isSupported,
      isListening,
      language,
      provider,
      startAudioMeter,
      cleanupAudioMeter,
    ]
  );

  const resetTranscript = useCallback(() => {
    setInterimTranscript("");
    setFinalTranscript("");
    setError(null);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      provider.abort();
      cleanupAudioMeter();
    };
  }, [provider, cleanupAudioMeter]);

  return {
    isSupported,
    isListening,
    isTranscribing,
    permissionState,
    interimTranscript,
    finalTranscript,
    setFinalTranscript,
    audioLevel,
    error,
    setError,
    privacyNotice,
    startListening,
    stopListening,
    abortListening,
    resetTranscript,
  };
};

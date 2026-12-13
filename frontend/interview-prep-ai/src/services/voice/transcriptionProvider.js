/**
 * transcriptionProvider.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Replaceable client Speech-to-Text (STT) provider interface.
 *
 * Default implementation uses browser `SpeechRecognition` /
 * `webkitSpeechRecognition` at $0 infrastructure cost. An explicit stub
 * factory (`createExternalWhisperProviderStub`) documents the drop-in extension
 * contract for future Whisper-compatible APIs without touching React hooks or
 * interview state machine logic.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const LANGUAGE_BCP47_MAP = {
  english: "en-US",
  hindi: "hi-IN",
  spanish: "es-ES",
  french: "fr-FR",
  german: "de-DE",
};

export const resolveSpeechLocale = (language = "English") => {
  const raw = String(language || "English").trim();
  if (!raw) return "en-US";
  if (raw.includes("-")) return raw;
  return LANGUAGE_BCP47_MAP[raw.toLowerCase()] || "en-US";
};

export const normalizeRecognitionError = (rawErrorCode, fallbackMessage = "") => {
  const code = String(rawErrorCode || "").toLowerCase();
  if (code === "not-allowed" || code === "service-not-allowed" || code === "permission_denied") {
    return {
      code: "PERMISSION_DENIED",
      message:
        "Microphone permission was denied. Enable microphone access in your browser settings or switch to Text Mode.",
    };
  }
  if (code === "audio-capture") {
    return {
      code: "AUDIO_CAPTURE",
      message: "No working microphone device was detected. Check your input device or switch to Text Mode.",
    };
  }
  if (code === "no-speech") {
    return {
      code: "NO_SPEECH",
      message: "No clear speech detected. Try speaking closer to the microphone or type your response.",
    };
  }
  if (code === "network") {
    return {
      code: "NETWORK",
      message:
        "Browser speech recognition encountered a network issue reaching its remote speech service. Switch to Text Mode if offline.",
    };
  }
  if (code === "aborted") {
    return {
      code: "ABORTED",
      message: "Speech recognition stopped.",
    };
  }
  return {
    code: "UNKNOWN",
    message:
      fallbackMessage ||
      "Speech recognition encountered an unexpected error. You can continue using Text Mode.",
  };
};

export const BROWSER_SPEECH_PRIVACY_NOTICE =
  "Browser Speech Recognition may route microphone audio to your browser vendor's remote speech servers for transcription. ASAP AI Interviewer does not record or store raw audio streams.";

/**
 * Default $0 provider powered by the browser Web Speech API.
 */
export const createBrowserSpeechProvider = ({ win = typeof window !== "undefined" ? window : null } = {}) => {
  const getCtor = () =>
    win ? win.SpeechRecognition || win.webkitSpeechRecognition || null : null;

  let activeRecognition = null;

  return {
    id: "browser-web-speech",
    displayName: "Browser Web Speech Recognition",
    isSupported: () => Boolean(getCtor()),
    getPrivacyNotice: () => BROWSER_SPEECH_PRIVACY_NOTICE,

    start({
      language = "English",
      interimResults = true,
      continuous = true,
      onStart,
      onInterim,
      onFinal,
      onError,
      onEnd,
    } = {}) {
      const Ctor = getCtor();
      if (!Ctor) {
        const unsupported = {
          code: "NOT_SUPPORTED",
          message:
            "Speech recognition is not supported in this browser. Use Chrome/Edge for voice input or continue with Text Mode.",
        };
        if (typeof onError === "function") onError(unsupported);
        return false;
      }

      if (activeRecognition) {
        try {
          activeRecognition.abort();
        } catch {
          // ignore cleanup failure
        }
        activeRecognition = null;
      }

      const recognition = new Ctor();
      recognition.lang = resolveSpeechLocale(language);
      recognition.interimResults = Boolean(interimResults);
      recognition.continuous = Boolean(continuous);

      recognition.onstart = () => {
        if (typeof onStart === "function") onStart();
      };

      recognition.onresult = (event) => {
        let interimText = "";
        const finalizedSegments = [];

        const startIdx = typeof event.resultIndex === "number" ? event.resultIndex : 0;
        const results = event.results || [];
        for (let i = startIdx; i < results.length; i += 1) {
          const res = results[i];
          const text = String(res?.[0]?.transcript || "").trim();
          if (!text) continue;
          if (res.isFinal) {
            finalizedSegments.push(text);
          } else {
            interimText += `${text} `;
          }
        }

        if (finalizedSegments.length > 0 && typeof onFinal === "function") {
          onFinal(finalizedSegments.join(" ").trim());
        }
        if (typeof onInterim === "function") {
          onInterim(interimText.trim());
        }
      };

      recognition.onerror = (event) => {
        const normalized = normalizeRecognitionError(event?.error, event?.message);
        if (typeof onError === "function") {
          onError(normalized);
        }
      };

      recognition.onend = () => {
        if (activeRecognition === recognition) {
          activeRecognition = null;
        }
        if (typeof onEnd === "function") {
          onEnd();
        }
      };

      activeRecognition = recognition;
      recognition.start();
      return true;
    },

    stop() {
      if (!activeRecognition) return;
      try {
        activeRecognition.stop();
      } catch {
        // ignore if already stopped
      }
    },

    abort() {
      if (!activeRecognition) return;
      try {
        activeRecognition.abort();
      } catch {
        // ignore if already aborted
      } finally {
        activeRecognition = null;
      }
    },
  };
};

/**
 * Reserved extension interface for future Whisper-compatible / backend STT providers.
 */
export const createExternalWhisperProviderStub = ({ endpoint = "" } = {}) => ({
  id: "external-whisper-stub",
  displayName: "Whisper-Compatible Provider (Extension Point)",
  isSupported: () => Boolean(endpoint),
  getPrivacyNotice: () =>
    "Audio chunks would be transmitted strictly to your configured transcription endpoint upon explicit user recording consent.",
  start({ onError } = {}) {
    if (typeof onError === "function") {
      onError({
        code: "NOT_SUPPORTED",
        message: "External Whisper transcription endpoint is not configured in Phase 6B.",
      });
    }
    return false;
  },
  stop() {},
  abort() {},
});

export const createTranscriptionProvider = (kind = "browser", options = {}) => {
  if (kind === "whisper") {
    return createExternalWhisperProviderStub(options);
  }
  return createBrowserSpeechProvider(options);
};

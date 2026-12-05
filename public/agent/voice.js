// Guest onboarding has no server transcription route. Use browser dictation when available.
window.createProfileVoice = function createProfileVoice({ language, update, result }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let session = null;

  function cancel() {
    if (!session) return;
    const { recognition } = session;
    session = null;
    recognition.abort();
    update('idle');
  }

  function toggle() {
    if (session) {
      if (!session.listening) return cancel();
      if (session.stopping) return;
      session.stopping = true;
      update('processing');
      session.recognition.stop();
      return;
    }
    if (!Recognition) return update('unsupported');
    const recognition = new Recognition();
    const current = { recognition, listening: false, stopping: false, transcript: '' };
    session = current;
    recognition.lang = { en: 'en-IN', fr: 'fr-FR', ta: 'ta-IN' }[language()];
    recognition.continuous = false;
    recognition.interimResults = false;
    update('starting');
    recognition.onaudiostart = () => {
      if (session !== current || current.stopping) return;
      current.listening = true;
      update('listening');
    };
    recognition.onaudioend = () => {
      if (session !== current) return;
      current.stopping = true;
      update('processing');
    };
    recognition.onresult = event => {
      if (session !== current) return;
      current.transcript = Array.from(event.results).filter(item => item.isFinal)
        .map(item => item[0].transcript.trim()).filter(Boolean).join(' ');
    };
    recognition.onerror = event => {
      if (session !== current) return;
      session = null;
      const states = {
        'not-allowed': 'denied', 'service-not-allowed': 'unavailable',
        'no-speech': 'empty', 'audio-capture': 'noMicrophone', aborted: 'idle'
      };
      update(states[event.error] || 'unavailable');
    };
    recognition.onend = () => {
      if (session !== current) return;
      session = null;
      if (current.transcript) {
        result(current.transcript);
        update('ready');
      } else update('empty');
    };
    try { recognition.start(); }
    catch { session = null; update('unavailable'); }
  }

  return { toggle, cancel };
};

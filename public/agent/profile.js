// Guided profile intake with an editable review before account creation.
window.createDeloaProfile = function createDeloaProfile(language, onContinue, onClose, onSave) {
  const copy = {
    en: {
      welcome: 'Hi there!', lead: 'Ready to take your business global?', go: "Let's go",
      prompts: ["What’s your business called?", 'What do you make?', 'Where do you make it?', 'Where would you like to sell?'],
      hints: ['Let’s start with the name you use with buyers.', 'Tell me about your main products.', 'A city and country are enough.', 'Name a market, or say you’re still exploring.'],
      fields: ['Business', 'Products', 'Made in', 'Target markets'], placeholder: 'Type your answer…',
      back: 'Back', next: 'Continue', step: 'Business profile',
      review: 'Your business profile',
      account: 'Get started', done: 'Save and continue', edit: 'Edit', empty: 'Add a reply to continue.'
    },
    fr: {
      welcome: 'Bonjour !', lead: 'Prêt à vendre à l’international ?', go: 'Allons-y',
      prompts: ['Comment s’appelle votre entreprise ?', 'Que fabriquez-vous ?', 'Où fabriquez-vous vos produits ?', 'Où aimeriez-vous vendre ?'],
      hints: ['Indiquez le nom que connaissent vos clients.', 'Parlez-moi de vos principaux produits.', 'La ville et le pays suffisent.', 'Citez un marché ou dites que vous explorez encore.'],
      fields: ['Entreprise', 'Produits', 'Fabrication', 'Marchés visés'], placeholder: 'Votre réponse…',
      back: 'Retour', next: 'Continuer', step: 'Profil de l’entreprise',
      review: 'Votre entreprise',
      account: 'Commencer', done: 'Enregistrer et continuer', edit: 'Modifier', empty: 'Ajoutez une réponse pour continuer.'
    },
    ta: {
      welcome: 'வணக்கம்!', lead: 'உங்கள் தொழிலை உலகளவில் விரிவுபடுத்தத் தயாரா?', go: 'தொடங்கலாம்',
      prompts: ['உங்கள் நிறுவனத்தின் பெயர் என்ன?', 'என்ன தயாரிக்கிறீர்கள்?', 'எங்கு தயாரிக்கிறீர்கள்?', 'எங்கு விற்க விரும்புகிறீர்கள்?'],
      hints: ['வாடிக்கையாளர்களுக்குத் தெரிந்த பெயரைச் சொல்லுங்கள்.', 'உங்கள் முக்கிய தயாரிப்புகளைப் பற்றி சொல்லுங்கள்.', 'நகரம், நாடு போதும்.', 'ஒரு சந்தையைக் குறிப்பிடுங்கள் அல்லது இன்னும் தேடுகிறேன் என எழுதுங்கள்.'],
      fields: ['நிறுவனம்', 'தயாரிப்புகள்', 'உற்பத்தி இடம்', 'இலக்கு சந்தைகள்'], placeholder: 'உங்கள் பதில்…',
      back: 'பின்னால்', next: 'தொடரவும்', step: 'நிறுவன விவரம்',
      review: 'உங்கள் நிறுவன விவரம்',
      account: 'தொடங்குங்கள்', done: 'சேமித்துத் தொடரவும்', edit: 'திருத்து', empty: 'தொடர ஒரு பதிலை உள்ளிடவும்.'
    }
  };
  const details = {
    en: {
      suggestions: [[], ['Textiles & garments', 'Leather goods', 'Handicrafts', 'Food products', 'Engineering products', 'Other'], ['Tiruppur', 'Coimbatore', 'Chennai', 'Bengaluru', 'Other'], ['France', 'Germany', 'United Kingdom', 'United States', 'Help me decide']],
      photos: ['Manufacturers', 'Global buyers', 'Entrepreneurs'], intro: 'Your business.', headline: 'A world of opportunities.',
      publish: 'Your business details can appear on your public enquiry page.',
      preferences: 'Market preferences are for planning. Orders currently support France.',
      short: 'Enter at least two characters for your business name.',
      mic: 'Start voice input', stop: 'Stop recording', cancel: 'Cancel',
      starting: 'Starting microphone…', listening: 'Listening…', processing: 'Transcribing…',
      ready: 'Review your transcript before sending.', empty: 'No speech detected. Try again or type your answer.',
      denied: 'Microphone access was denied. Enable it in your browser or type your answer.',
      noMicrophone: 'No microphone detected. You can still type your answer.',
      unsupported: 'Voice input is unavailable in this browser. You can still type your answer.',
      unavailable: 'Voice transcription is unavailable right now. Try again or type your answer.',
      saveError: 'Your account is ready. Your business profile couldn’t be saved. Try again.',
      saving: 'Saving…'
    },
    fr: {
      suggestions: [[], ['Textile et habillement', 'Maroquinerie', 'Artisanat', 'Alimentation', 'Produits industriels', 'Autre'], ['Tiruppur', 'Coimbatore', 'Chennai', 'Bengaluru', 'Autre'], ['France', 'Allemagne', 'Royaume-Uni', 'États-Unis', 'Aidez-moi à choisir']],
      photos: ['Fabricants', 'Acheteurs internationaux', 'Entrepreneurs'], intro: 'Votre entreprise.', headline: 'Un monde de possibilités.',
      publish: 'Les informations de votre entreprise peuvent apparaître sur votre page de demandes publique.',
      preferences: 'Ces marchés sont des préférences. Les commandes sont actuellement limitées à la France.',
      short: 'Saisissez au moins deux caractères pour le nom.',
      mic: 'Activer la saisie vocale', stop: 'Arrêter l’enregistrement', cancel: 'Annuler',
      starting: 'Activation du micro…', listening: 'À l’écoute…', processing: 'Transcription…',
      ready: 'Relisez votre transcription avant de l’envoyer.', empty: 'Aucune parole détectée. Réessayez ou saisissez votre réponse.',
      denied: 'Accès au micro refusé. Autorisez-le ou saisissez votre réponse.',
      noMicrophone: 'Aucun micro détecté. Vous pouvez saisir votre réponse.',
      unsupported: 'La saisie vocale est indisponible dans ce navigateur. Vous pouvez saisir votre réponse.',
      unavailable: 'Transcription indisponible. Réessayez ou saisissez votre réponse.',
      saveError: 'Votre compte est prêt. Le profil n’a pas pu être enregistré. Réessayez.',
      saving: 'Enregistrement…'
    },
    ta: {
      suggestions: [[], ['ஜவுளி மற்றும் ஆடைகள்', 'தோல் பொருட்கள்', 'கைவினைப் பொருட்கள்', 'உணவுப் பொருட்கள்', 'பொறியியல் பொருட்கள்', 'மற்றவை'], ['திருப்பூர்', 'கோயம்புத்தூர்', 'சென்னை', 'பெங்களூரு', 'மற்றவை'], ['பிரான்ஸ்', 'ஜெர்மனி', 'ஐக்கிய இராச்சியம்', 'அமெரிக்கா', 'தேர்வு செய்ய உதவுங்கள்']],
      photos: ['உற்பத்தியாளர்கள்', 'உலகளாவிய வாங்குபவர்கள்', 'தொழில்முனைவோர்'], intro: 'உங்கள் தொழில்.', headline: 'வாய்ப்புகள் நிறைந்த உலகம்.',
      publish: 'உங்கள் நிறுவன விவரங்கள் பொதுக் கோரிக்கைப் பக்கத்தில் தோன்றலாம்.',
      preferences: 'இவை சந்தை விருப்பங்கள். தற்போது பிரான்சுக்கு மட்டுமே ஆர்டர் செய்யலாம்.',
      short: 'நிறுவனப் பெயருக்கு குறைந்தது இரண்டு எழுத்துகளை உள்ளிடவும்.',
      mic: 'குரல் உள்ளீட்டைத் தொடங்கவும்', stop: 'பதிவை நிறுத்தவும்', cancel: 'ரத்துசெய்',
      starting: 'ஒலிவாங்கி தொடங்குகிறது…', listening: 'கேட்கிறது…', processing: 'உரையாக மாற்றுகிறது…',
      ready: 'அனுப்பும் முன் உரையைச் சரிபார்க்கவும்.', empty: 'பேச்சு கேட்கவில்லை. மீண்டும் முயலவும் அல்லது தட்டச்சு செய்யவும்.',
      denied: 'ஒலிவாங்கி அனுமதி மறுக்கப்பட்டது. அனுமதிக்கவும் அல்லது தட்டச்சு செய்யவும்.',
      noMicrophone: 'ஒலிவாங்கி கிடைக்கவில்லை. தட்டச்சு செய்யலாம்.',
      unsupported: 'இந்த உலாவியில் குரல் உள்ளீடு கிடைக்கவில்லை. தட்டச்சு செய்யலாம்.',
      unavailable: 'குரல் உரைமாற்றம் இப்போது கிடைக்கவில்லை. மீண்டும் முயலவும் அல்லது தட்டச்சு செய்யவும்.',
      saveError: 'உங்கள் கணக்கு தயாராக உள்ளது. விவரங்களைச் சேமிக்க முடியவில்லை. மீண்டும் முயலவும்.',
      saving: 'சேமிக்கிறது…'
    }
  };
  const get = id => document.getElementById(id);
  const scene = get('landing'), face = get('welcome-face'), title = get('scene-title');
  const input = get('profile-answer'), form = get('profile-form'), cta = get('scene-continue');
  const back = get('profile-back'), progress = get('profile-progress');
  const mic = get('profile-mic'), cancel = get('voice-cancel');
  const keys = ['business', 'products', 'origin', 'markets'];
  const limits = [80, 320, 80, 320];
  const memory = new Map();
  let owner = '', draft = {}, index = 0, editing = false, phase = 'welcome';
  let publishingAvailable = true, saving = false;
  const strings = () => ({ ...copy[language()], ...details[language()] });
  const storageKey = () => 'deloa.profile.v1.' + (owner || 'guest');
  const voice = window.createProfileVoice({
    language,
    update: renderVoice,
    result(text) {
      input.value = text.slice(0, input.maxLength);
      input.focus({ preventScroll: true });
    }
  });

  function renderVoice(state) {
    const c = strings(), listening = state === 'listening';
    cancel.hidden = !['starting', 'listening', 'processing'].includes(state);
    cancel.textContent = c.cancel;
    mic.setAttribute('aria-label', listening ? c.stop : c.mic);
    mic.setAttribute('aria-pressed', String(listening));
    mic.disabled = state === 'processing';
    form.dataset.voice = state;
    get('voice-status').textContent = state === 'idle' ? '' : c[state];
    const active = listening ? 'listening' : state === 'processing' ? 'working' : 'idle';
    face.dataset.state = ['denied', 'unavailable', 'noMicrophone', 'unsupported'].includes(state) ? 'attention' : active;
  }

  function read() {
    const key = storageKey();
    let data = memory.get(key);
    try { data ??= JSON.parse(sessionStorage.getItem(key)); } catch { /* Use visit memory. */ }
    return Object.fromEntries(keys.map((key, i) => [key, typeof data?.[key] === 'string' ? data[key].slice(0, limits[i]) : '']));
  }
  function save() {
    memory.set(storageKey(), { ...draft });
    try { sessionStorage.setItem(storageKey(), JSON.stringify(draft)); } catch { /* Use visit memory. */ }
  }
  function chooseAnswer(i) {
    index = i;
    editing = true;
    render('question');
  }
  function renderSummary(c) {
    get('review-intro').textContent = c.intro;
    get('review-headline').textContent = c.headline;
    get('summary-title').textContent = c.review;
    const edit = get('profile-edit'), fields = get('profile-fields');
    edit.textContent = c.edit;
    edit.setAttribute('aria-expanded', 'false');
    fields.hidden = true;
    fields.replaceChildren(...keys.map((key, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = c.fields[i];
      button.onclick = () => chooseAnswer(i);
      return button;
    }));
    document.querySelectorAll('.portrait-label').forEach((label, i) => { label.textContent = c.photos[i]; });
    const summary = get('summary-answers');
    summary.replaceChildren();
    const name = document.createElement('strong');
    name.textContent = draft.business;
    const description = document.createElement('p');
    description.textContent = [draft.products, draft.origin].filter(Boolean).join(' · ');
    const markets = document.createElement('p');
    markets.className = 'summary-markets';
    markets.textContent = draft.markets ? c.fields[3] + ': ' + draft.markets : '';
    summary.append(name, description, markets);
  }
  function render(next, focus = true) {
    voice.cancel();
    renderVoice('idle');
    const c = strings();
    phase = next;
    scene.dataset.phase = phase;
    const welcome = phase === 'welcome', question = phase === 'question', review = phase === 'review';
    get('navsignin').hidden = !welcome;
    get('welcome-language').hidden = !welcome;
    back.hidden = welcome;
    back.setAttribute('aria-label', c.back);
    progress.hidden = !question;
    progress.textContent = c.step + ' · ' + (index + 1) + ' / 4';
    get('welcome-brand').hidden = !welcome;
    get('profile-review').hidden = !review;
    get('review-footer').hidden = !review;
    get('profile-save-note').hidden = !review || !publishingAvailable;
    get('profile-save-note').textContent = c.publish;
    get('profile-save-error').hidden = true;
    title.closest('.scene-center').hidden = review;
    form.hidden = !question;
    cta.hidden = question;
    cta.textContent = welcome ? c.go : owner ? c.done : c.account;
    title.textContent = welcome ? c.welcome : c.prompts[index];
    get('scene-lead').textContent = welcome ? c.lead : index === 3 ? c.preferences : c.hints[index];
    get('answer-error').textContent = '';
    input.removeAttribute('aria-invalid');
    if (question) {
      input.maxLength = limits[index];
      input.value = draft[keys[index]] || '';
      input.placeholder = c.placeholder;
      get('answer-label').textContent = c.prompts[index];
      get('answer-submit').setAttribute('aria-label', c.next);
      const suggestions = get('profile-suggestions');
      suggestions.replaceChildren(...c.suggestions[index].map(value => {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.textContent = value;
        pill.onclick = () => {
          voice.cancel();
          input.value = value;
          input.dispatchEvent(new Event('input'));
          input.focus({ preventScroll: true });
        };
        return pill;
      }));
      suggestions.hidden = !c.suggestions[index].length;
    }
    if (review) renderSummary(c);
    if (focus) {
      scene.closest('.scrollport').scrollTop = 0;
      (review ? get('review-title') : question ? input : title).focus({ preventScroll: true });
    }
    if (!review && window.Motion && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      window.Motion.animate([title, get('scene-lead')], { opacity: [0, 1], y: [7, 0] }, { duration: .32, ease: 'easeOut' });
    }
  }
  function start(id = '', name = '', saved = null, supported = true) {
    owner = id;
    publishingAvailable = supported;
    draft = read();
    if (saved) {
      draft.business ||= saved.businessName;
      draft.products ||= saved.products.join(', ') || saved.description;
      draft.origin ||= [saved.city, saved.region, saved.country].filter(Boolean).join(', ');
    }
    draft.business ||= name;
    editing = false;
    index = keys.findIndex(key => !draft[key]);
    if (index < 0 || saved) render('review'); else render('question');
  }
  form.onsubmit = event => {
    event.preventDefault();
    const value = input.value.trim();
    if (!value || (index === 0 && value.length < 2)) {
      face.dataset.state = 'attention';
      input.setAttribute('aria-invalid', 'true');
      get('answer-error').textContent = value ? strings().short : strings().empty;
      input.focus();
      return;
    }
    draft[keys[index]] = value;
    save();
    if (editing || index === keys.length - 1) render('review');
    else { index++; render('question'); }
  };
  input.oninput = () => {
    voice.cancel();
    renderVoice('idle');
    input.removeAttribute('aria-invalid');
    get('answer-error').textContent = '';
  };
  mic.onclick = () => {
    input.removeAttribute('aria-invalid');
    get('answer-error').textContent = '';
    voice.toggle();
  };
  cancel.onclick = () => { voice.cancel(); input.focus({ preventScroll: true }); };
  get('profile-edit').onclick = event => {
    const fields = get('profile-fields');
    fields.hidden = !fields.hidden;
    event.currentTarget.setAttribute('aria-expanded', String(!fields.hidden));
  };
  async function finish() {
    if (saving) return;
    saving = true;
    cta.disabled = true;
    back.disabled = true;
    cta.textContent = strings().saving;
    get('profile-save-error').hidden = true;
    try { await onSave(draft); onClose(); }
    catch {
      const error = get('profile-save-error');
      error.hidden = false;
      error.textContent = strings().saveError;
    } finally {
      saving = false;
      cta.disabled = false;
      back.disabled = false;
      cta.textContent = strings().done;
    }
  }
  cta.onclick = () => {
    if (phase === 'welcome') start();
    else if (owner) finish();
    else onContinue(draft.business);
  };
  back.onclick = () => {
    if (phase === 'review' && owner) return onClose();
    if (phase === 'review') { index = keys.length - 1; editing = false; render('question'); }
    else if (editing) render('review');
    else if (index > 0) { index--; render('question'); }
    else if (owner) { voice.cancel(); onClose(); } else render('welcome');
  };
  return {
    welcome() { owner = ''; publishingAvailable = true; render('welcome', false); },
    start,
    attach(id, supported) {
      if (owner || phase !== 'review') return false;
      const guestKey = storageKey();
      owner = id;
      publishingAvailable = supported;
      save();
      memory.delete(guestKey);
      try { sessionStorage.removeItem(guestKey); } catch { /* Use visit memory. */ }
      return true;
    },
    attachedReview() { render('review'); return finish(); },
    get label() { return strings().step; }
  };
};

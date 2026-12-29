document.addEventListener('DOMContentLoaded', async () => {
    const PREFS_STORAGE_KEY = 'mapsReviewPrefs';
    const COPILOT_BASE_URL = 'https://copilot-proxy-api.manoar.bd/api/copilot';
    const COPILOT_DEFAULT_MODEL = 'gpt-5-mini';
    const OPENAI_DEFAULT_BASE_URL = 'https://api.openai.com/v1';
    const OPENAI_DEFAULT_MODEL = 'gpt-4o-mini';
    const DEFAULT_IMGBB_API_KEY = '6dd4a1b8639d6c5641d001cd417608a5';
    const GEMINI_DEFAULT_MODEL = 'gemini-2.5-flash';
    const OPENAI_DEFAULT_IMAGE_MODEL = 'gpt-image-1';
    const GEMINI_DEFAULT_IMAGE_MODEL = 'gemini-3.1-flash-image-preview';
    // Hints only - the field is free text, because an endpoint's /models list
    // rarely advertises its image models (and some chat models render images).
    const IMAGE_MODEL_SUGGESTIONS = {
        openai: [
            'gpt-image-2',
            'gpt-image-1',
            'gpt-image-1-mini',
            'dall-e-3',
            'dall-e-2',
            'gemini-3.1-flash-image'
        ],
        gemini: [
            "gemini-3.1-flash-image",
            "gemini-3.1-flash-lite-image",
            "gemini-3-pro-image",
            "gemini-2.5-flash-image",
            'gpt-image-1'
        ]
    };

    const HISTORY_STORAGE_KEY = 'mapsReviewHistory';
    const HISTORY_LIMIT = 25;
    // Image endpoints rate-limit aggressively; firing 4 at once reliably 429s.
    const IMAGE_CONCURRENCY = 2;
    const MAX_REFERENCE_IMAGES = 3;

    // Gemini takes a token budget, OpenAI-style endpoints take an effort label.
    // -1 asks Gemini to decide the budget itself.
    const THINKING_BUDGETS = { minimal: 0, low: 1024, medium: 4096, high: -1 };
    const THINKING_EFFORT = { minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' };

    // How far the draft may move from the notes as typed. It never adds typos or
    // slang the visitor did not use.
    const POLISH_LEVELS = [
        { label: 'As typed', hint: 'The notes: keep the visitor\'s own sentences almost word for word. Only put them in a readable order.' },
        { label: 'Light', hint: 'The notes: keep the visitor\'s wording and tone; join fragments and fix only what is hard to read.' },
        { label: 'Natural', hint: 'The notes: tidy the notes into easy spoken sentences of uneven length, keeping their words where they work.' },
        { label: 'Tidy', hint: 'The notes: clear, correct sentences with light polish, still in the visitor\'s own voice.' },
        { label: 'Polished', hint: 'The notes: clean grammar and a clear order throughout, without inventing anything.' }
    ];

    // Images after the first get a different subject so a batch reads as a set
    // rather than four attempts at the same photo. These are the fallback; the
    // model's own place-specific shot list is used when it returned one.
    const SHOT_VARIATIONS = [
        'Wide establishing shot showing the venue and its surroundings',
        'Close-up detail shot of the signature offering or centrepiece',
        'Interior shot capturing the seating, lighting and atmosphere',
        'Candid shot from a visitor\'s eye level, slightly off-centre framing'
    ];

    // What each persona notices. The persona changes what a review is about,
    // not just its tone, so it is spelled out rather than left to the label.
    const PERSONA_FOCUS = {
        'Local Guide': 'practical detail a local would share: what is worth ordering or doing, value for money, how busy it gets and when, parking or access, and one tip a regular would give',
        'Food Critic': 'the food and drink themselves: flavour, texture, temperature, portion, presentation and consistency, judged against the price; service only where it shaped the meal',
        Traveler: 'an out-of-towner\'s view: how easy it was to find and reach, what feels distinctive to this area, whether it is worth the detour, and what a first-time visitor should know',
        'Family Visitor': 'how it works for a family or group: space and seating, child-friendly options, cleanliness and restrooms, staff patience, noise and safety',
        'Business Visitor': 'reliability and efficiency: speed and accuracy of service, quiet seating, comfort for working or meeting, connectivity where relevant, and professionalism'
    };

    // Star anchors keep the rating and the text telling the same story, and
    // match the labels on the Review Type dropdown.
    const SENTIMENT_GUIDE = {
        Positive: {
            stars: '5 (4 if the notes mention a real drawback)',
            brief: 'a good visit. Warm and plain, never gushing; keep any drawback the notes mention'
        },
        Average: {
            stars: '3',
            brief: 'a mixed visit. Fair and calm about what worked and what did not'
        },
        Negative: {
            stars: '1 (2 if the notes say some part was fine)',
            brief: 'a disappointing visit. Calm and specific about what went wrong, crediting anything the notes say was fine. No insults, no exaggeration, and no claims of illegal, unhygienic or unsafe practice unless the notes state them'
        },
        Funny: {
            stars: '4 or 5, unless the notes describe a bad visit',
            brief: 'a good-natured, wry telling of what the notes describe. The joke is in the wording, never in an invented event, and never at the expense of staff or other customers'
        }
    };

    const LENGTH_GUIDE = {
        short: '1-2 sentences, about 15-35 words',
        medium: '3-5 sentences, about 45-80 words',
        long: '6-9 sentences, about 90-150 words'
    };

    // Lives in chrome.storage (the service worker reads it too). See background.js.
    const KEEP_PANEL_KEY = 'keepPanelOnAllTabs';
    const FLOW_DEFAULT_CHARACTER = '@me';
    // Flow (Omni) renders up to 12 s. The other tools each cap lower or pick
    // from fixed lengths (Veo 8 s, Kling and Runway 5 or 10 s), so they get
    // their own list, and each target remembers its own pick.
    const VIDEO_DURATION_CHOICES = {
        flow: [['12', '12 seconds (Flow maximum)'], ['10', '10 seconds']],
        generic: [['8', '8 seconds (Veo maximum)'], ['5', '5 seconds'], ['10', '10 seconds'], ['12', '12 seconds']],
        promo: [['8', '8 seconds (Veo maximum)'], ['5', '5 seconds'], ['10', '10 seconds'], ['12', '12 seconds']]
    };
    const DEFAULT_VIDEO_DURATIONS = { flow: '12', generic: '8', promo: '8' };
    const PLACE_PHOTO_CACHE_LIMIT = 12;

    const providerSelect = document.getElementById('provider');
    const apiKeyInput = document.getElementById('apiKey');
    const openaiApiKeyInput = document.getElementById('openaiApiKey');
    const openaiBaseUrlInput = document.getElementById('openaiBaseUrl');
    const openaiModelSelect = document.getElementById('openaiModel');
    const openaiTemperatureInput = document.getElementById('openaiTemperature');
    const openaiTempValueEl = document.getElementById('openaiTempValue');
    const reloadOpenaiModelsBtn = document.getElementById('reloadOpenaiModelsBtn');
    const openaiModelsStatus = document.getElementById('openaiModelsStatus');
    const openaiSection = document.getElementById('openaiSection');
    const copilotApiKeyInput = document.getElementById('copilotApiKey');
    const copilotModelSelect = document.getElementById('copilotModel');
    const copilotTemperatureInput = document.getElementById('copilotTemperature');
    const copilotTempValueEl = document.getElementById('copilotTempValue');
    const reloadCopilotModelsBtn = document.getElementById('reloadCopilotModelsBtn');
    const copilotModelsStatus = document.getElementById('copilotModelsStatus');
    const copilotSection = document.getElementById('copilotSection');
    const geminiSection = document.getElementById('geminiSection');
    const geminiModelInput = document.getElementById('geminiModel');
    const generateBtn = document.getElementById('generateBtn');
    const statusMessage = document.getElementById('statusMessage');
    const placeCard = document.getElementById('placeCard');
    const placeNameEl = document.getElementById('placeName');
    const placeAddressEl = document.getElementById('placeAddress');
    const sentimentSelect = document.getElementById('sentiment');
    const personaStyleSelect = document.getElementById('personaStyle');
    const languageModeSelect = document.getElementById('languageMode');
    const lengthSelect = document.getElementById('reviewLength');
    const imageCountInput = document.getElementById('imageCount');
    const imageQualitySelect = document.getElementById('imageQuality');
    const aspectRatioSelect = document.getElementById('aspectRatio');
    const imageStyleSelect = document.getElementById('imageStyle');
    const imageModelInput = document.getElementById('imageModel');
    const imageModelHint = document.getElementById('imageModelHint');
    const imageModelSuggestions = document.getElementById('imageModelSuggestions');
    const enableImagesToggle = document.getElementById('enableImagesToggle');
    const imageSettingsAccordion = document.getElementById('imageSettingsAccordion');
    const imageSettingsPanel = document.getElementById('imageSettingsPanel');
    const thinkingLevelSelect = document.getElementById('thinkingLevel');
    const includeThoughtsInput = document.getElementById('includeThoughts');
    const useWebGroundingInput = document.getElementById('useWebGrounding');
    const useImageGroundingInput = document.getElementById('useImageGrounding');
    const referenceImagesInput = document.getElementById('referenceImages');
    const referenceImagesHint = document.getElementById('referenceImagesHint');
    const variantCountSelect = document.getElementById('variantCount');
    const polishLevelInput = document.getElementById('polishLevel');
    const polishValueEl = document.getElementById('polishValue');
    const thinkingHint = document.getElementById('thinkingHint');
    const avoidRepeatsInput = document.getElementById('avoidRepeats');
    const varyImagesInput = document.getElementById('varyImages');
    const groundingGroup = document.getElementById('groundingGroup');
    const groundingHint = document.getElementById('groundingHint');
    const usePlacePhotosInput = document.getElementById('usePlacePhotos');
    const placePhotosHint = document.getElementById('placePhotosHint');
    const stripMetadataInput = document.getElementById('stripMetadata');
    const autoDownloadImagesInput = document.getElementById('autoDownloadImages');
    const uploadToImgbbInput = document.getElementById('uploadToImgbb');
    const imgbbKeyGroup = document.getElementById('imgbbKeyGroup');
    const imgbbApiKeyInput = document.getElementById('imgbbApiKey');
    const placeMetaEl = document.getElementById('placeMeta');
    const placeGapsEl = document.getElementById('placeGaps');
    const placeChangedBanner = document.getElementById('placeChangedBanner');
    const placeChangedText = document.getElementById('placeChangedText');
    const placeChangedReload = document.getElementById('placeChangedReload');
    const staleResultsBanner = document.getElementById('staleResultsBanner');
    const staleResultsText = document.getElementById('staleResultsText');
    const ratingBadge = document.getElementById('ratingBadge');
    const variantTabs = document.getElementById('variantTabs');
    const reviewMeta = document.getElementById('reviewMeta');
    const thoughtsContainer = document.getElementById('thoughtsContainer');
    const thoughtsOutput = document.getElementById('thoughtsOutput');
    const regenerateImagesBtn = document.getElementById('regenerateImagesBtn');
    const historyList = document.getElementById('historyList');
    const clearHistoryBtn = document.getElementById('clearHistoryBtn');
    const userVibeInput = document.getElementById('userVibe');
    const noteStarters = document.getElementById('noteStarters');
    const businessTypeSelect = document.getElementById('businessType');
    const businessTypeHint = document.getElementById('businessTypeHint');
    const sentimentHint = document.getElementById('sentimentHint');
    const insightsContainer = document.getElementById('insightsContainer');
    const insightsOutput = document.getElementById('insightsOutput');
    const signLocationInput = document.getElementById('signLocation');
    const signItemsInput = document.getElementById('signItems');
    const signStyleSelect = document.getElementById('signStyle');
    const { PlaceFacts, Signboard } = self;
    const loader = document.getElementById('loader');
    const resultsCard = document.getElementById('resultsCard');
    const reviewOutput = document.getElementById('reviewOutput');
    const promptOutput = document.getElementById('promptOutput');
    const autoPasteBtn = document.getElementById('autoPasteBtn');
    const copyReviewBtn = document.getElementById('copyReviewBtn');
    const imagesContainer = document.getElementById('imagesContainer');
    const reviewOutputContainer = document.getElementById('reviewOutputContainer');
    const promptOutputContainer = document.getElementById('promptOutputContainer');
    const refreshPlaceBtn = document.getElementById('refreshPlaceBtn');
    const keepPanelOpenInput = document.getElementById('keepPanelOpen');
    const offMapsBanner = document.getElementById('offMapsBanner');
    const videoPromptContainer = document.getElementById('videoPromptContainer');
    const videoPromptOutput = document.getElementById('videoPromptOutput');
    const copyVideoPromptBtn = document.getElementById('copyVideoPromptBtn');
    const rebuildVideoPromptBtn = document.getElementById('rebuildVideoPromptBtn');
    const videoSettingsNote = document.getElementById('videoSettingsNote');
    const characterStillContainer = document.getElementById('characterStillContainer');
    const characterStillOutput = document.getElementById('characterStillOutput');
    const copyCharacterStillBtn = document.getElementById('copyCharacterStillBtn');
    const videoTargetSelect = document.getElementById('videoTarget');
    const videoDurationSelect = document.getElementById('videoDuration');
    const videoAspectSelect = document.getElementById('videoAspect');
    const flowCharacterInput = document.getElementById('flowCharacter');
    const flowCharacterGroup = document.getElementById('flowCharacterGroup');
    const videoDialogueInput = document.getElementById('videoDialogue');
    const videoDialogueLabel = document.getElementById('videoDialogueLabel');
    const copyImagePromptBtn = document.getElementById('copyImagePromptBtn');
    const apiSettingsAccordion = document.getElementById('apiSettingsAccordion');

    let currentPlaceInfo = null;
    // The place the on-screen results were written for. Usually the same as
    // currentPlaceInfo, but a history entry can load results for another place.
    let resultsPlaceInfo = null;
    // The model's visual brief for the on-screen results: signature detail,
    // setting, extra shots and a spoken line. Feeds the image and video prompts.
    let currentVisual = null;
    // What other visitors say, in the third person. Shown beside the review and
    // never merged into it.
    let currentInsights = null;
    // Same rule as videoPromptDirty, for the Flow character still prompt.
    let characterStillDirty = false;
    // The video length picked for each video target; see VIDEO_DURATION_CHOICES.
    let videoDurationByTarget = { ...DEFAULT_VIDEO_DURATIONS };
    // True while a review is being written, when a place change must wait
    // until the results for the old place have landed.
    let generating = false;
    // The single Image Model input is shared by both image-capable providers,
    // so each provider's choice is remembered separately. '' means "default".
    let imageModelByProvider = { openai: '', gemini: '' };
    let imageModelProvider = null;

    // Review drafts from the last run, plus which one is on screen.
    let currentVariants = [];
    let activeVariantIndex = 0;
    // Everything the image pipeline needs, captured at generate time so
    // "Re-render Images" doesn't depend on the form still holding those values.
    let lastImageContext = null;
    // The place the on-screen results belong to, so we can flag them as stale
    // once the map moves somewhere else.
    let resultsPlaceKey = null;
    // The video prompt is derived, so it is rebuilt whenever its inputs change -
    // except once the user has typed into it, which would silently discard their
    // edit. The Rebuild button is the way back.
    let videoPromptDirty = false;
    // Files the user picked, decoded once and reused across images.
    let userReferenceImages = [];
    let imgbbApiKey = DEFAULT_IMGBB_API_KEY;
    let generationHistory = [];
    // Notes belong to one visit. They are kept per place, so notes about one
    // shop never end up in the review of the next.
    let notesPlaceKey = '';
    const notesByPlace = new Map();

    // ---------- Accordion ----------
    function setAccordionOpen(button, open) {
        button.classList.toggle('active', open);
        button.nextElementSibling.style.display = open ? 'block' : 'none';
    }

    document.querySelectorAll('.accordion').forEach(acc => {
        acc.addEventListener('click', function () {
            setAccordionOpen(this, this.nextElementSibling.style.display !== 'block');
        });
    });

    // ---------- Preferences ----------
    function loadPreferences() {
        try {
            const stored = localStorage.getItem(PREFS_STORAGE_KEY);
            if (stored) return JSON.parse(stored);
        } catch (_) {}
        return {
            provider: 'gemini',
            sentiment: 'Positive',
            personaStyle: 'Local Guide',
            languageMode: 'auto',
            reviewLength: 'medium',
            imageCount: '1',
            imageQuality: '1K',
            aspectRatio: '1:1',
            imageStyle: 'photorealistic',
            signStyle: 'shopfront',
            openaiImageModel: '',
            geminiImageModel: '',
            geminiModel: '',
            enableImages: true,
            thinkingLevel: 'minimal',
            includeThoughts: false,
            useWebGrounding: false,
            useImageGrounding: false,
            variantCount: '1',
            polishLevel: 50,
            avoidRepeats: true,
            varyImages: true,
            usePlacePhotos: false,
            stripMetadata: true,
            autoDownloadImages: false,
            uploadToImgbb: false,
            vibe: '',
            vibePlace: '',
            videoTarget: 'promo',
            videoDurations: { ...DEFAULT_VIDEO_DURATIONS },
            videoAspect: 'auto',
            flowCharacter: FLOW_DEFAULT_CHARACTER,
            videoDialogue: true,
            openaiBaseUrl: OPENAI_DEFAULT_BASE_URL,
            openaiModel: OPENAI_DEFAULT_MODEL,
            openaiTemperature: 0.7,
            openaiModels: [OPENAI_DEFAULT_MODEL],
            copilotModel: COPILOT_DEFAULT_MODEL,
            copilotTemperature: 0.2,
            copilotModels: [COPILOT_DEFAULT_MODEL]
        };
    }

    function savePreferences() {
        const prefs = {
            provider: providerSelect.value,
            sentiment: sentimentSelect.value,
            personaStyle: personaStyleSelect.value,
            languageMode: languageModeSelect.value,
            reviewLength: lengthSelect.value,
            imageCount: imageCountInput.value,
            imageQuality: imageQualitySelect.value,
            aspectRatio: aspectRatioSelect.value,
            imageStyle: imageStyleSelect.value,
            signStyle: signStyleSelect.value,
            openaiImageModel: imageModelByProvider.openai,
            geminiImageModel: imageModelByProvider.gemini,
            geminiModel: geminiModelInput.value.trim(),
            enableImages: enableImagesToggle.checked,
            thinkingLevel: thinkingLevelSelect.value,
            includeThoughts: includeThoughtsInput.checked,
            useWebGrounding: useWebGroundingInput.checked,
            useImageGrounding: useImageGroundingInput.checked,
            variantCount: variantCountSelect.value,
            polishLevel: parseInt(polishLevelInput.value, 10),
            avoidRepeats: avoidRepeatsInput.checked,
            varyImages: varyImagesInput.checked,
            usePlacePhotos: usePlacePhotosInput.checked,
            stripMetadata: stripMetadataInput.checked,
            autoDownloadImages: autoDownloadImagesInput.checked,
            uploadToImgbb: uploadToImgbbInput.checked,
            vibe: userVibeInput.value,
            vibePlace: notesPlaceKey,
            videoTarget: videoTargetSelect.value,
            videoDurations: { ...videoDurationByTarget },
            videoAspect: videoAspectSelect.value,
            flowCharacter: normalizeCharacterTag(flowCharacterInput.value),
            videoDialogue: videoDialogueInput.checked,
            openaiBaseUrl: openaiBaseUrlInput.value.trim() || OPENAI_DEFAULT_BASE_URL,
            openaiModel: openaiModelSelect.value,
            openaiTemperature: parseFloat(openaiTemperatureInput.value),
            openaiModels: Array.from(openaiModelSelect.options).map(o => o.value),
            copilotModel: copilotModelSelect.value,
            copilotTemperature: parseFloat(copilotTemperatureInput.value),
            copilotModels: Array.from(copilotModelSelect.options).map(o => o.value)
        };
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    }

    function applyPreferences() {
        const prefs = loadPreferences();
        providerSelect.value = prefs.provider || 'gemini';
        sentimentSelect.value = prefs.sentiment || sentimentSelect.value;
        personaStyleSelect.value = prefs.personaStyle || personaStyleSelect.value;
        languageModeSelect.value = prefs.languageMode || languageModeSelect.value;
        lengthSelect.value = prefs.reviewLength || lengthSelect.value;
        imageCountInput.value = prefs.imageCount || imageCountInput.value;
        imageQualitySelect.value = prefs.imageQuality || imageQualitySelect.value;
        aspectRatioSelect.value = prefs.aspectRatio || aspectRatioSelect.value;
        imageStyleSelect.value = prefs.imageStyle || imageStyleSelect.value;
        signStyleSelect.value = prefs.signStyle === 'flat' ? 'flat' : 'shopfront';
        imageModelByProvider = {
            openai: typeof prefs.openaiImageModel === 'string' ? prefs.openaiImageModel : '',
            gemini: typeof prefs.geminiImageModel === 'string' ? prefs.geminiImageModel : ''
        };
        imageModelProvider = null;
        geminiModelInput.value = typeof prefs.geminiModel === 'string' ? prefs.geminiModel : '';
        enableImagesToggle.checked = prefs.enableImages !== undefined ? prefs.enableImages : true;
        thinkingLevelSelect.value = prefs.thinkingLevel || thinkingLevelSelect.value;
        includeThoughtsInput.checked = Boolean(prefs.includeThoughts);
        useWebGroundingInput.checked = Boolean(prefs.useWebGrounding);
        useImageGroundingInput.checked = Boolean(prefs.useImageGrounding);
        variantCountSelect.value = prefs.variantCount || '1';
        polishLevelInput.value = String(typeof prefs.polishLevel === 'number' ? prefs.polishLevel : 50);
        avoidRepeatsInput.checked = prefs.avoidRepeats !== undefined ? Boolean(prefs.avoidRepeats) : true;
        varyImagesInput.checked = prefs.varyImages !== undefined ? Boolean(prefs.varyImages) : true;
        usePlacePhotosInput.checked = Boolean(prefs.usePlacePhotos);
        stripMetadataInput.checked = prefs.stripMetadata !== undefined ? Boolean(prefs.stripMetadata) : true;
        autoDownloadImagesInput.checked = Boolean(prefs.autoDownloadImages);
        uploadToImgbbInput.checked = Boolean(prefs.uploadToImgbb);
        // Notes saved before they were tied to a place could be about any shop.
        notesPlaceKey = prefs.vibePlace || '';
        userVibeInput.value = notesPlaceKey ? prefs.vibe || '' : '';
        // Saved prefs from before the video settings existed lack these keys.
        videoTargetSelect.value = VIDEO_DURATION_CHOICES[prefs.videoTarget] ? prefs.videoTarget : 'promo';
        const savedDurations = prefs.videoDurations && typeof prefs.videoDurations === 'object' ? prefs.videoDurations : {};
        videoDurationByTarget = { ...DEFAULT_VIDEO_DURATIONS, ...savedDurations };
        renderVideoDurationOptions();
        videoAspectSelect.value = ['auto', '9:16', '16:9'].includes(prefs.videoAspect) ? prefs.videoAspect : 'auto';
        flowCharacterInput.value = normalizeCharacterTag(prefs.flowCharacter);
        videoDialogueInput.checked = prefs.videoDialogue !== undefined ? Boolean(prefs.videoDialogue) : true;

        openaiBaseUrlInput.value = prefs.openaiBaseUrl || OPENAI_DEFAULT_BASE_URL;
        const savedOpenaiModels = Array.isArray(prefs.openaiModels) && prefs.openaiModels.length
            ? prefs.openaiModels
            : [OPENAI_DEFAULT_MODEL];
        populateModelSelect(openaiModelSelect, savedOpenaiModels, prefs.openaiModel || OPENAI_DEFAULT_MODEL, OPENAI_DEFAULT_MODEL);
        const openaiTemp = typeof prefs.openaiTemperature === 'number' ? prefs.openaiTemperature : 0.7;
        openaiTemperatureInput.value = String(openaiTemp);
        openaiTempValueEl.textContent = openaiTemp.toFixed(1);

        const savedModels = Array.isArray(prefs.copilotModels) && prefs.copilotModels.length
            ? prefs.copilotModels
            : [COPILOT_DEFAULT_MODEL];
        populateModelSelect(copilotModelSelect, savedModels, prefs.copilotModel || COPILOT_DEFAULT_MODEL, COPILOT_DEFAULT_MODEL);
        const temp = typeof prefs.copilotTemperature === 'number' ? prefs.copilotTemperature : 0.2;
        copilotTemperatureInput.value = String(temp);
        copilotTempValueEl.textContent = temp.toFixed(1);

        updateProviderVisibility();
        renderImageModelField();
        updateImageSettingsVisibility();
        updatePolishLabel();
        updateThinkingHint();
        updateImgbbVisibility();
        updateVideoSettingsVisibility();
    }

    // Flow resolves a saved character from its @tag, so the tag must stay a
    // single token: "me" or "@ me" would reach Flow as plain words.
    function normalizeCharacterTag(raw) {
        const tag = String(raw || '').replace(/\s+/g, '');
        if (!tag || tag === '@') return FLOW_DEFAULT_CHARACTER;
        return tag.startsWith('@') ? tag : `@${tag}`;
    }

    function videoDurationFor(target, raw) {
        const choices = VIDEO_DURATION_CHOICES[target] || VIDEO_DURATION_CHOICES.flow;
        const value = String(raw || '');
        return choices.some(([v]) => v === value) ? value : (DEFAULT_VIDEO_DURATIONS[target] || DEFAULT_VIDEO_DURATIONS.flow);
    }

    // The options depend on the target, so they are rebuilt on every target
    // change (dropdown.js re-syncs its listbox from the mutation).
    function renderVideoDurationOptions() {
        const target = videoTargetSelect.value;
        const fragment = document.createDocumentFragment();
        for (const [value, text] of VIDEO_DURATION_CHOICES[target]) {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = text;
            fragment.appendChild(option);
        }
        videoDurationSelect.replaceChildren(fragment);
        videoDurationSelect.value = videoDurationFor(target, videoDurationByTarget[target]);
    }

    function updateVideoSettingsVisibility() {
        const flow = videoTargetSelect.value === 'flow';
        flowCharacterGroup.classList.toggle('hidden', !flow);
        videoDialogueLabel.textContent = flow
            ? `${normalizeCharacterTag(flowCharacterInput.value)} speaks one short line on camera`
            : 'Traveler persona speaks one short line on camera';
    }

    // ---------- Image model field ----------
    function imageProviderKey(provider) {
        return provider === 'gemini' ? 'gemini' : 'openai';
    }

    function defaultImageModelFor(provider) {
        return imageProviderKey(provider) === 'gemini'
            ? GEMINI_DEFAULT_IMAGE_MODEL
            : OPENAI_DEFAULT_IMAGE_MODEL;
    }

    // Must run before the field is re-pointed at another provider, otherwise
    // the value typed for the old provider is lost (or worse, attributed to
    // the new one).
    function captureImageModelField() {
        if (imageModelProvider) {
            imageModelByProvider[imageModelProvider] = imageModelInput.value.trim();
        }
    }

    function renderImageModelField() {
        const key = imageProviderKey(providerSelect.value);
        imageModelProvider = key;
        imageModelInput.value = imageModelByProvider[key] || '';

        const fallback = defaultImageModelFor(key);
        imageModelInput.placeholder = fallback;
        imageModelHint.textContent = `Any model your endpoint supports. Leave empty to use ${fallback}.`;

        imageModelSuggestions.innerHTML = '';
        for (const id of IMAGE_MODEL_SUGGESTIONS[key] || []) {
            const opt = document.createElement('option');
            opt.value = id;
            imageModelSuggestions.appendChild(opt);
        }
    }

    function getSelectedImageModel(provider) {
        captureImageModelField();
        const key = imageProviderKey(provider);
        return imageModelByProvider[key] || defaultImageModelFor(key);
    }

    function populateModelSelect(selectEl, modelIds, selected, fallback) {
        const ids = (modelIds && modelIds.length) ? modelIds : [fallback];
        selectEl.innerHTML = '';
        for (const id of ids) {
            const opt = document.createElement('option');
            opt.value = id;
            opt.textContent = id;
            selectEl.appendChild(opt);
        }
        selectEl.value = selected && ids.includes(selected) ? selected : ids[0];
    }

    function updateImageSettingsVisibility() {
        const provider = providerSelect.value;
        const imagesAvailable = provider !== 'copilot';
        const enabled = imagesAvailable && enableImagesToggle.checked;

        const switchContainer = enableImagesToggle.closest('.switch-container');
        if (switchContainer) {
            switchContainer.style.display = imagesAvailable ? 'flex' : 'none';
        }

        if (enabled) {
            imageSettingsAccordion.style.display = 'flex';
        } else {
            imageSettingsAccordion.style.display = 'none';
            imageSettingsPanel.style.display = 'none';
            imageSettingsAccordion.classList.remove('active');
        }

        // Search grounding is a Gemini-only tool. Leaving the checkboxes visible
        // on other providers implies they do something, and they don't.
        const groundingSupported = provider === 'gemini';
        groundingGroup.classList.toggle('hidden', !groundingSupported);
        groundingHint.classList.toggle('hidden', groundingSupported);
        if (!groundingSupported) {
            groundingHint.textContent = 'Google Search grounding is only available on the Gemini provider.';
        }

        updateReferenceSupportHint();
    }

    // Reference images ride along as extra input to the model. Gemini takes them
    // inline; OpenAI-compatible endpoints only accept them on /images/edits,
    // which not every endpoint implements.
    function updateReferenceSupportHint() {
        const provider = providerSelect.value;
        const count = userReferenceImages.length;
        const photosNote = currentPlaceInfo && Array.isArray(currentPlaceInfo.photos) && currentPlaceInfo.photos.length
            ? `${currentPlaceInfo.photos.length} photo${currentPlaceInfo.photos.length === 1 ? '' : 's'} found on this page.`
            : 'No photos detected on this page yet.';
        placePhotosHint.textContent = `Pulls photos off the Maps page so the result resembles the real venue. ${photosNote}`;

        const used = count ? `Using ${count} file${count === 1 ? '' : 's'} (max ${MAX_REFERENCE_IMAGES}). ` : '';
        referenceImagesHint.textContent = provider === 'gemini'
            ? `${used}Sent inline to the image model.`
            : `${used}Sent via /images/edits; endpoints without that route fall back to a text-only prompt.`;
    }

    function updatePolishLabel() {
        polishValueEl.textContent = polishLevelForValue(polishLevelInput.value).label;
    }

    function polishLevelForValue(raw) {
        const pct = Math.min(100, Math.max(0, parseInt(raw, 10) || 0));
        return POLISH_LEVELS[Math.round((pct / 100) * (POLISH_LEVELS.length - 1))];
    }

    function updateThinkingHint() {
        const provider = providerSelect.value;
        thinkingHint.textContent = provider === 'gemini'
            ? 'Sent as a Gemini thinking budget. Dropped automatically if the model rejects it.'
            : 'Sent as reasoning_effort. Dropped automatically if the endpoint rejects it.';
    }

    function updateImgbbVisibility() {
        imgbbKeyGroup.classList.toggle('hidden', !uploadToImgbbInput.checked);
    }

    function updateProviderVisibility() {
        const provider = providerSelect.value;
        geminiSection.classList.toggle('hidden', provider !== 'gemini');
        openaiSection.classList.toggle('hidden', provider !== 'openai');
        copilotSection.classList.toggle('hidden', provider !== 'copilot');

        const labels = { gemini: 'Gemini AI', openai: 'OpenAI', copilot: 'Copilot Proxy' };
        loader.textContent = `Generating with ${labels[provider] || 'AI'}...`;
        updateThinkingHint();
    }

    applyPreferences();

    // Persona drives the video's camera and action; the rest change its framing
    // the same way they change the image, plus the video's own settings.
    const VIDEO_PROMPT_INPUTS = [
        personaStyleSelect, sentimentSelect, aspectRatioSelect, imageStyleSelect, signStyleSelect, languageModeSelect,
        videoTargetSelect, videoDurationSelect, videoAspectSelect, videoDialogueInput, flowCharacterInput
    ];

    [
        providerSelect, sentimentSelect, personaStyleSelect, languageModeSelect, lengthSelect,
        imageCountInput, imageQualitySelect, aspectRatioSelect, imageStyleSelect, signStyleSelect,
        enableImagesToggle, thinkingLevelSelect, includeThoughtsInput,
        useWebGroundingInput, useImageGroundingInput, userVibeInput,
        openaiModelSelect, copilotModelSelect,
        variantCountSelect, polishLevelInput, avoidRepeatsInput, varyImagesInput,
        usePlacePhotosInput, stripMetadataInput, autoDownloadImagesInput, uploadToImgbbInput,
        videoTargetSelect, videoDurationSelect, videoAspectSelect, videoDialogueInput, flowCharacterInput
    ].forEach(el => {
        el.addEventListener('change', () => {
            if (el === providerSelect) {
                captureImageModelField();
                updateProviderVisibility();
                renderImageModelField();
                updateImageSettingsVisibility();
                if (providerSelect.value === 'copilot' && copilotApiKeyInput.value.trim()) {
                    loadCopilotModels();
                } else if (providerSelect.value === 'openai' && openaiApiKeyInput.value.trim()) {
                    loadOpenaiModels();
                }
            } else if (el === enableImagesToggle) {
                updateImageSettingsVisibility();
            } else if (el === uploadToImgbbInput) {
                updateImgbbVisibility();
            } else if (el === flowCharacterInput) {
                flowCharacterInput.value = normalizeCharacterTag(flowCharacterInput.value);
            }
            if (el === sentimentSelect) updateSentimentHint();
            if (el === videoTargetSelect) renderVideoDurationOptions();
            if (el === videoDurationSelect) {
                const target = videoTargetSelect.value;
                videoDurationByTarget[target] = videoDurationFor(target, videoDurationSelect.value);
            }
            if (el === videoTargetSelect || el === flowCharacterInput) updateVideoSettingsVisibility();
            if (VIDEO_PROMPT_INPUTS.indexOf(el) !== -1) refreshVideoPrompt();
            savePreferences();
        });
    });

    polishLevelInput.addEventListener('input', updatePolishLabel);

    // Corrections live on the place itself, so they follow it into the prompts,
    // the signboard and the history.
    businessTypeSelect.addEventListener('change', () => {
        if (!currentPlaceInfo) return;
        currentPlaceInfo.businessKey = businessTypeSelect.value;
        delete currentPlaceInfo.signItems;
        renderBusinessType(currentPlaceInfo);
        refreshVideoPrompt();
    });
    signLocationInput.addEventListener('input', () => {
        if (!currentPlaceInfo) return;
        currentPlaceInfo.signLocation = PlaceFacts.stripPlusCodes(signLocationInput.value);
        refreshVideoPrompt();
    });
    signItemsInput.addEventListener('input', () => {
        if (!currentPlaceInfo) return;
        currentPlaceInfo.signItems = signItemsInput.value.trim();
        refreshVideoPrompt();
    });

    for (const { button, text } of PlaceFacts.NOTE_STARTERS) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'variant-tab';
        chip.textContent = button;
        chip.addEventListener('click', () => {
            const before = userVibeInput.value.replace(/\s+$/, '');
            userVibeInput.value = `${before}${before ? '\n' : ''}${text}`;
            userVibeInput.focus();
            savePreferences();
        });
        noteStarters.appendChild(chip);
    }

    // Ctrl/Cmd+Enter generates from the settings, including while typing notes
    // about the visit - but not from inside the results, where it
    // would throw away edits to the review or the prompts without asking.
    document.addEventListener('keydown', (event) => {
        if (resultsCard.contains(event.target)) return;
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !generateBtn.disabled) {
            event.preventDefault();
            generateBtn.click();
        }
    });

    imageModelInput.addEventListener('input', captureImageModelField);
    imageModelInput.addEventListener('change', () => {
        captureImageModelField();
        savePreferences();
    });

    geminiModelInput.addEventListener('change', savePreferences);

    imgbbApiKeyInput.addEventListener('change', () => {
        imgbbApiKey = imgbbApiKeyInput.value.trim() || DEFAULT_IMGBB_API_KEY;
        chrome.storage.local.set({ imgbbApiKey: imgbbApiKeyInput.value.trim() });
    });

    referenceImagesInput.addEventListener('change', async () => {
        const files = Array.from(referenceImagesInput.files || []).slice(0, MAX_REFERENCE_IMAGES);
        try {
            userReferenceImages = await Promise.all(files.map(async (file) => ({
                mimeType: file.type || 'image/png',
                data: await blobToBase64(file)
            })));
        } catch (err) {
            userReferenceImages = [];
            showError(`Could not read reference images: ${err.message}`);
        }
        updateReferenceSupportHint();
    });

    openaiBaseUrlInput.addEventListener('change', () => {
        chrome.storage.local.set({ openaiBaseUrl: openaiBaseUrlInput.value.trim() });
        savePreferences();
        if (openaiApiKeyInput.value.trim()) loadOpenaiModels();
    });
    openaiTemperatureInput.addEventListener('input', () => {
        const t = parseFloat(openaiTemperatureInput.value);
        openaiTempValueEl.textContent = (isNaN(t) ? 0.7 : t).toFixed(1);
    });
    openaiTemperatureInput.addEventListener('change', savePreferences);
    reloadOpenaiModelsBtn.addEventListener('click', loadOpenaiModels);

    copilotTemperatureInput.addEventListener('input', () => {
        const t = parseFloat(copilotTemperatureInput.value);
        copilotTempValueEl.textContent = (isNaN(t) ? 0.2 : t).toFixed(1);
    });
    copilotTemperatureInput.addEventListener('change', savePreferences);
    reloadCopilotModelsBtn.addEventListener('click', loadCopilotModels);

    // ---------- API key persistence ----------
    function activeProviderKeyInput() {
        const provider = providerSelect.value;
        return provider === 'openai' ? openaiApiKeyInput
            : provider === 'copilot' ? copilotApiKeyInput
            : apiKeyInput;
    }

    chrome.storage.local.get(['geminiApiKey', 'openaiApiKey', 'openaiBaseUrl', 'copilotApiKey', 'imgbbApiKey', KEEP_PANEL_KEY], (result) => {
        if (result.geminiApiKey) apiKeyInput.value = result.geminiApiKey;
        if (result.openaiApiKey) openaiApiKeyInput.value = result.openaiApiKey;
        if (result.openaiBaseUrl) openaiBaseUrlInput.value = result.openaiBaseUrl;
        if (result.copilotApiKey) copilotApiKeyInput.value = result.copilotApiKey;
        if (result.imgbbApiKey) {
            imgbbApiKeyInput.value = result.imgbbApiKey;
            imgbbApiKey = result.imgbbApiKey;
        }

        // Lives in chrome.storage (not the localStorage prefs) because the
        // service worker has to read it too. Off unless explicitly turned on.
        keepPanelOpenInput.checked = result[KEEP_PANEL_KEY] === true;

        // Settings are a one-time job; once the active provider has a key, the
        // panel opens straight onto the generation controls.
        setAccordionOpen(apiSettingsAccordion, !activeProviderKeyInput().value.trim());

        if (providerSelect.value === 'openai' && openaiApiKeyInput.value.trim()) loadOpenaiModels();
        if (providerSelect.value === 'copilot' && copilotApiKeyInput.value.trim()) loadCopilotModels();
    });

    keepPanelOpenInput.addEventListener('change', () => {
        chrome.storage.local.set({ [KEEP_PANEL_KEY]: keepPanelOpenInput.checked });
        setFollowActiveTab(keepPanelOpenInput.checked);
    });

    apiKeyInput.addEventListener('change', (e) => {
        chrome.storage.local.set({ geminiApiKey: e.target.value });
    });
    openaiApiKeyInput.addEventListener('change', (e) => {
        chrome.storage.local.set({ openaiApiKey: e.target.value });
        if (e.target.value.trim()) loadOpenaiModels();
    });
    copilotApiKeyInput.addEventListener('change', (e) => {
        chrome.storage.local.set({ copilotApiKey: e.target.value });
        if (e.target.value.trim()) loadCopilotModels();
    });

    function getOpenaiBaseUrl() {
        return (openaiBaseUrlInput.value.trim() || OPENAI_DEFAULT_BASE_URL).replace(/\/+$/, '');
    }

    function parseModelList(data) {
        const list = Array.isArray(data?.data) ? data.data
                   : Array.isArray(data?.models) ? data.models
                   : Array.isArray(data) ? data
                   : [];
        return list
            .map(m => typeof m === 'string' ? m : m?.id || m?.name)
            .filter(Boolean);
    }

    async function loadModelsInto(selectEl, statusEl, url, apiKey, fallbackModel) {
        if (!apiKey) {
            statusEl.textContent = 'Enter API key to load models.';
            return;
        }
        statusEl.textContent = 'Loading models...';
        try {
            const response = await fetch(url, {
                headers: { 'Authorization': `Bearer ${apiKey}` }
            });
            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                throw new Error(errData.error?.message || errData.error || `HTTP ${response.status}`);
            }
            const ids = parseModelList(await response.json());
            if (!ids.length) {
                statusEl.textContent = 'No models returned. Using default.';
                populateModelSelect(selectEl, [fallbackModel], fallbackModel, fallbackModel);
                return;
            }
            const previous = selectEl.value;
            const selected = ids.includes(previous) ? previous
                           : ids.includes(fallbackModel) ? fallbackModel
                           : ids[0];
            populateModelSelect(selectEl, ids, selected, fallbackModel);
            statusEl.textContent = `Loaded ${ids.length} model${ids.length === 1 ? '' : 's'}.`;
            savePreferences();
        } catch (err) {
            statusEl.textContent = `Failed to load models: ${err.message}`;
        }
    }

    function loadOpenaiModels() {
        return loadModelsInto(
            openaiModelSelect,
            openaiModelsStatus,
            `${getOpenaiBaseUrl()}/models`,
            openaiApiKeyInput.value.trim(),
            OPENAI_DEFAULT_MODEL
        );
    }

    function loadCopilotModels() {
        return loadModelsInto(
            copilotModelSelect,
            copilotModelsStatus,
            `${COPILOT_BASE_URL}/models`,
            copilotApiKeyInput.value.trim(),
            COPILOT_DEFAULT_MODEL
        );
    }

    function showError(msg) {
        statusMessage.textContent = msg;
        statusMessage.classList.remove('hidden');
    }

    // ---------- Map scraping ----------
    // Runs in the Maps page via executeScript, so it must stay self-contained.
    // Google rotates its obfuscated class names, so every field tries a chain of
    // strategies and records what it could not find rather than inventing a value.
    function scrapePlaceDOM() {
        const missing = [];

        // Maps renders Material icons as private-use-area glyphs inside the same
        // text nodes as the labels. Left in, they reach the model as tofu boxes.
        function clean(text) {
            return (text || '').replace(/[\uE000-\uF8FF]/g, '').replace(/\s+/g, ' ').trim();
        }

        function firstText(root, selectors) {
            for (const sel of selectors) {
                const el = root.querySelector(sel);
                const text = el ? clean(el.innerText) : '';
                if (text) return text;
            }
            return '';
        }

        try {
            const h1Elements = Array.from(document.querySelectorAll('h1'));
            const validH1s = h1Elements.filter(el => {
                if (el.offsetParent === null) return false;
                const text = el.innerText.trim();
                if (!text || text === 'Results' || text === 'Top results' || text === 'Search results') return false;
                return true;
            });

            const nameEl = validH1s.find(el => el.classList.contains('fontHeadlineLarge') || el.classList.contains('DUwDvf')) || validH1s[0];
            const name = nameEl ? clean(nameEl.innerText) : '';
            if (!name) return { error: 'No specific place opened. Please click on a single place from the results.' };

            // Scope everything to the detail pane so search-result siblings don't
            // bleed into the extracted data.
            let detailPane = document;
            if (nameEl) {
                let parent = nameEl.parentElement;
                while (parent && parent !== document.body) {
                    if (parent.getAttribute('role') === 'main' || parent.querySelector('button[data-tooltip="Copy address"]')) {
                        detailPane = parent;
                        break;
                    }
                    parent = parent.parentElement;
                }
            }

            // --- address ---
            let address = '';
            const addressBtn = detailPane.querySelector('button[data-tooltip="Copy address"], button[data-item-id="address"]')
                || Array.from(detailPane.querySelectorAll('button')).find(b => (b.getAttribute('aria-label') || '').includes('Address:'));
            if (addressBtn) {
                const label = addressBtn.getAttribute('aria-label') || '';
                address = label.includes('Address:')
                    ? clean(label.split('Address:')[1])
                    : clean(addressBtn.innerText);
            }
            if (!address) address = firstText(detailPane, ['.fontBodyMedium.mgr77e', '.Io6YTe', '.W4Eejd']);
            if (!address) { address = 'Address not found'; missing.push('address'); }

            // --- rating and review count ---
            let rating = '';
            let ratingValue = null;
            let reviewCount = null;
            const ratingEl = detailPane.querySelector('div.fontDisplayLarge, span[aria-label*="stars"], span[aria-label*="star"], div[aria-label*="stars"]');
            if (ratingEl) {
                rating = clean(ratingEl.getAttribute('aria-label') || ratingEl.innerText);
                const num = (rating.match(/(\d+[.,]\d+|\d+)/) || [])[0];
                if (num) ratingValue = parseFloat(num.replace(',', '.'));
            }
            if (ratingValue === null) missing.push('rating');

            const countEl = Array.from(detailPane.querySelectorAll('button, span'))
                .find(el => /^[\d,.\s]+\s*(reviews?|ratings?)$/i.test((el.innerText || '').trim()));
            if (countEl) {
                const digits = (countEl.innerText.match(/[\d,.]+/) || [''])[0].replace(/[.,]/g, '');
                if (digits) reviewCount = parseInt(digits, 10);
            }

            // --- category ---
            let category = firstText(detailPane, ['button[jsaction="pane.rating.category"]', '.DkEaL']);
            if (!category) {
                const possibleCat = Array.from(detailPane.querySelectorAll('button'))
                    .find(b => (b.innerText || '').includes('\u00b7') && b.innerText.length < 40);
                if (possibleCat) category = clean(possibleCat.innerText);
            }
            if (!category) { category = 'Not specified'; missing.push('category'); }

            // --- price level ---
            let priceLevel = '';
            const priceEl = Array.from(detailPane.querySelectorAll('span, button'))
                .find(el => {
                    const label = el.getAttribute('aria-label') || '';
                    if (/price/i.test(label)) return true;
                    const text = (el.innerText || '').trim();
                    return /^[$\u20ac\u00a3\u00a5\u09f3]{1,4}$/.test(text) || /^[$\u20ac\u00a3\u00a5\u09f3]+\s*\d+[\u2013-]/.test(text);
                });
            if (priceEl) priceLevel = clean(priceEl.getAttribute('aria-label') || priceEl.innerText);

            // --- open state / hours ---
            let openState = '';
            const hoursEl = detailPane.querySelector('[data-item-id*="oh"], .OqCZI, .o0Svhf')
                || Array.from(detailPane.querySelectorAll('span, div'))
                    .find(el => /^(open|closed|opens|closes|temporarily closed|permanently closed)\b/i.test((el.innerText || '').trim()));
            if (hoursEl) {
                openState = clean(hoursEl.innerText);
                // The hours element usually contains the whole week's table after
                // the status line; keep only the status.
                const dayCut = openState.search(/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)/);
                if (dayCut > 0) openState = openState.slice(0, dayCut).trim();
                openState = openState.replace(/[\u00b7,;]\s*$/, '').slice(0, 80).trim();
                if (/^(open|closed|opens|closes)/i.test(openState) === false && openState.length > 40) openState = '';
            }

            // --- amenity / highlight chips ---
            const amenities = Array.from(detailPane.querySelectorAll('[data-item-id^="place-info-links"], .CK16pd, .LTs0Rc'))
                .map(el => clean(el.getAttribute('aria-label') || el.innerText))
                .filter(t => t && t.length < 60);

            // --- website / phone ---
            const websiteEl = detailPane.querySelector('a[data-item-id="authority"], [data-item-id="authority"]');
            const website = websiteEl ? clean(websiteEl.getAttribute('href') || websiteEl.innerText) : '';
            const phoneEl = detailPane.querySelector('[data-item-id^="phone"]');
            const phone = phoneEl ? clean((phoneEl.getAttribute('aria-label') || phoneEl.innerText || '').replace('Phone:', '')) : '';

            // --- visitor reviews ---
            // Maps keeps both a truncated and an expanded copy of each review in
            // the DOM, so collapse them and keep the fuller text. Owner replies
            // reuse the review text class; they are the business talking, not a
            // visitor, so they are skipped.
            function isOwnerReply(el) {
                if (el.closest('.CDe7pd')) return true;
                const header = el.parentElement && el.parentElement.firstElementChild;
                return Boolean(header && header !== el && /response from the owner/i.test(header.textContent || ''));
            }
            // Each review card carries its own "N stars" image; the stars tell
            // the model which complaints come from unhappy visitors.
            function starsOf(el) {
                const card = el.closest('[data-review-id]');
                const starEl = card && card.querySelector('[role="img"][aria-label*="star" i]');
                const n = starEl ? parseInt((starEl.getAttribute('aria-label') || '').trim(), 10) : NaN;
                return n >= 1 && n <= 5 ? n : null;
            }
            // "2 months ago" / "২ মাস আগে", next to the stars. Newer reviews say
            // more about the shop as it is now, so they go to the model first.
            function ageOf(el) {
                const card = el.closest('[data-review-id]');
                if (!card) return '';
                const span = Array.from(card.querySelectorAll('span'))
                    .find(s => !s.children.length && s.textContent.length < 30 && /(\bago|আগে)\s*$/.test(s.textContent));
                return span ? clean(span.textContent) : '';
            }
            function ageInDays(age) {
                const units = [[/minute|hour|মিনিট|ঘণ্টা|ঘন্টা/i, 0], [/day|দিন/i, 1], [/week|সপ্তাহ/i, 7], [/month|মাস/i, 30], [/year|বছর/i, 365]];
                const unit = units.find(([pattern]) => pattern.test(age));
                if (!unit) return Infinity;
                const digits = age.replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d));
                return unit[1] * (parseInt(digits, 10) || 1);
            }
            const reviewEls = detailPane.querySelectorAll('.MyEned, .wiI7pd, [data-review-id] .wiI7pd');
            const bestByOpening = new Map();
            for (const el of reviewEls) {
                if (isOwnerReply(el)) continue;
                const text = clean(el.innerText).replace(/\s*[.\u2026]*\s*More$/i, '').trim();
                if (!text) continue;
                const key = text.slice(0, 60).toLowerCase();
                const existing = bestByOpening.get(key);
                if (!existing || existing.text.length < text.length) {
                    bestByOpening.set(key, { text, stars: starsOf(el) || (existing ? existing.stars : null), age: ageOf(el) || (existing ? existing.age : '') });
                }
            }
            const newest = Array.from(bestByOpening.values())
                .map((r, i) => ({ ...r, i, days: ageInDays(r.age) }))
                .sort((a, b) => (a.days === b.days ? a.i - b.i : a.days - b.days))
                .slice(0, 12);
            const reviews = newest.map(r => {
                const tag = [r.stars ? `${r.stars}\u2605` : '', r.age].filter(Boolean).join(', ');
                return tag ? `[${tag}] ${r.text}` : r.text;
            });
            const reviewStars = newest.map(r => r.stars).filter(Boolean);
            if (!reviews.length) missing.push('visitor reviews');

            // --- "People often mention" topics ---
            // The review filter chips are Google's own count of what visitors
            // talk about - the best signal for a place's signature dish or view.
            const topics = Array.from(detailPane.querySelectorAll('[role="radiogroup"] [role="radio"][aria-label], button[aria-label*="mentioned in"]'))
                .map(el => /^(.+?),\s*mentioned in ([\d,.]+) reviews?$/i.exec(clean(el.getAttribute('aria-label'))))
                .filter(Boolean)
                .map(m => ({ label: m[1], count: parseInt(m[2].replace(/[.,]/g, ''), 10) || 0 }))
                .filter((t, i, arr) => arr.findIndex(o => o.label.toLowerCase() === t.label.toLowerCase()) === i)
                .sort((a, b) => b.count - a.count)
                .slice(0, 10)
                .map(t => `${t.label} (${t.count})`);

            // --- photos, for use as image references ---
            // Maps serves thumbnails with a "=w123-h456" size suffix; request a
            // larger render so the reference is actually usable.
            const photos = Array.from(detailPane.querySelectorAll('img'))
                .map(img => img.src || '')
                .filter(src => /googleusercontent\.com|ggpht\.com/.test(src))
                .filter(src => !/=s\d{1,2}(-|$)/.test(src))
                .map(src => src.replace(/=w\d+-h\d+.*$/, '=w800-h800').replace(/=s\d+(-.*)?$/, '=s800'))
                .filter((src, i, arr) => arr.indexOf(src) === i)
                .slice(0, 6);

            return {
                name, address, rating, ratingValue, reviewCount, category,
                priceLevel, openState, amenities, website, phone, reviews, reviewStars, topics, photos,
                missing
            };
        } catch (e) {
            return { error: e.toString() };
        }
    }

    function placeKeyOf(info) {
        if (!info) return null;
        // History saved before Plus Codes were dropped still carries them.
        return `${info.name || ''}|${PlaceFacts.stripPlusCodes(info.address)}`;
    }

    // Maps puts the Plus Code in the address line. Nobody writes one in a
    // review or paints one on a sign, so it goes no further than this.
    function cleanScrapedAddress(data) {
        if (!data.address || data.address === 'Address not found') return;
        data.address = PlaceFacts.stripPlusCodes(data.address);
        if (data.address) return;
        data.address = 'Address not found';
        data.missing = (Array.isArray(data.missing) ? data.missing : []).concat('address');
    }

    // The type picked in the place card wins; otherwise the shop's name decides.
    function businessOf(info) {
        const resolved = PlaceFacts.resolveBusiness(info);
        const picked = info && PlaceFacts.businessType(info.businessKey);
        return picked ? { ...resolved, type: picked, source: 'you', conflict: false } : resolved;
    }

    function businessLabel(business) {
        // With no known trade, the Maps category is still better than "Shop".
        return business.type === PlaceFacts.GENERAL && business.category ? business.category : business.type.label;
    }

    function signLocationOf(info) {
        if (!info) return '';
        if (typeof info.signLocation === 'string') return info.signLocation;
        return info.address && info.address !== 'Address not found' ? PlaceFacts.areaOf(info.address) : '';
    }

    function signItemsOf(info) {
        return info && typeof info.signItems === 'string' ? info.signItems : businessOf(info).type.items;
    }

    function renderBusinessType(info) {
        const business = businessOf(info);
        const fragment = document.createDocumentFragment();
        for (const type of PlaceFacts.BUSINESS_TYPES.concat(PlaceFacts.GENERAL)) {
            const option = document.createElement('option');
            option.value = type.key;
            option.textContent = type === PlaceFacts.GENERAL ? 'Other / not sure' : type.label;
            fragment.appendChild(option);
        }
        businessTypeSelect.replaceChildren(fragment);
        businessTypeSelect.value = business.type.key;

        const maps = business.category ? ` Google Maps says "${business.category}".` : '';
        businessTypeHint.textContent = business.source === 'you' ? `Set by you.${maps}`
            : business.source === 'enterprise' ? `Guessed from "Enterprise" in the name.${maps} Change it if the shop sells something else.`
            : business.source === 'name' ? `Worked out from the name.${maps}${business.conflict ? ' Check which one is right.' : ''}`
            : business.source === 'category' ? 'From the Google Maps category, which is often wrong. Check it.'
            : 'The name does not say. Pick the closest type.';
        businessTypeHint.style.color = business.conflict ? '#b06000' : '';

        signLocationInput.value = signLocationOf(info);
        signItemsInput.value = signItemsOf(info);
    }

    function switchNotesTo(key) {
        if (key === notesPlaceKey) return;
        if (notesPlaceKey) notesByPlace.set(notesPlaceKey, userVibeInput.value);
        // Typed before the place was read: those notes are about this place.
        const typedEarly = notesPlaceKey ? '' : userVibeInput.value;
        notesPlaceKey = key;
        userVibeInput.value = notesByPlace.get(key) || typedEarly;
        savePreferences();
    }

    function renderPlaceCard(data) {
        placeNameEl.textContent = data.name;
        placeAddressEl.textContent = data.address;

        const chips = [];
        if (data.category && data.category !== 'Not specified') chips.push(data.category);
        if (data.ratingValue !== null && data.ratingValue !== undefined) {
            chips.push(data.reviewCount ? `${data.ratingValue}★ (${data.reviewCount.toLocaleString()})` : `${data.ratingValue}★`);
        }
        if (data.priceLevel) chips.push(data.priceLevel);
        if (data.openState) chips.push(data.openState);
        if (Array.isArray(data.photos) && data.photos.length) chips.push(`${data.photos.length} photos`);

        placeMetaEl.innerHTML = '';
        for (const chip of chips) {
            const span = document.createElement('span');
            span.className = 'badge';
            span.textContent = chip;
            placeMetaEl.appendChild(span);
        }

        // Say what could not be read instead of silently passing blanks to the
        // model, which is how "Address not found" ends up inside a review.
        const missing = Array.isArray(data.missing) ? data.missing : [];
        if (missing.length) {
            placeGapsEl.textContent = `Could not read: ${missing.join(', ')}. The review will work around it.`;
            placeGapsEl.classList.remove('hidden');
        } else {
            placeGapsEl.classList.add('hidden');
        }
    }

    // Which tab this panel reads from.
    // - Default (Maps only): the panel is tab-scoped. It exists only on the
    //   Maps tab it was opened from and Chrome hides it on every other tab, so
    //   it stays bound to that tab. Events about other tabs belong to other
    //   tabs' panels; reacting to them would scrape a tab this panel is not on.
    // - "Keep open on all tabs": one panel that follows the active tab of its
    //   window, as before.
    let followActiveTab = false;
    let ownTabId = null;
    let ownWindowId = null;
    let panelTabId = null;
    let pendingPlace = null;
    let rescanTimer = null;
    // The last URL that produced a confirmed place, and how many follow-up
    // reads a place change has had while the Maps pane was still updating.
    let lastScannedUrl = '';
    let settleRetries = 0;
    const MAX_SETTLE_RETRIES = 3;

    async function activeTabInThisWindow() {
        for (const query of [{ active: true, currentWindow: true }, { active: true, lastFocusedWindow: true }]) {
            try {
                const [tab] = await chrome.tabs.query(query);
                if (tab) return tab;
            } catch (_) {}
        }
        return null;
    }

    const panelReady = (async () => {
        try {
            const stored = await chrome.storage.local.get([KEEP_PANEL_KEY]);
            followActiveTab = stored[KEEP_PANEL_KEY] === true;
        } catch (_) {}
        // Opened from a toolbar click on its tab, so that tab is active now.
        const tab = await activeTabInThisWindow();
        if (tab) {
            ownTabId = tab.id;
            ownWindowId = tab.windowId;
            panelTabId = tab.id;
        }
    })();

    function setFollowActiveTab(follow) {
        followActiveTab = follow;
        // Switching back to a bound panel binds it to the tab it is showing now.
        if (!follow && panelTabId !== null) ownTabId = panelTabId;
    }

    async function getPanelTab() {
        await panelReady;
        if (!followActiveTab && ownTabId !== null) {
            try {
                return await chrome.tabs.get(ownTabId);
            } catch (_) {
                return null;
            }
        }
        return activeTabInThisWindow();
    }

    // Panning or zooming rewrites only the "/@lat,lng,zoom" part of a Maps URL.
    // That is not a new place, and re-reading the page for it costs the Maps
    // tab a full DOM walk on every pan.
    function urlWithoutViewport(url) {
        return String(url || '').replace(/\/@[^/?#]*/, '');
    }

    function urlPlaceName(url) {
        const match = /\/maps\/place\/([^/@?#]+)/.exec(String(url || ''));
        if (!match) return '';
        try {
            return decodeURIComponent(match[1].replace(/\+/g, ' '));
        } catch (_) {
            return '';
        }
    }

    function looseName(text) {
        return String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    }

    // Right after a click the URL already names the new place while the pane
    // still shows the old one. A read in that window would adopt stale data.
    function scrapeMatchesUrl(data, url) {
        const fromUrl = looseName(urlPlaceName(url));
        const fromPage = looseName(data.name);
        if (!fromUrl || !fromPage) return true;
        return fromUrl === fromPage || fromUrl.includes(fromPage) || fromPage.includes(fromUrl);
    }

    function adoptPlace(data) {
        currentPlaceInfo = data;
        pendingPlace = null;
        placeChangedBanner.classList.add('hidden');
        statusMessage.classList.add('hidden');
        generateBtn.disabled = false;
        renderPlaceCard(data);
        renderBusinessType(data);
        switchNotesTo(placeKeyOf(data));
        updateSentimentHint();
        placeCard.classList.remove('hidden');
        updateReferenceSupportHint();
        syncStaleResults();
    }

    // Results on screen for a place other than the one in the place card -
    // a history entry for elsewhere, or a manual re-scan - say so, because
    // Auto-Paste would otherwise drop them into the wrong place's review box.
    function syncStaleResults() {
        const shown = !resultsCard.classList.contains('hidden');
        const target = pendingPlace || currentPlaceInfo;
        const stale = Boolean(shown && resultsPlaceKey && target && placeKeyOf(target) !== resultsPlaceKey);
        if (stale) {
            staleResultsText.textContent = `These results are for "${resultsPlaceInfo ? resultsPlaceInfo.name : 'a previous place'}".`;
        }
        staleResultsBanner.classList.toggle('hidden', !stale);
    }

    // The map came back to the place already in the card, so an open offer
    // to switch is moot.
    function withdrawPlaceOffer() {
        pendingPlace = null;
        placeChangedBanner.classList.add('hidden');
        syncStaleResults();
    }

    // Called once a generation ends: a place change seen while it ran was
    // held back so the results would land for the place they were written for.
    function settlePendingPlace() {
        if (!pendingPlace) return;
        const next = pendingPlace;
        const shown = !resultsCard.classList.contains('hidden');
        if (shown && resultsPlaceKey && placeKeyOf(next) !== resultsPlaceKey) {
            offerPlace(next);
        } else {
            adoptPlace(next);
        }
    }

    function offerPlace(data) {
        // Results are on screen for a different place. Swapping the place out
        // from under the user would strand those results, so ask first.
        pendingPlace = data;
        placeChangedText.textContent = `The map moved to "${data.name}".`;
        placeChangedBanner.classList.remove('hidden');
        const shown = resultsPlaceInfo || currentPlaceInfo;
        staleResultsText.textContent = `These results are for "${shown ? shown.name : 'a previous place'}".`;
        staleResultsBanner.classList.remove('hidden');
    }

    // With the panel pinned open across tabs it has to say why it went quiet,
    // rather than looking like it simply stopped detecting places.
    function markOffMaps(onMaps) {
        offMapsBanner.classList.toggle('hidden', onMaps);
    }

    async function refreshTabContext() {
        const tab = await getPanelTab();
        markOffMaps(Boolean(tab && self.MapsUrl.isMapsUrl(tab.url)));
    }

    async function extractMapData({ auto = false } = {}) {
        const tab = await getPanelTab();
        const onMaps = Boolean(tab && self.MapsUrl.isMapsUrl(tab.url));
        markOffMaps(onMaps);
        if (!onMaps) {
            if (!auto) {
                showError('Please open a location on Google Maps first.');
                generateBtn.disabled = true;
            }
            return;
        }
        panelTabId = tab.id;

        let data;
        try {
            const [injection] = await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                func: scrapePlaceDOM
            });
            data = injection && injection.result;
        } catch (err) {
            if (!auto) showError(`Failed to read map data: ${err.message}`);
            return;
        }

        if (!data) {
            if (!auto) showError('Failed to read map data. Try refreshing the page.');
            return;
        }
        if (data.error) {
            // On an automatic pass this usually just means the user is back on
            // the results list, which is not worth an error banner.
            if (!auto) {
                showError(data.error);
                generateBtn.disabled = true;
            }
            return;
        }

        cleanScrapedAddress(data);

        const matched = scrapeMatchesUrl(data, tab.url);
        if (auto && !matched && settleRetries < MAX_SETTLE_RETRIES) {
            settleRetries++;
            scheduleRescan(1200);
            return;
        }
        settleRetries = 0;

        const newKey = placeKeyOf(data);
        const currentKey = placeKeyOf(currentPlaceInfo);
        // Only a read that really shows this URL's place may vouch for it.
        // After the retries run out on a pane that still shows the old place,
        // leaving the URL unrecorded lets the next update for it read again.
        // A different place that just spells its name unlike the URL counts.
        if (!auto || matched || newKey !== currentKey) lastScannedUrl = tab.url;

        if (auto && newKey === currentKey) {
            if (pendingPlace) withdrawPlaceOffer();
            return;
        }
        if (auto && generating) {
            // Results for the old place are on their way; decide once they land.
            pendingPlace = data;
            return;
        }

        const resultsVisible = !resultsCard.classList.contains('hidden');
        if (auto && resultsVisible && resultsPlaceKey && newKey !== resultsPlaceKey) {
            offerPlace(data);
        } else {
            adoptPlace(data);
        }
    }

    function scheduleRescan(delay = 600) {
        // Maps fires a burst of URL updates while panning; settle before reading.
        clearTimeout(rescanTimer);
        rescanTimer = setTimeout(() => {
            // A hidden panel is a tab-scoped one whose tab is in the background;
            // the active tab belongs to some other panel. It re-reads when shown.
            if (document.visibilityState === 'hidden') return;
            extractMapData({ auto: true });
        }, delay);
    }

    chrome.tabs.onUpdated.addListener(async (tabId, info) => {
        await panelReady;
        if (panelTabId !== null && tabId !== panelTabId) return;
        if (!info.url && info.status !== 'complete') return;
        if (info.url) {
            if (lastScannedUrl && urlWithoutViewport(info.url) === urlWithoutViewport(lastScannedUrl)) return;
            settleRetries = 0;
        }
        refreshTabContext();
        scheduleRescan();
    });

    chrome.tabs.onActivated.addListener(async ({ tabId, windowId }) => {
        await panelReady;
        if (followActiveTab) {
            if (ownWindowId !== null && windowId !== ownWindowId) return;
            panelTabId = tabId;
        } else if (tabId !== ownTabId) {
            // Another tab is in front, so this panel is hidden. Nothing to do.
            return;
        }
        // The banner should flip immediately; the scrape can wait out the debounce.
        refreshTabContext();
        scheduleRescan();
    });

    // A tab-scoped panel coming back into view may have missed a navigation
    // in a hidden moment; re-read rather than trust what was on screen.
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        refreshTabContext();
        scheduleRescan();
    });

    placeChangedReload.addEventListener('click', () => {
        if (!pendingPlace) return;
        adoptPlace(pendingPlace);
        clearResults();
    });

    function clearResults() {
        resultsCard.classList.add('hidden');
        staleResultsBanner.classList.add('hidden');
        reviewOutput.value = '';
        promptOutput.value = '';
        imagesContainer.innerHTML = '';
        variantTabs.innerHTML = '';
        variantTabs.classList.add('hidden');
        thoughtsContainer.classList.add('hidden');
        thoughtsOutput.value = '';
        ratingBadge.classList.add('hidden');
        reviewMeta.textContent = '';
        videoPromptOutput.value = '';
        videoPromptDirty = false;
        videoPromptContainer.classList.add('hidden');
        characterStillOutput.value = '';
        characterStillDirty = false;
        characterStillContainer.classList.add('hidden');
        currentVariants = [];
        activeVariantIndex = 0;
        currentVisual = null;
        currentInsights = null;
        renderInsights();
        resultsPlaceInfo = null;
        resultsPlaceKey = null;
        setImageContext(null);
    }

    extractMapData();

    refreshPlaceBtn.addEventListener('click', () => {
        statusMessage.classList.add('hidden');
        clearResults();
        currentPlaceInfo = null;
        generateBtn.disabled = true;
        placeNameEl.textContent = 'Loading...';
        placeAddressEl.textContent = '';
        placeMetaEl.innerHTML = '';
        placeGapsEl.classList.add('hidden');
        extractMapData();
    });

    // ---------- Prompt construction (shared) ----------
    // The review prompt is the product. It has three sources, each with its own
    // job: the visitor's notes say what this visitor did and felt, the scraped
    // facts say what and where the place is, and the latest reviews say what
    // other people found, good and bad. What others found is always credited to
    // them, never retold as this visitor's own visit.
    // With no notes there is no visit to tell, so the model writes a Local
    // Guide's overview of the place from the other two sources.
    // The same call also returns a small visual brief that the image and
    // video prompts reuse, which keeps all three describing the same place.
    function languageRule(mode) {
        if (mode === 'en') return 'Write the review and the spoken line in English.';
        if (mode === 'local') {
            return 'Write the review and the spoken line in the dominant local language of the address\'s region, in the everyday register locals use on Google Maps (not formal or literary).';
        }
        // Maps shows visitor reviews machine-translated into the browser's
        // language, so they say nothing reliable about what locals write in.
        return 'If the address is in a non-English-speaking region, write the review and the spoken line in its dominant local language, in the everyday register locals use on Google Maps; otherwise use English.';
    }

    // Shared by reviews and overviews: how it sounds, and what it says about
    // where the place is.
    const REVIEW_VOICE_RULES = [
        'Voice',
        '- Sound like a person typing on their phone: everyday spoken words, uneven sentence lengths, straight to the point.',
        '- Say each thing once and stop. No general remarks about why places like this are useful, and no summing-up line.',
        '- In Bangla use everyday cholito speech, with the English words people really use (service, quality, staff). Not literary, newspaper or advertising Bangla. Avoid stock phrases such as "মনে রাখার মতো", "সুবিধা হলো", "এক কথায়", "নিঃসন্দেহে".',
        '- In any language skip marketing filler: "hidden gem", "nestled", "must-visit", "exceeded expectations", "top-notch", "highly recommend", "overall", "in conclusion".',
        '- No em dashes, hashtags, headings or lists. No emojis unless the notes have them.',
        '',
        'Place and location',
        '- The business type given is worked out from the shop\'s name, because Google Maps categories here are often wrong. Never describe the shop as the Maps category when the two differ.',
        '- A serious accusation (short weight, cheating, unsafe goods) from a single reviewer is one person\'s complaint: say "একজন বলেছেন" / "one visitor says", or leave it out.',
        '- Do not write out the shop\'s full name; the review already sits on its page.',
        '- Mention the location at most once, only when it helps, using only the road, market or area names given. Never add a landmark, distance or district.',
        '- Never write a Plus Code, coordinates, a postcode or a link, and never explain how to search for, pin or save the place on the map.'
    ];

    function buildReviewSystemPrompt(options) {
        const { personaStyle, languageMode, polish, userVibe } = options;
        const focus = PERSONA_FOCUS[personaStyle] || PERSONA_FOCUS['Local Guide'];
        const job = userVibe ? [
            'You write a Google Maps review for a customer who went to this place. You get their notes, the facts about the place, and what other visitors wrote. Weave the three into one review in the customer\'s voice.',
            '',
            'What each source is for',
            '- VISITOR\'S NOTES: the heart of the review and the only source for what this customer did, bought, paid, saw or felt. Use every point in them, in the first person, keeping the customer\'s own words and dialect where they work. Keep complaints as well as praise.',
            '- PLACE: what it is, what it deals in, where it is, its listed features. State these as plain facts.',
            '- OTHER VISITORS: fill out the picture with the main good and bad points from their reviews, always credited to them ("অনেকে বলে...", "others mention..."). Say where the customer\'s own experience matches theirs or differs.',
            '- Never turn another person\'s review, or a usual product of this trade, into something this customer saw, bought or felt.',
            '- When the other reviews are mostly bad, the review says so, even if this customer\'s own visit went well.',
            '- Use all three to reach the length asked for. If they run out, stop; never invent to fill space.',
            `- This customer is a ${personaStyle}. When choosing what to bring out, favour: ${focus}.`,
            ...(polish ? [`- ${polish.hint}`] : [])
        ] : [
            `You write an overview of a place for Google Maps the way an experienced Local Guide would: what it is, what people can get there, what works and what does not. Nobody has told you about a visit, so you describe the place, not a visit.`,
            '',
            'What to cover, in whatever order reads best',
            '- What kind of place it is, what it deals in, and which road or market it is on.',
            '- Facilities and price level, when they are listed or visitors mention them.',
            '- What visitors like and what they complain about, credited to them ("অনেকে বলে...", "visitors mention..."), in the same proportion as in their reviews. Do not soften bad reviews or balance them with praise nobody gave.',
            '- Who it suits, or one practical tip, only when it follows from the above.',
            '',
            'Limits',
            '- Use only the place facts and the visitors\' reviews. With no reviews, say nothing about quality, price or service, and keep it short.',
            '- Never write as if you went, bought, ate or felt something there: no "গিয়েছিলাম", "কিনেছি", "আমার ভালো লেগেছে", "I went", "we ordered".',
            `- Favour what a ${personaStyle} would want to know: ${focus}.`
        ];
        return [
            ...job,
            '',
            ...REVIEW_VOICE_RULES,
            `- ${languageRule(languageMode)}`,
            '- Return only the review text itself in "review": no comments about these instructions.'
        ].join('\n');
    }

    // Only include facts the scraper actually found. Feeding "Address not found"
    // or an empty rating to the model invites it to write about the gap.
    function describePlace(placeInfo) {
        const business = businessOf(placeInfo);
        const lines = ['PLACE', `Name: ${placeInfo.name}`];
        const add = (label, value) => { if (value) lines.push(`${label}: ${value}`); };

        add('Business type', businessLabel(business));
        if (business.category && business.category !== businessLabel(business)) {
            add('Google Maps category (often wrong; do not rely on it)', business.category);
        }
        add('Area', signLocationOf(placeInfo));
        add('Usual goods for this type (not confirmed for this place)', signItemsOf(placeInfo));
        add('Price level', placeInfo.priceLevel);
        if (Array.isArray(placeInfo.amenities) && placeInfo.amenities.length) {
            add('Listed features', placeInfo.amenities.slice(0, 8).join(', '));
        }

        const background = [];
        const recentScore = recentReviewScore(placeInfo);
        const addBackground = (label, value) => { if (value) background.push(`${label}: ${value}`); };
        addBackground('Google rating', placeInfo.ratingValue
            ? `${placeInfo.ratingValue}${placeInfo.reviewCount ? ` from ${placeInfo.reviewCount} reviews` : ''}` : '');
        addBackground('Average of the reviews below', recentScore ? `${recentScore.average} from ${recentScore.count}` : '');
        if (Array.isArray(placeInfo.topics) && placeInfo.topics.length) {
            addBackground('What visitors mention most (mentions)', placeInfo.topics.slice(0, 10).join(', '));
        }
        const recent = Array.isArray(placeInfo.reviews) ? placeInfo.reviews : [];
        recent.slice(0, 12).forEach(r => background.push(`- ${PlaceFacts.stripPlusCodes(r.replace(/\s+/g, ' ').slice(0, 350))}`));
        if (background.length) {
            lines.push('', 'OTHER VISITORS (newest review first; their visits, not this customer\'s)', ...background);
        }
        return lines.join('\n');
    }

    // Stars on the reviews Maps is showing; too few of them say nothing.
    function recentReviewScore(info) {
        const stars = info && Array.isArray(info.reviewStars) ? info.reviewStars : [];
        if (stars.length < 3) return null;
        return { count: stars.length, average: Math.round(stars.reduce((a, b) => a + b, 0) / stars.length * 10) / 10 };
    }

    // A review type far from what others report is worth a second look. It stays
    // the visitor's call: their own visit may well have gone differently.
    function updateSentimentHint() {
        const score = recentReviewScore(currentPlaceInfo);
        const type = sentimentSelect.value;
        const clash = Boolean(score && ((score.average <= 2.7 && (type === 'Positive' || type === 'Funny'))
            || (score.average >= 4.3 && type === 'Negative')));
        sentimentHint.textContent = !score ? ''
            : `The ${score.count} latest reviews on the page average ${score.average}\u2605.`
                + (clash ? ' That does not match this type. Pick the one that fits your own visit.' : '');
        sentimentHint.style.color = clash ? '#b06000' : '';
    }

    function clampVariantCount(raw) {
        return Math.max(1, Math.min(3, parseInt(raw, 10) || 1));
    }

    function buildReviewUserPrompt(placeInfo, options, { includeImagePrompt }) {
        const { sentiment, reviewLength, userVibe, variantCount, avoidPhrases } = options;
        const guide = SENTIMENT_GUIDE[sentiment] || SENTIMENT_GUIDE.Positive;
        const count = clampVariantCount(variantCount);
        const sections = [describePlace(placeInfo)];

        if (userVibe) {
            sections.push(`VISITOR'S NOTES (what this customer did and thought)\n${userVibe}`);
        }

        const what = userVibe ? 'review' : 'Local Guide overview';
        const task = [
            'TASK',
            `Write ${count === 1 ? `one ${what}` : `${count} ${what}s`}${userVibe ? ` of type "${sentiment}": ${guide.brief}` : ''}.`,
            `Length: ${LENGTH_GUIDE[reviewLength] || LENGTH_GUIDE.medium}.`,
            userVibe
                ? `Star rating: ${guide.stars}. Give the whole number the notes support; if the notes and the review type disagree, follow the notes.`
                : 'Star rating: 0. An overview has no stars of its own.'
        ];
        if (count > 1) {
            task.push(`Each ${what} must open differently and put things in a different order. They describe the same place, so none may contradict another.`);
        }
        if (Array.isArray(avoidPhrases) && avoidPhrases.length) {
            task.push(`Reviews this visitor wrote recently. Do not reuse their openings, phrasing or structure:\n${avoidPhrases.map(t => `- ${t.slice(0, 160)}`).join('\n')}`);
        }
        sections.push(task.join('\n'));

        if (Array.isArray(placeInfo.reviews) && placeInfo.reviews.length) {
            sections.push([
                `REVIEW ANALYSIS (do this first, then write the ${what} from it)`,
                '- insights.summary: one or two sentences, in the review\'s language, on what other visitors report. Third person ("visitors say..."). Weigh recent reviews more than old ones, and say so plainly when the reviews are mostly bad or disagree.',
                '- insights.good / insights.bad: up to four short points each that the reviews really make, most repeated first. Leave a list empty rather than fill it.',
                `- The ${what} must agree with this analysis: bring in the strongest good and bad points that fit its length.`
            ].join('\n'));
        }

        const visual = [
            'VISUAL BRIEF (always in English; it feeds the photo and video prompts)',
            '- visual.signature: the single most photographable thing this place is known for - a specific dish, drink, view or feature - taken from the business type, what visitors mention most or the visitor reviews. Concrete, under 15 words.',
            '- visual.setting: one sentence on what the space physically looks like - layout, materials, light, typical crowd. Only what the facts support; stay generic for the business type when unknown.',
            '- visual.shots: three distinct photo ideas of this place, each a different subject or angle, each under 20 words.',
            userVibe
                ? '- visual.spoken_line: one natural sentence (12 words max) taken from the visitor\'s notes, in the review\'s language. No hashtags or slogans.'
                : '- visual.spoken_line: an empty string.'
        ];
        if (includeImagePrompt) {
            visual.push('- image_prompt (one per review): a self-contained English photo prompt of 50-100 words matching that review. Lead with the main subject, then the setting, light and time of day, camera position and lens, and mood. Depict only details the facts support. No legible text, signage, logos or menus; people only incidental (from behind or out of focus), never identifiable faces.');
        }
        sections.push(visual.join('\n'));

        const variantShape = includeImagePrompt
            ? '{"review": string, "rating": integer, "image_prompt": string}'
            : '{"review": string, "rating": integer}';
        sections.push([
            'OUTPUT',
            'Return exactly one JSON object and nothing else:',
            `{"insights": {"summary": string, "good": [string], "bad": [string]}, "visual": {"signature": string, "setting": string, "shots": [string, string, string], "spoken_line": string}, "variants": [${variantShape}]}`,
            `"variants" must contain exactly ${count} item${count === 1 ? '' : 's'}. With no visitor reviews, "insights" has an empty summary and empty lists.`
        ].join('\n'));

        return sections.join('\n\n');
    }

    // Gemini structured output. It guarantees the shape, so a long review never
    // comes back as unparseable prose. Uppercase types are the REST enum form.
    function reviewResponseSchema(count, includeImagePrompt) {
        const text = { type: 'STRING' };
        const variantProps = { review: text, rating: { type: 'INTEGER' } };
        const variantRequired = ['review', 'rating'];
        if (includeImagePrompt) {
            variantProps.image_prompt = text;
            variantRequired.push('image_prompt');
        }
        return {
            type: 'OBJECT',
            properties: {
                insights: {
                    type: 'OBJECT',
                    properties: { summary: text, good: { type: 'ARRAY', items: text }, bad: { type: 'ARRAY', items: text } },
                    required: ['summary', 'good', 'bad'],
                    propertyOrdering: ['summary', 'good', 'bad']
                },
                visual: {
                    type: 'OBJECT',
                    properties: {
                        signature: text,
                        setting: text,
                        shots: { type: 'ARRAY', items: text },
                        spoken_line: text
                    },
                    required: ['signature', 'setting', 'shots', 'spoken_line'],
                    propertyOrdering: ['signature', 'setting', 'shots', 'spoken_line']
                },
                variants: {
                    type: 'ARRAY',
                    minItems: count,
                    maxItems: count,
                    items: {
                        type: 'OBJECT',
                        properties: variantProps,
                        required: variantRequired,
                        propertyOrdering: variantRequired.slice()
                    }
                }
            },
            required: ['insights', 'visual', 'variants'],
            propertyOrdering: ['insights', 'visual', 'variants']
        };
    }

    function normalizeVisual(raw) {
        const v = raw && typeof raw === 'object' ? raw : {};
        const text = x => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim() : '');
        return {
            signature: text(v.signature).replace(/[.\s]+$/, ''),
            setting: text(v.setting).replace(/[.\s]+$/, ''),
            shots: (Array.isArray(v.shots) ? v.shots : []).map(text).filter(Boolean).slice(0, 4),
            spokenLine: text(v.spoken_line || v.spokenLine).replace(/^["'\u201c\u201d]+|["'\u201c\u201d]+$/g, '')
        };
    }

    function normalizeInsights(raw) {
        const v = raw && typeof raw === 'object' ? raw : {};
        const text = x => (typeof x === 'string' ? PlaceFacts.stripPlusCodes(x.replace(/\s+/g, ' ').trim()) : '');
        const list = x => (Array.isArray(x) ? x : []).map(text).filter(Boolean).slice(0, 4);
        const insights = { summary: text(v.summary), good: list(v.good), bad: list(v.bad) };
        return insights.summary || insights.good.length || insights.bad.length ? insights : null;
    }

    // Accepts the {"visual", "variants": [...]} shape we ask for, plus the older
    // {"review", "image_prompt"} shape, so a model that ignores the schema still
    // produces something usable.
    function normalizeReviewResult(parsed) {
        const rawVariants = Array.isArray(parsed && parsed.variants) ? parsed.variants
            : Array.isArray(parsed && parsed.reviews) ? parsed.reviews
            : parsed && (parsed.review || parsed.image_prompt) ? [parsed]
            : [];

        const variants = rawVariants
            .map(v => {
                if (typeof v === 'string') return { review: PlaceFacts.dropPlusCodeSentences(v.trim()), rating: null, imagePrompt: '' };
                const review = typeof v.review === 'string' ? v.review.trim()
                    : typeof v.text === 'string' ? v.text.trim() : '';
                const ratingNum = Number(v.rating);
                return {
                    review: PlaceFacts.dropPlusCodeSentences(review),
                    rating: Number.isFinite(ratingNum) && ratingNum >= 1 && ratingNum <= 5 ? Math.round(ratingNum) : null,
                    imagePrompt: typeof v.image_prompt === 'string' ? v.image_prompt.trim() : ''
                };
            })
            .filter(v => v.review);

        if (!variants.length) throw new Error('Model returned no usable review text.');
        return { variants, visual: normalizeVisual(parsed && parsed.visual), insights: normalizeInsights(parsed && parsed.insights) };
    }

    function tryParseJsonText(text) {
        if (!text) throw new Error('Empty response');
        try { return JSON.parse(text); } catch (_) {}
        const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
        try { return JSON.parse(cleaned); } catch (_) {}
        const match = cleaned.match(/\{[\s\S]*\}/);
        if (match) {
            try { return JSON.parse(match[0]); } catch (_) {}
        }
        throw new Error('Could not parse JSON from model response.');
    }

    // ---------- Shared request plumbing ----------
    // An overloaded model (503) or a rate limit (429) is the normal failure
    // mode for hosted image endpoints and it clears on its own, so those are
    // retried rather than surfaced as a dead end.
    const TRANSIENT_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);
    const MAX_TRANSIENT_RETRIES = 3;
    const RETRY_BASE_DELAY_MS = 1500;
    const MAX_RETRY_DELAY_MS = 20000;

    const STATUS_HINTS = {
        401: 'check the API key',
        403: 'the key is not allowed to use this model',
        404: 'no such model or endpoint',
        408: 'request timed out',
        429: 'rate limited',
        500: 'upstream server error',
        502: 'bad gateway',
        503: 'model busy or temporarily unavailable',
        504: 'upstream timed out'
    };

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    function isTransient(error) {
        return Boolean(error && (error.isNetworkError || TRANSIENT_STATUSES.has(error.status)));
    }

    function retryDelayMs(attempt, retryAfter) {
        // Retry-After comes as either seconds or an HTTP date; honour the
        // common numeric form and fall back to the backoff curve otherwise.
        const seconds = parseFloat(retryAfter);
        if (Number.isFinite(seconds) && seconds > 0) return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS);
        return Math.min(RETRY_BASE_DELAY_MS * Math.pow(2, attempt), MAX_RETRY_DELAY_MS);
    }

    async function withRetry(run, onRetry) {
        for (let attempt = 0; ; attempt++) {
            try {
                return await run();
            } catch (error) {
                if (!isTransient(error) || attempt >= MAX_TRANSIENT_RETRIES) {
                    if (isTransient(error) && attempt > 0) {
                        error.message += ` Still failing after ${attempt + 1} attempts.`;
                    }
                    throw error;
                }
                const wait = retryDelayMs(attempt, error.retryAfter);
                if (onRetry) onRetry(attempt + 1, MAX_TRANSIENT_RETRIES, wait);
                await sleep(wait);
            }
        }
    }

    // fetch() rejects with a bare TypeError for offline/DNS/CORS failures;
    // tag those so the retry layer can tell them apart from a bad response.
    async function fetchOrThrow(url, init) {
        try {
            return await fetch(url, init);
        } catch (cause) {
            let host = url;
            try { host = new URL(url, location.href).host; } catch (_) {}
            const error = new Error(`Could not reach ${host} (${cause.message}).`);
            error.isNetworkError = true;
            throw error;
        }
    }

    async function httpError(response, fallback) {
        const errData = await response.json().catch(() => ({}));
        const detail = errData.error?.message
            || (typeof errData.error === 'string' ? errData.error : '')
            || errData.message
            || '';
        const hint = STATUS_HINTS[response.status];
        const suffix = `(HTTP ${response.status}${hint ? ` – ${hint}` : ''})`;
        const error = new Error(`${detail || fallback} ${suffix}`);
        error.status = response.status;
        error.retryAfter = response.headers.get('Retry-After');
        return error;
    }

    // Surfaces backoff in the loader so a slow run doesn't look like a hang.
    function loaderRetryNotice(what) {
        return (attempt, max, wait) => {
            loader.textContent = `${what} busy — retry ${attempt}/${max} in ${Math.ceil(wait / 1000)}s…`;
        };
    }

    async function postJson(url, headers, payload, onRetry) {
        return withRetry(async () => {
            const response = await fetchOrThrow(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...headers },
                body: JSON.stringify(payload)
            });
            if (!response.ok) throw await httpError(response, 'Request failed');
            return response.json();
        }, onRetry);
    }

    // ---------- Optional request parameters ----------
    // The model fields are free text, so any optional knob - thinking, reasoning
    // effort, JSON mode, a response schema, temperature - may be rejected by the
    // model or endpoint behind it. A 400/422 that names a knob sheds that knob
    // and retries; one that only looks like a parameter complaint sheds one
    // knob per retry, in order. What had to be shed is remembered per
    // endpoint+model for a few days,
    // so later requests skip the failed round trip instead of paying it every
    // time (gpt-4o-mini with a reasoning effort, gpt-5 with a temperature, ...).
    const SHED_STORAGE_KEY = 'mapsReviewShedParams';
    const SHED_TTL_MS = 3 * 24 * 60 * 60 * 1000;
    let shedMemory = {};
    try {
        shedMemory = JSON.parse(localStorage.getItem(SHED_STORAGE_KEY) || '{}') || {};
    } catch (_) {
        shedMemory = {};
    }

    function rememberedSheds(scope) {
        const entry = shedMemory[scope];
        if (!entry || !Array.isArray(entry.ids) || Date.now() - entry.at > SHED_TTL_MS) return new Set();
        return new Set(entry.ids);
    }

    function rememberSheds(scope, ids) {
        shedMemory[scope] = { at: Date.now(), ids: Array.from(ids) };
        try {
            localStorage.setItem(SHED_STORAGE_KEY, JSON.stringify(shedMemory));
        } catch (_) {}
    }

    function looksLikeRejectedParam(message) {
        return /thinking|thought|budget|reasoning|schema|response_format|temperature|unsupported|not supported|unrecognized|unknown (name|field|parameter|argument)|invalid.*(parameter|argument|field|value)|extra inputs/i
            .test(message || '');
    }

    // knobs: [{ id, pattern, drop(payload) -> payload }], in shedding order.
    async function postJsonAdaptive(url, headers, payload, knobs, scope) {
        const onRetry = loaderRetryNotice('Model');
        const remembered = rememberedSheds(scope);
        const shed = new Set();
        let current = payload;
        for (const knob of knobs) {
            if (remembered.has(knob.id)) {
                current = knob.drop(current);
                shed.add(knob.id);
            }
        }
        const learned = new Set();
        // A generic complaint ("Request contains an invalid argument.") names
        // no knob, so those go one at a time, in order. Such a guess is only
        // remembered once the response changes after it; if the same error comes
        // straight back, that knob was not the culprit and stays out of memory.
        let guess = null;

        for (;;) {
            try {
                const data = await postJson(url, headers, current, onRetry);
                if (guess) learned.add(guess.id);
                if (learned.size) rememberSheds(scope, new Set([...remembered, ...learned]));
                return data;
            } catch (error) {
                const message = error.message || '';
                if (guess && (error.status !== guess.status || message !== guess.message)) learned.add(guess.id);
                guess = null;
                if (error.status !== 400 && error.status !== 422) throw error;
                const live = knobs.filter(knob => !shed.has(knob.id));
                const named = live.filter(knob => knob.pattern.test(message));
                const victims = named.length ? named
                    : looksLikeRejectedParam(message) && live.length ? [live[0]]
                    : [];
                if (!victims.length) throw error;
                for (const knob of victims) {
                    current = knob.drop(current);
                    shed.add(knob.id);
                    if (named.length) learned.add(knob.id);
                }
                if (!named.length) guess = { id: victims[0].id, status: error.status, message };
            }
        }
    }

    function withoutKey(object, key) {
        const { [key]: _removed, ...rest } = object;
        return rest;
    }

    function withoutGenerationConfigKey(key) {
        return (payload) => ({ ...payload, generationConfig: withoutKey(payload.generationConfig || {}, key) });
    }

    // ---------- Provider: Gemini direct ----------
    // Gemini 3 takes a thinking level (Pro cannot go below "low"); 2.5 takes a
    // token budget, and 2.5 Pro cannot switch thinking off, so its floor is 128.
    function geminiThinkingConfig(model, level, includeThoughts) {
        if (!Object.prototype.hasOwnProperty.call(THINKING_BUDGETS, level)) return null;
        let config;
        if (/^gemini-3/i.test(model)) {
            const pro = /-pro/i.test(model);
            config = { thinkingLevel: pro ? (level === 'medium' || level === 'high' ? 'high' : 'low') : level };
        } else {
            let budget = THINKING_BUDGETS[level];
            if (budget === 0 && /2\.5-pro/i.test(model)) budget = 128;
            config = { thinkingBudget: budget };
        }
        if (includeThoughts) config.includeThoughts = true;
        return config;
    }

    async function generateReviewViaGemini(apiKey, placeInfo, options) {
        const model = ((options.textModel || '').trim() || GEMINI_DEFAULT_MODEL).replace(/^models\//, '');
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const includeImagePrompt = options.enableImages;
        const systemPrompt = buildReviewSystemPrompt(options);
        const userPrompt = buildReviewUserPrompt(placeInfo, options, { includeImagePrompt });

        const payload = {
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            systemInstruction: { parts: [{ text: systemPrompt }] },
            generationConfig: {
                responseMimeType: 'application/json',
                responseSchema: reviewResponseSchema(clampVariantCount(options.variantCount), includeImagePrompt)
            }
        };

        const thinkingConfig = geminiThinkingConfig(model, options.thinkingLevel, options.includeThoughts);
        if (thinkingConfig) payload.generationConfig.thinkingConfig = thinkingConfig;

        // Only knobs actually in the payload, so a blind guess never "drops"
        // something that was not sent.
        const knobs = [
            thinkingConfig && {
                id: `thinking:${options.thinkingLevel}`,
                pattern: /thinking|thought|budget/i,
                drop: withoutGenerationConfigKey('thinkingConfig')
            },
            {
                id: 'schema',
                pattern: /schema|propertyOrdering|minItems|maxItems/i,
                drop: withoutGenerationConfigKey('responseSchema')
            }
        ].filter(Boolean);
        const data = await postJsonAdaptive(endpoint, {}, payload, knobs, `gemini|${model}`);

        const candidate = data?.candidates?.[0];
        const parts = candidate?.content?.parts || [];
        // With includeThoughts the reasoning arrives as sibling parts flagged
        // thought:true; everything else is the answer.
        const thoughts = parts.filter(part => part.thought).map(part => part.text || '').join('\n').trim();
        const text = parts.filter(part => !part.thought).map(part => part.text || '').join('').trim();
        if (!text) {
            const reason = data?.promptFeedback?.blockReason
                || (candidate?.finishReason && candidate.finishReason !== 'STOP' ? candidate.finishReason : '');
            throw new Error(`Gemini model "${model}" returned no text${reason ? ` (${reason})` : ''}.`);
        }

        return { ...normalizeReviewResult(tryParseJsonText(text)), thoughts };
    }

    const collapseSpace = value => String(value == null ? '' : value).replace(/\s+/g, ' ').trim();

    const IMAGE_STYLE_HINTS = {
        photorealistic: 'Photorealistic photograph: natural available light, true-to-life colour, real textures and small imperfections, no CGI or over-processed HDR look',
        cinematic: 'Cinematic photograph: shaped directional light, rich contrast, wide dynamic range, subtle film grain',
        'golden-hour': 'Golden-hour photograph: low warm sun, long soft shadows, gentle haze and glow',
        'night-vibrant': 'Night photograph: practical and neon light sources, deep saturated shadows, clean highlights'
    };
    // Image models garble lettering, so signage and menus come out as noise.
    const IMAGE_GUARD = 'No legible text, logos or watermarks.';
    const REFERENCE_HINT = 'Use the supplied reference photographs for the venue\'s real appearance, materials and layout. Do not reproduce recognisable faces.';

    // The first image is the model's own prompt, untouched. With "vary" on,
    // each further image leads with a different shot - the model's own list
    // for this place when it gave one - and keeps the first prompt as the
    // description of the place, so the batch reads as one visit.
    function composeImagePrompt(promptText, options, index) {
        const base = collapseSpace(promptText).replace(/[.\s]+$/, '');
        const style = IMAGE_STYLE_HINTS[options.imageStyle] || IMAGE_STYLE_HINTS.photorealistic;
        if (!options.varyImages || index === 0) return `${base}. ${style}. ${IMAGE_GUARD}`;
        const shots = Array.isArray(options.shots) ? options.shots : [];
        const shot = (shots[index - 1] || SHOT_VARIATIONS[(index - 1) % SHOT_VARIATIONS.length]).replace(/[.\s]+$/, '');
        return `${shot}. Same place, materials, palette and light as this description: ${base}. ${style}. ${IMAGE_GUARD}`;
    }

    // ---------- Video prompt ----------
    // Composed here rather than asked of the model: switching persona, target,
    // length or aspect rebuilds it instantly and for free, and it still works
    // with image generation off. The place-specific parts come from the
    // model's visual brief (signature detail, setting, spoken line).
    //
    // Two targets:
    // - Google Flow: the person on camera is the user's saved Flow character,
    //   referenced by its tag (default @me), so Flow renders the user - face
    //   included - consistently through the clip. The tag is never written in
    //   the possessive ("@me's"), which would stop Flow resolving it.
    // - Other tools (Veo, Sora, Kling, Runway): an anonymous visitor whose face
    //   never reads, so no generated stranger is identifiable.
    //
    // Video models read the opening sentence hardest, then a short labelled
    // block. Each persona has four beats whose timestamps are spread over the
    // chosen length (10 or 12 s - Google Flow allows up to 12 s).
    const VIDEO_PERSONA_SHOTS = {
        'Local Guide': {
            hook: { flow: '{me} shows a friend around', anon: 'A local walking someone through' },
            character: 'a regular who knows the place well, relaxed and confident',
            subject: 'one local resident in everyday clothes, filmed from behind or over the shoulder so the face never reads clearly, other people soft in the background',
            rig: 'handheld at chest height with honest micro-shake, 35mm, deep enough focus that the whole room reads',
            camera: {
                flow: 'a continuous walking tracking shot that follows {me} from the frontage through the entrance and into the space',
                anon: 'a continuous walking tracking shot that drifts past the frontage then pushes through the entrance in one unbroken move'
            },
            beats: {
                flow: [
                    '{me} walks up to the frontage and glances back at the camera, the street alive behind',
                    '{me} steps through the entrance as the exposure rolls from daylight to the interior light',
                    '{me} leads the camera past the seating toward {signature} and points it out',
                    '{me} stops beside it and turns to the camera with {reaction}, and the frame settles'
                ],
                anon: [
                    'the frontage and the street it sits on',
                    'they step through the doorway and the exposure rolls from daylight to interior light',
                    'the walk carries on past the seating, other visitors soft in the background',
                    'the walk slows and settles on {signature}'
                ]
            },
            still: '{me} standing at the frontage, glancing back at the camera as if inviting a friend in, the street alive behind',
            audio: 'location sound only - street noise crossfading to room tone, real overlapping chatter, footsteps, a door',
            scene: 'the entrance and the space just inside, lived-in and everyday',
            signature: 'the one detail the place is known for',
            avoid: 'crowd faces in sharp focus'
        },
        'Food Critic': {
            hook: { flow: '{me} tastes the signature dish at', anon: 'Close-up food cinematography of a plated dish at' },
            character: 'a discerning food writer, composed and attentive',
            subject: 'the dish is the subject - no full person in frame, at most one pair of anonymous hands entering from the right, cropped at the forearm, no face',
            rig: {
                flow: 'slider on a locked tripod at table height, 50mm, shallow depth of field that racks between the food and {me}',
                anon: 'motorised slider on a locked tripod head, 85mm macro at T2.0, very shallow depth of field at plate height'
            },
            camera: {
                flow: 'a slow lateral slider move across the table and back to {me} - no handheld, no orbit, no zoom',
                anon: 'a slow lateral slider push across the plate holding focus on the hero element - no handheld, no orbit, no zoom'
            },
            beats: {
                flow: [
                    '{me} seated at the table with {signature} in front, studying it closely',
                    'the slider glides in close across {signature}, its surface texture and detail catching the light, {me} soft behind it',
                    '{me} takes a first taste and pauses on it as the focus racks back onto the face',
                    '{me} looks up at the camera with {reaction}, the food still sharp in the foreground'
                ],
                anon: [
                    'extreme macro on surface texture, glaze and crumb catching the light',
                    'the slider pulls back to reveal the whole plate with steam curling through the backlight',
                    'hands enter and make one decisive move - a cut, a lift, a pour',
                    'the focus racks to follow the move and settles on {signature}'
                ]
            },
            still: '{me} seated at a table with {signature} in front, studying it closely',
            audio: 'close dry foley - cutlery on ceramic, a low sizzle from the kitchen, dining-room chatter pushed two rooms back, no music',
            scene: 'a table setting in the dining room, blurred seating behind',
            signature: 'the signature dish',
            avoid: 'duplicated cutlery, food morphing'
        },
        Traveler: {
            hook: { flow: '{me} vlogs a first visit to', anon: 'A solo travel vlogger filming themselves at' },
            character: 'a solo traveller with a small backpack, curious and upbeat, holding a compact camera on a handheld gimbal',
            subject: 'one solo traveler with a small backpack, arm extended holding a compact camera mounted on a handheld three-axis gimbal with a visible joystick thumb-control, framed at arm\'s length, face angled away so it never reads clearly',
            rig: 'the gimbal glide itself - floaty, weightless, zero shake, 18mm wide with a slight barrel bend and walking bob',
            camera: {
                flow: 'a selfie-style gimbal walk with {me} at arm\'s length talking to the lens, plus one joystick whip-pan off {me} across the location before easing back',
                anon: 'a smooth gimbal-stabilised forward walk plus one joystick whip-pan that swings the frame off the traveler and across the location before easing part-way back'
            },
            beats: {
                flow: [
                    '{me} walks toward the place at arm\'s length from the lens, talking to camera as it comes into view behind',
                    'the joystick pan sweeps off {me} and across the busiest part of the place, sun flaring through',
                    'the pan eases back to {me}, who steps in closer to {signature}',
                    '{me} turns to the lens with {reaction}, the place framed over the shoulder'
                ],
                anon: [
                    'the traveler at arm\'s length, face angled away, while the place moves behind them',
                    'the joystick pan sweeps off them and across the busiest layer of the location, sun flaring through',
                    'the gimbal keeps pushing forward through the space',
                    'it settles on {signature} with the traveler\'s shoulder still in the bottom of frame'
                ]
            },
            still: '{me} holding a small gimbal camera at arm\'s length, talking to the lens with the place behind',
            audio: 'dense on-location ambience with light wind on the mic and footsteps',
            scene: 'the approach and the busiest part of the place',
            signature: 'the most distinctive view',
            avoid: 'crowd faces in sharp focus, camera floating detached from the hand',
            speaks: true
        },
        'Family Visitor': {
            hook: { flow: '{me} spends an afternoon with family at', anon: 'A parent and child spending an afternoon at' },
            character: 'a warm, easygoing parent, with one young child who is only ever seen from behind',
            subject: 'one adult and one child at mid-distance, both seen from behind, faces never turned toward camera, the frame cluttered and warm rather than composed',
            rig: 'one-handed phone at chest height with no stabiliser - genuine shake, a horizon off by a degree, one autofocus hunt, 26mm and everything sharp',
            camera: {
                flow: 'a loose reactive pan that follows whoever is moving, then a tilt down to child height and back up to {me}',
                anon: 'a loose reactive pan following whoever is moving, then a tilt down to child height and back up with a small overshoot'
            },
            beats: {
                flow: [
                    '{me} and the child settle in, the frame cluttered and warm, the child drifting off-centre',
                    'a loose pan across the table and the space around them',
                    'a tilt down to {signature} at child height',
                    'the tilt rushes back up to {me}, who looks at the camera with {reaction}'
                ],
                anon: [
                    'wide of the group settling in, a subject drifting off-centre before the operator recentres',
                    'a loose pan across the table or the space',
                    'a tilt down to {signature} at kid height',
                    'a rushed tilt back up as the shot ends mid-move'
                ]
            },
            still: '{me} sitting at a table beside a young child seen from behind, turning toward the camera',
            audio: 'overlapping family chatter with a child\'s laugh over the top, chairs scraping, venue music leaking in tinny and distant',
            scene: 'an open area with room to walk, seating along one side',
            signature: 'the spot the kids head for first',
            avoid: 'distorted child proportions, merging figures'
        },
        'Business Visitor': {
            hook: { flow: '{me} works from a quiet table at', anon: 'A professional settling in to work at' },
            character: 'a composed professional with a laptop and a coffee',
            subject: 'one person in smart clothing at mid-shot from behind or three-quarters back, laptop bag and coffee, no face toward camera',
            rig: 'tripod, 35mm, clean and steady, no shake',
            camera: {
                flow: 'a slow, steady push in toward {me} at the table',
                anon: 'a slow push in, or locked off while the subject moves through the frame'
            },
            beats: {
                flow: [
                    '{me} seated at a quiet corner table, laptop open and a coffee beside it, eyes on the screen',
                    'the push eases in as {me} types, then lifts the cup for a sip',
                    'steam rises from the cup as the screen glow lands on {me}',
                    '{me} glances up from the screen to the camera with {reaction}'
                ],
                anon: [
                    'the corner of the room, clean lines and an empty table',
                    'they set a laptop and a coffee down and sit',
                    'the push continues as steam rises from the cup',
                    'the push settles as the screen glow lands on their hands'
                ]
            },
            still: '{me} seated at a quiet corner table, laptop open and a coffee beside it, eyes on the screen',
            audio: 'quiet room tone - low keyboard clicks, a distant espresso machine',
            scene: 'a quiet corner table or lobby seating, clean lines',
            signature: 'a quiet corner table',
            avoid: 'duplicated laptop screens, legible screen text'
        }
    };

    // Sentiment never changes the rig, only the set dressing, the pace and how
    // the character reacts at the end.
    const VIDEO_MOOD_HINTS = {
        Positive: { pace: '', dressing: 'warm and cared-for, everything in its place' },
        Average: { pace: ', unhurried', dressing: 'ordinary and a little worn, nothing staged' },
        Negative: { pace: ', slower and flatter', dressing: 'tired surfaces, harsh flat light, empty seats' },
        Funny: { pace: ', held a beat too long', dressing: 'one small absurd detail left in the frame' }
    };

    const VIDEO_REACTIONS = {
        Positive: 'a genuine, satisfied smile and a small nod',
        Average: 'a fair, so-so shrug and a half smile',
        Negative: 'a flat, unimpressed look, restrained rather than theatrical',
        Funny: 'a deadpan double take, played completely straight'
    };

    const STILL_EXPRESSIONS = {
        Positive: 'with a relaxed, genuine smile',
        Average: 'with an easy, neutral expression',
        Negative: 'with an unimpressed, neutral expression',
        Funny: 'with a mock-serious expression'
    };

    const VIDEO_GRADE_HINTS = {
        photorealistic: 'natural available light, true colour, no grade',
        cinematic: 'cinematic contrast, shaped key light, wide dynamic range',
        'golden-hour': 'low golden-hour sun, long shadows, warm haze',
        'night-vibrant': 'after dark, practical and neon sources, rich saturated shadows'
    };

    // Negated nouns still summon what they name, so these live on a detachable
    // trailing line meant for the tool's own negative-prompt field.
    const VIDEO_BASE_AVOID = ['readable text', 'watermark', 'subtitles', 'extra limbs', 'warped hands', 'sudden cuts'];

    const VIDEO_FRAMES = {
        '16:9': 'Widescreen framing, the space readable around the subject.',
        '9:16': 'Vertical framing, subject centred with headroom above.',
        '1:1': 'Square framing, subject centred.'
    };

    const cleanVideoText = collapseSpace;

    // The street number and the post code are noise; the city is a look cue.
    function videoLocality(placeInfo) {
        return signLocationOf(placeInfo).split(',').map(part => part.trim()).filter(Boolean).slice(-2).join(', ');
    }

    // "a Bangladeshi restaurant", or just "a venue" when the scraper missed it.
    // Maps writes categories in sentence case; a lone word like "Restaurant"
    // is a common noun, while a longer one may start with a proper adjective.
    function videoVenuePhrase(placeInfo) {
        const business = businessOf(placeInfo);
        let category = cleanVideoText(businessLabel(business));
        if (!placeInfo || category === PlaceFacts.GENERAL.label) return 'a venue';
        if (!/\s/.test(category) || business.type !== PlaceFacts.GENERAL) category = category.toLowerCase();
        return `${/^[aeiou]/i.test(category) ? 'an' : 'a'} ${category}`;
    }

    // Video models take a handful of ratios; the image dropdown offers shapes
    // like 8:1 that none of them accept, so "match image" buckets the ratio.
    // Flow renders only 16:9 and 9:16, so a square image maps to vertical there.
    function videoAspect(choice, imageRatio, flow) {
        let ratio = choice;
        if (ratio !== '16:9' && ratio !== '9:16') {
            const [w, h] = String(imageRatio || '1:1').split(':').map(Number);
            const r = (w > 0 && h > 0) ? w / h : 1;
            // 4:3 and wider is landscape; 4:5 and taller is the portrait crop
            // social video actually uses. Everything between reads as square.
            ratio = r >= 1.3 ? '16:9' : (r <= 0.8 || flow) ? '9:16' : '1:1';
        }
        return { ratio, framing: VIDEO_FRAMES[ratio] };
    }

    // The visual brief's setting is written for exactly this. Without it the
    // image prompt makes the next best scene bed - but its still-photography
    // vocabulary fights the Camera line and has to come out first.
    function videoSceneBed(imagePrompt, placeInfo, persona, visual) {
        if (visual && visual.setting) return visual.setting;

        const bed = cleanVideoText(imagePrompt)
            .replace(/\bstyle guidance:[^.]*/gi, '')
            .replace(/\b(shot on|captured with|photographed (?:on|with))[^.,;]*/gi, '')
            .replace(/\b(4k|8k|ultra[- ]?hd|highly detailed|masterpiece|best quality|award[- ]winning|dslr|hdr|sharp focus|bokeh)\b/gi, '')
            .split(/(?<=\.)\s+/).slice(0, 2).join(' ')
            .replace(/\s{2,}/g, ' ')
            .replace(/\s+([,.;])/g, '$1')
            .replace(/^[\s,;.-]+|[\s,;.-]+$/g, '');
        if (bed.length >= 15) return bed;

        // Images can be switched off entirely, so fall back to the scraped facts.
        const info = placeInfo || {};
        const name = cleanVideoText(info.name);
        const locality = videoLocality(info);
        const price = cleanVideoText(info.priceLevel);
        const tier = /^\${1,2}$/.test(price) ? 'casual and everyday' : /^\${3,4}$/.test(price) ? 'upscale and refined' : '';
        const built = [
            `${videoVenuePhrase(info)}${name ? ` called ${name}` : ''}`,
            locality ? `in ${locality}` : '',
            `- ${persona.scene}`
        ].filter(Boolean).join(' ');
        return tier ? `${built}, ${tier}` : built;
    }

    // "0-3s", "3-6s", ... for 12 s; "0-2.5s", "2.5-5s", ... for 10 s.
    function beatWindows(seconds, count) {
        const at = n => String(Math.round(n * 10) / 10);
        return Array.from({ length: count }, (_, i) => `${at(seconds * i / count)}-${at(seconds * (i + 1) / count)}s`);
    }

    function videoSeconds(target, raw) {
        return Number(videoDurationFor(target, raw));
    }

    // Shared by the video and still prompts so both describe the same moment.
    function videoParts(personaStyle, placeInfo, visual, options) {
        const persona = VIDEO_PERSONA_SHOTS[personaStyle] || VIDEO_PERSONA_SHOTS['Local Guide'];
        const flow = options.target === 'flow';
        const mode = flow ? 'flow' : 'anon';
        const me = normalizeCharacterTag(options.character);
        const brief = visual || {};
        const info = placeInfo || {};
        const locality = videoLocality(info);
        const fill = text => String(text || '')
            .replace(/\{me\}/g, me)
            .replace(/\{signature\}/g, brief.signature || persona.signature)
            .replace(/\{reaction\}/g, VIDEO_REACTIONS[options.sentiment] || VIDEO_REACTIONS.Positive);
        const pick = field => (field && typeof field === 'object' && !Array.isArray(field) ? field[mode] : field);
        return {
            persona, flow, me, brief, info, fill, pick,
            setting: [videoVenuePhrase(info), locality ? `in ${locality}` : ''].filter(Boolean).join(' '),
            aspect: videoAspect(options.videoAspect, options.aspectRatio, flow),
            seconds: videoSeconds(options.target, options.duration)
        };
    }

    function composeVideoPrompt(personaStyle, placeInfo, imagePrompt, visual, options) {
        const { persona, flow, me, brief, info, fill, pick, setting, aspect, seconds } = videoParts(personaStyle, placeInfo, visual, options);
        const mood = VIDEO_MOOD_HINTS[options.sentiment] || VIDEO_MOOD_HINTS.Positive;
        const grade = VIDEO_GRADE_HINTS[options.imageStyle] || VIDEO_GRADE_HINTS.photorealistic;
        // A rating is a number with no visual; a review count is a crowd -
        // except in a negative take, whose dressing is the empty room.
        const crowd = Number(info.reviewCount) >= 500 && options.sentiment !== 'Negative'
            ? 'busy, people moving through the frame' : '';

        const lines = [`${fill(pick(persona.hook))} ${setting}: one continuous ${seconds}-second shot.`, ''];
        const add = (label, value) => {
            const v = cleanVideoText(value).replace(/[.,;\s]+$/, '');
            if (v) lines.push(`${label}: ${v}.`);
        };

        if (flow) {
            add('Character', `${me}, ${persona.character}, in their own saved look. Keep ${me} identical to the saved Flow character in every frame - same face, hair, build and clothes`);
        }
        add('Setting', [videoSceneBed(imagePrompt, info, persona, brief), mood.dressing, crowd].filter(Boolean).join('; '));
        if (!flow) add('Subject', persona.subject);
        add('Camera', `${fill(pick(persona.camera))}${mood.pace}. Rig: ${fill(pick(persona.rig))}`);

        const windows = beatWindows(seconds, 4);
        lines.push('Timeline:');
        pick(persona.beats).forEach((beat, i) => lines.push(`${windows[i]}: ${fill(beat)}.`));

        add('Lighting', grade);

        const line = brief.spokenLine;
        let audio = persona.audio;
        if (flow) {
            audio += options.dialogue && line
                ? `. At ${windows[3]} ${me} says: "${line}" - natural delivery, no subtitles`
                : ', no dialogue';
        } else if (persona.speaks && options.dialogue) {
            audio += line
                ? `; the traveler says "${line}" to camera, low in the mix, not lip-synced`
                : `; the traveler says one short unscripted line to camera, low in the mix, not lip-synced${options.languageMode === 'en' ? ', spoken in English'
                    : options.languageMode === 'local' ? ', spoken in the local language of the location' : ''}`;
        } else {
            audio += ', no dialogue';
        }
        add('Audio', audio);

        lines.push('');
        lines.push(`Format: ${aspect.ratio}, ${seconds} seconds, one continuous take with no cuts. ${aspect.framing}`);
        const avoid = VIDEO_BASE_AVOID.concat(persona.avoid, flow ? ['face or clothes changing between frames'] : []);
        lines.push(`Avoid: ${avoid.join(', ')}.`);

        return { text: lines.join('\n'), ratio: aspect.ratio, seconds };
    }

    // An advert for the shop, not a visit to it: the finished signboard image is
    // the first frame and the goods do the talking, so there is nobody on
    // camera and nothing said about how a visit went.
    function composePromoVideo(placeInfo, options) {
        const info = placeInfo || {};
        const { type } = businessOf(info);
        const goods = signItemsOf(info) || 'the shop\'s goods';
        const locality = videoLocality(info);
        // Landscape or vertical only; the sign itself is landscape.
        const aspect = videoAspect(options.videoAspect === 'auto' ? '16:9' : options.videoAspect, '', true);
        const seconds = videoSeconds('promo', options.duration);
        const windows = beatWindows(seconds, 4);
        // The move has to start from the picture the signboard style makes.
        const shopfront = options.signStyle !== 'flat';
        const text = [
            `Animated shop advert for ${videoVenuePhrase(info)}${locality ? ` in ${locality}` : ''}: one continuous ${seconds}-second move from the signboard to the goods and back.`,
            '',
            'Start frame: the supplied signboard image. Its lettering stays exactly as supplied - same spelling, same position, sharp and still in every frame.',
            `Goods: ${goods}. Blank, unbranded packaging, each item keeping its shape and count throughout.`,
            shopfront
                ? 'Set: the shopfront in the supplied image, its walls, shutter and pavement unchanged throughout.'
                : `Set: a clean cream studio table under the sign, soft backdrop with accents of ${type.colour}.`,
            'Camera: locked and smooth on a motion-control arm, 35mm, everything in focus, no handheld shake.',
            'Timeline:',
            `${windows[0]}: ${shopfront ? 'a gentle push in on the signboard' : 'the signboard fills the frame'}, held long enough to read.`,
            shopfront
                ? `${windows[1]}: the camera eases down from the sign to the open shopfront and the goods stacked at the entrance.`
                : `${windows[1]}: the camera eases down from the sign to the table as the painted goods become real ones, one after another.`,
            `${windows[2]}: a slow glide along the ${shopfront ? 'stock' : 'row'}, light passing over each surface: ${goods}.`,
            `${windows[3]}: the camera eases back until the sign and the goods share the frame, then holds still for the last second.`,
            shopfront
                ? 'Lighting: the soft daylight of the supplied image, true colours.'
                : 'Lighting: bright, even studio light with soft shadows and true colours.',
            `Audio: light local percussion${shopfront ? ' over quiet street sound' : ' with one soft sound as each item lands'}. No speech.`,
            '',
            `Format: ${aspect.ratio}, ${seconds} seconds, one continuous take with no cuts. ${aspect.framing}`,
            'Avoid: people, hands, changed or extra lettering, prices, phone numbers, brand logos, watermark, subtitles, warped objects, sudden cuts.'
        ].join('\n');
        return { text, ratio: aspect.ratio, seconds };
    }

    // The opening frame of the Flow video as a still: generate it in Flow with
    // the saved character, then start the video from it (Frames to Video) so
    // the face, outfit and place are locked in before anything moves.
    function composeCharacterStill(personaStyle, placeInfo, imagePrompt, visual, options) {
        const { persona, me, brief, info, fill, setting, aspect } = videoParts(personaStyle, placeInfo, visual, options);
        const expression = STILL_EXPRESSIONS[options.sentiment] || STILL_EXPRESSIONS.Positive;
        const style = IMAGE_STYLE_HINTS[options.imageStyle] || IMAGE_STYLE_HINTS.photorealistic;
        const orientation = aspect.ratio === '16:9' ? 'Horizontal 16:9 frame' : 'Vertical 9:16 frame';
        return [
            `${fill(persona.still)}, ${expression}.`,
            `Location: ${setting}; ${videoSceneBed(imagePrompt, info, persona, brief)}.`,
            `${style}.`,
            `Chest-height 35mm perspective, ${me} in sharp focus with natural skin texture, the place clearly readable behind.`,
            `${orientation}.`,
            `Keep ${me} exactly as the saved character - same face, hair, build and clothes. ${IMAGE_GUARD}`
        ].map(cleanVideoText).join(' ');
    }

    function currentVideoOptions() {
        return {
            sentiment: sentimentSelect.value,
            imageStyle: imageStyleSelect.value,
            signStyle: signStyleSelect.value,
            aspectRatio: aspectRatioSelect.value,
            languageMode: languageModeSelect.value,
            target: videoTargetSelect.value,
            duration: videoDurationSelect.value,
            videoAspect: videoAspectSelect.value,
            character: flowCharacterInput.value,
            dialogue: videoDialogueInput.checked
        };
    }

    // Derived, so it is rebuilt whenever an input changes - except once the user
    // has typed into it, which the Rebuild button is the way out of.
    function refreshVideoPrompt() {
        const variant = currentVariants[activeVariantIndex];
        const place = resultsPlaceInfo || currentPlaceInfo;
        const ready = Boolean(place && variant);
        const options = currentVideoOptions();
        const flow = options.target === 'flow';
        const promo = options.target === 'promo';
        const video = !ready ? null : promo ? composePromoVideo(place, options)
            : composeVideoPrompt(personaStyleSelect.value, place, promptOutput.value, currentVisual, options);

        if (!videoPromptDirty) videoPromptOutput.value = video ? video.text : '';
        if (!characterStillDirty) {
            characterStillOutput.value = video && flow
                ? composeCharacterStill(personaStyleSelect.value, place, promptOutput.value, currentVisual, options)
                : '';
        }

        videoPromptContainer.classList.toggle('hidden', !videoPromptOutput.value);
        characterStillContainer.classList.toggle('hidden', !flow || !characterStillOutput.value);
        videoSettingsNote.textContent = !video ? ''
            : promo ? `Set your video tool to ${video.ratio} · ${video.seconds} s, and upload the signboard image as the first frame.`
            : flow ? `Set Google Flow to ${video.ratio} · ${video.seconds} s. ${normalizeCharacterTag(options.character)} is your saved Flow character.`
            : `Set your video tool to ${video.ratio} · ${video.seconds} s, and paste the Avoid line into its negative-prompt field.`;
    }

    async function generateImageViaGemini(apiKey, promptText, options) {
        // Tolerate the "models/<id>" form so a value copied straight out of the
        // Gemini docs still resolves.
        const model = ((options.imageModel || '').trim() || GEMINI_DEFAULT_IMAGE_MODEL).replace(/^models\//, '');
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

        const references = options.referenceImages || [];
        const hints = [];
        if (options.aspectRatio) hints.push(`Aspect ratio ${options.aspectRatio}.`);
        if (options.useWebGrounding) hints.push('Use Google Search grounding for factual details of this place.');
        if (options.useImageGrounding) hints.push('Use image search grounding for visual references, but do not include people sourced from search.');
        if (references.length) hints.push(REFERENCE_HINT);
        const fullPrompt = collapseSpace([promptText, ...hints].join(' '));

        const parts = [{ text: fullPrompt }];
        for (const ref of references) {
            parts.push({ inlineData: { mimeType: ref.mimeType, data: ref.data } });
        }

        const payload = {
            contents: [{ role: 'user', parts }],
            generationConfig: {
                responseModalities: ['Image'],
                imageConfig: {
                    aspectRatio: options.aspectRatio || '1:1',
                    imageSize: options.imageQuality || '1K'
                }
            }
        };

        if (options.useWebGrounding || options.useImageGrounding) {
            const searchTypes = {};
            if (options.useWebGrounding) searchTypes.webSearch = {};
            if (options.useImageGrounding) searchTypes.imageSearch = {};
            payload.tools = [{ googleSearch: { searchTypes } }];
        }

        const send = body => withRetry(async () => {
            const response = await fetchOrThrow(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            if (!response.ok) throw await httpError(response, `Gemini image request failed for model "${model}"`);
            return response.json();
        }, options.onRetry);

        let data;
        try {
            data = await send(payload);
        } catch (error) {
            // Older image models predate imageSize; drop it rather than fail.
            if (error.status !== 400 || !/image_?size/i.test(error.message || '')) throw error;
            const { imageSize: _size, ...imageConfig } = payload.generationConfig.imageConfig;
            data = await send({ ...payload, generationConfig: { ...payload.generationConfig, imageConfig } });
        }

        const candidate = data?.candidates?.[0];
        const responseParts = candidate?.content?.parts || [];
        for (const part of responseParts) {
            const inlineData = part.inlineData || part.inline_data;
            if (inlineData?.data) {
                const mimeType = inlineData.mimeType || inlineData.mime_type || 'image/png';
                return base64ToBlob(inlineData.data, mimeType);
            }
        }
        const reason = data?.promptFeedback?.blockReason
            || (candidate?.finishReason && candidate.finishReason !== 'STOP' ? candidate.finishReason : '');
        throw new Error(`No image returned from Gemini model "${model}"${reason ? ` (${reason})` : ''}.`);
    }

    // ---------- Provider: OpenAI / compatible ----------
    // JSON mode is only requested where it is known to be understood: an
    // unknown field on the Copilot proxy could fail as a 5xx, which is retried
    // rather than shed, and the prompt already pins the output to JSON.
    function buildChatPayload(model, temperature, placeInfo, options, { jsonMode = true } = {}) {
        const systemPrompt = buildReviewSystemPrompt(options) +
            '\n\nReply ONLY with a single valid JSON object. No prose before or after, no markdown code fences. Start with "{" and end with "}".';
        const userPrompt = buildReviewUserPrompt(placeInfo, options, { includeImagePrompt: options.enableImages });

        const payload = {
            model,
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt }
            ],
            temperature
        };
        if (jsonMode) payload.response_format = { type: 'json_object' };
        const effort = THINKING_EFFORT[options.thinkingLevel];
        if (effort) payload.reasoning_effort = effort;
        return payload;
    }

    // Shed in this order: reasoning_effort is the knob non-reasoning models
    // reject, JSON mode the one some compatible servers lack, and temperature
    // the one reasoning models (o-series, gpt-5) reject when it is not 1.
    function chatKnobs(payload) {
        return [
            { id: `reasoning:${payload.reasoning_effort || ''}`, pattern: /reasoning/i, drop: p => withoutKey(p, 'reasoning_effort') },
            { id: 'json', pattern: /response_format|json_object|json mode|json_schema/i, drop: p => withoutKey(p, 'response_format') },
            { id: 'temperature', pattern: /temperature/i, drop: p => withoutKey(p, 'temperature') }
        ].filter(knob => (knob.id !== 'reasoning:' || 'reasoning_effort' in payload)
            && (knob.id !== 'json' || 'response_format' in payload));
    }

    // Endpoints disagree on where the text lives; check the common shapes.
    function extractChatText(data) {
        const message = data?.choices?.[0]?.message;
        return (typeof message?.content === 'string' && message.content)
            || (typeof data?.message === 'string' ? data.message : data?.message?.content)
            || data?.content
            || data?.text
            || '';
    }

    function extractChatThoughts(data) {
        const message = data?.choices?.[0]?.message || data?.message || {};
        const raw = message.reasoning_content || message.reasoning || data?.reasoning || '';
        return typeof raw === 'string' ? raw.trim() : '';
    }

    function parseChatResponse(data, label) {
        const text = extractChatText(data);
        if (!text || !text.trim()) throw new Error(`${label} returned empty response.`);
        const thoughts = extractChatThoughts(data);
        try {
            return { ...normalizeReviewResult(tryParseJsonText(text)), thoughts };
        } catch (_) {
            // A model that ignored the JSON instruction still wrote a review.
            return { variants: [{ review: PlaceFacts.dropPlusCodeSentences(text.trim()), rating: null, imagePrompt: '' }], visual: normalizeVisual(null), thoughts };
        }
    }

    async function generateReviewViaOpenAI(apiKey, baseUrl, model, temperature, placeInfo, options) {
        const payload = buildChatPayload(model, temperature, placeInfo, options);
        const data = await postJsonAdaptive(
            `${baseUrl}/chat/completions`,
            { 'Authorization': `Bearer ${apiKey}` },
            payload,
            chatKnobs(payload),
            `${baseUrl}|${model}`
        );
        return parseChatResponse(data, 'OpenAI endpoint');
    }

    // ---------- Provider: Copilot Proxy ----------
    async function generateReviewViaCopilot(apiKey, model, temperature, placeInfo, options) {
        const payload = buildChatPayload(model, temperature, placeInfo, options, { jsonMode: false });
        const data = await postJsonAdaptive(
            `${COPILOT_BASE_URL}/chat`,
            { 'Authorization': `Bearer ${apiKey}` },
            payload,
            chatKnobs(payload),
            `copilot|${model}`
        );
        return parseChatResponse(data, 'Copilot proxy');
    }

    const LANDSCAPE_RATIOS = ['16:9', '21:9', '3:2', '4:3', '5:4', '4:1', '8:1'];
    const PORTRAIT_RATIOS = ['9:16', '2:3', '3:4', '4:5', '1:4', '1:8'];

    function aspectRatioToOpenAISize(ratio, family) {
        // Image endpoints only accept a fixed set of sizes; map to the nearest.
        const r = (ratio || '1:1').trim();
        if (family === 'dall-e-3') {
            if (LANDSCAPE_RATIOS.includes(r)) return '1792x1024';
            if (PORTRAIT_RATIOS.includes(r)) return '1024x1792';
            return '1024x1024';
        }
        if (family === 'dall-e-2') return '1024x1024';
        if (LANDSCAPE_RATIOS.includes(r)) return '1536x1024';
        if (PORTRAIT_RATIOS.includes(r)) return '1024x1536';
        return '1024x1024';
    }

    function openAIImageFamily(model) {
        const m = (model || '').toLowerCase();
        if (m.startsWith('dall-e-3')) return 'dall-e-3';
        if (m.startsWith('dall-e-2')) return 'dall-e-2';
        return 'default';
    }

    function buildOpenAIImagePayload(model, prompt, options) {
        const family = openAIImageFamily(model);
        const wantsHighQuality = options.imageQuality === '2K' || options.imageQuality === '4K';
        const payload = { model, prompt, n: 1, size: aspectRatioToOpenAISize(options.aspectRatio, family) };

        // dall-e-2 rejects `quality` entirely; dall-e-3 uses standard/hd where
        // gpt-image-1 (and most compatible endpoints) use medium/high.
        if (family === 'dall-e-3') {
            payload.quality = wantsHighQuality ? 'hd' : 'standard';
        } else if (family !== 'dall-e-2') {
            payload.quality = wantsHighQuality ? 'high' : 'medium';
        }
        return payload;
    }

    async function requestOpenAIImage(apiKey, baseUrl, payload, onRetry) {
        return withRetry(async () => {
            const response = await fetchOrThrow(`${baseUrl}/images/generations`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify(payload)
            });
            if (!response.ok) throw await httpError(response, `Image request failed for model "${payload.model}"`);
            return response.json();
        }, onRetry);
    }

    async function extractOpenAIImageBlob(data) {
        const item = data?.data?.[0] || {};

        // Some endpoints return inline base64, others return a hosted URL.
        const b64 = item.b64_json || item.b64 || data?.b64_json;
        if (b64) return base64ToBlob(b64, 'image/png');

        const imageUrl = item.url || data?.url || item.image_url || item.image;
        if (imageUrl) {
            const imgResponse = await fetch(imageUrl);
            if (!imgResponse.ok) throw new Error(`Image URL fetch failed (HTTP ${imgResponse.status})`);
            const blob = await imgResponse.blob();
            if (!blob || blob.size === 0) throw new Error('Fetched image was empty.');
            return blob;
        }

        const keys = Object.keys(item).join(', ') || Object.keys(data || {}).join(', ');
        throw new Error(`No image in response (got keys: ${keys || 'none'}).`);
    }

    // A free-text model means a typo also lands as a 400, and shedding
    // parameters can never fix that - fail fast instead of retrying.
    function isUnsupportedParamError(message) {
        const m = (message || '').toLowerCase();
        const aboutModel = m.includes('model');
        const missing = /(not found|does not exist|unknown|no such|not available|unsupported model|invalid model)/.test(m);
        return !(aboutModel && missing);
    }

    // Reference images are only accepted on /images/edits, which plenty of
    // OpenAI-compatible endpoints do not implement - hence the fallback.
    async function requestOpenAIImageEdit(apiKey, baseUrl, payload, references, onRetry) {
        const form = new FormData();
        form.append('model', payload.model);
        form.append('prompt', payload.prompt);
        form.append('n', String(payload.n));
        if (payload.size) form.append('size', payload.size);
        if (payload.quality) form.append('quality', payload.quality);

        const field = references.length > 1 ? 'image[]' : 'image';
        references.forEach((ref, i) => {
            form.append(field, base64ToBlob(ref.data, ref.mimeType), `reference-${i + 1}.png`);
        });

        return withRetry(async () => {
            const response = await fetchOrThrow(`${baseUrl}/images/edits`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${apiKey}` },
                body: form
            });
            if (!response.ok) throw await httpError(response, `Image edit failed for model "${payload.model}"`);
            return response.json();
        }, onRetry);
    }

    async function generateImageViaOpenAI(apiKey, baseUrl, promptText, options) {
        const model = (options.imageModel || '').trim() || OPENAI_DEFAULT_IMAGE_MODEL;
        const payload = buildOpenAIImagePayload(model, promptText, options);
        const references = options.referenceImages || [];

        if (references.length) {
            try {
                const editPayload = { ...payload, prompt: `${REFERENCE_HINT} ${payload.prompt}` };
                return await extractOpenAIImageBlob(
                    await requestOpenAIImageEdit(apiKey, baseUrl, editPayload, references, options.onRetry));
            } catch (error) {
                console.warn('Image edit with references failed, falling back to text-only:', error.message);
            }
        }

        // An arbitrary model on an arbitrary compatible endpoint may reject the
        // optional knobs, so shed them one at a time before giving up.
        const attempts = [payload];
        if ('quality' in payload) {
            const { quality, ...withoutQuality } = payload;
            attempts.push(withoutQuality);
        }
        const { quality: _q, size: _s, ...minimal } = payload;
        attempts.push(minimal);

        let lastError;
        for (const attempt of attempts) {
            try {
                const data = await requestOpenAIImage(apiKey, baseUrl, attempt, options.onRetry);
                return await extractOpenAIImageBlob(data);
            } catch (error) {
                lastError = error;
                // Only a rejected-parameter error is worth retrying; auth, rate
                // limit, missing endpoint and server errors are not.
                const retriable = (error.status === 400 || error.status === 422)
                    && isUnsupportedParamError(error.message);
                if (!retriable) throw error;
            }
        }
        throw lastError;
    }

    // ---------- Helpers ----------
    // FileReader encodes natively, off the JS string-building path - noticeably
    // faster for multi-megabyte 2K/4K renders and reference photos.
    function blobToBase64(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                const url = String(reader.result || '');
                resolve(url.slice(url.indexOf(',') + 1));
            };
            reader.onerror = () => reject(reader.error || new Error('Could not read file.'));
            reader.readAsDataURL(blob);
        });
    }

    async function uploadImageToImgBB(blob) {
        const base64Image = await blobToBase64(blob);
        const formData = new FormData();
        formData.append('image', base64Image);

        const response = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(imgbbApiKey)}`, {
            method: 'POST',
            body: formData
        });
        const result = await response.json();
        if (!result?.success) {
            throw new Error(result?.error?.message || `ImgBB upload failed (HTTP ${response.status})`);
        }
        return {
            url: result.data.url,
            displayUrl: result.data.display_url || result.data.url,
            deleteUrl: result.data.delete_url
        };
    }

    // One typed array instead of hundreds of 512-byte slices and boxed arrays.
    function base64ToBlob(base64, mimeType) {
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        return new Blob([bytes], { type: mimeType });
    }

    // Runs at most `limit` tasks at once and never rejects: each slot reports
    // its own outcome so one failed image doesn't cancel the rest.
    async function runWithLimit(limit, tasks) {
        const results = new Array(tasks.length);
        let cursor = 0;
        async function worker() {
            while (cursor < tasks.length) {
                const index = cursor++;
                try {
                    results[index] = { ok: true, value: await tasks[index]() };
                } catch (error) {
                    results[index] = { ok: false, error };
                }
            }
        }
        await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
        return results;
    }

    // Re-encoding through a canvas drops EXIF, GPS and any generator tags. Falls
    // back to the original blob rather than losing the image on a decode error,
    // and says so, so the slot never claims a strip that did not happen.
    async function stripImageMetadata(blob) {
        try {
            const bitmap = await createImageBitmap(blob);
            const canvas = document.createElement('canvas');
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            canvas.getContext('2d').drawImage(bitmap, 0, 0);
            bitmap.close();
            const cleaned = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
            return cleaned && cleaned.size ? { blob: cleaned, stripped: true } : { blob, stripped: false };
        } catch (_) {
            return { blob, stripped: false };
        }
    }

    // Photos scraped off the Maps page, downloaded and inlined as references.
    // Cached by URL: a re-render or a second generation for the same place
    // reuses them instead of downloading them all again.
    const placePhotoCache = new Map();

    async function fetchPlacePhotos(urls, limit) {
        const picked = (urls || []).slice(0, limit);
        const results = await runWithLimit(3, picked.map(url => async () => {
            if (placePhotoCache.has(url)) return placePhotoCache.get(url);
            const response = await fetch(url);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const blob = await response.blob();
            if (!blob.size) throw new Error('empty');
            const ref = { mimeType: blob.type || 'image/jpeg', data: await blobToBase64(blob) };
            placePhotoCache.set(url, ref);
            if (placePhotoCache.size > PLACE_PHOTO_CACHE_LIMIT) {
                placePhotoCache.delete(placePhotoCache.keys().next().value);
            }
            return ref;
        }));
        return results.filter(r => r.ok).map(r => r.value);
    }

    // ---------- History ----------
    function loadHistory() {
        chrome.storage.local.get([HISTORY_STORAGE_KEY], (result) => {
            generationHistory = Array.isArray(result[HISTORY_STORAGE_KEY]) ? result[HISTORY_STORAGE_KEY] : [];
            renderHistory();
        });
    }

    function addToHistory(entry) {
        generationHistory.unshift(entry);
        generationHistory = generationHistory.slice(0, HISTORY_LIMIT);
        chrome.storage.local.set({ [HISTORY_STORAGE_KEY]: generationHistory });
        renderHistory();
    }

    // Entries keep the image prompt, visual brief and the place facts the video
    // prompt needs, so Load brings back the whole result, not just the text.
    // Entries saved before that only have the review, and load as before.
    function loadHistoryEntry(entry) {
        clearResults();
        currentVariants = [{
            review: entry.review,
            rating: entry.rating || null,
            imagePrompt: entry.imagePrompt || ''
        }];
        currentVisual = entry.visual || null;
        currentInsights = entry.insights || null;
        renderInsights();
        // Older entries carry only the name; one that names the place on the
        // map is taken to be that place rather than flagged as elsewhere.
        const sameNameAsMap = !entry.placeInfo && currentPlaceInfo && entry.place === currentPlaceInfo.name;
        resultsPlaceInfo = entry.placeInfo || (sameNameAsMap ? currentPlaceInfo : entry.place ? { name: entry.place } : null);
        resultsPlaceKey = placeKeyOf(resultsPlaceInfo);
        renderVariants();
        reviewOutputContainer.style.display = 'block';
        promptOutputContainer.style.display = entry.imagePrompt ? 'block' : 'none';
        resultsCard.classList.remove('hidden');
        if (entry.imagePrompt) setImageContext(historyImageContext(resultsPlaceInfo));
        syncStaleResults();
        resultsCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function setImageContext(ctx) {
        lastImageContext = ctx;
        regenerateImagesBtn.classList.toggle('hidden', !ctx);
    }

    function placeSlugOf(name) {
        return String(name || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '') || 'place';
    }

    // Lets "Re-render Images" draw a loaded entry's prompt with the current
    // image settings. Photos from the map are only references when the entry
    // is for the place the map shows; uploaded references always apply.
    function historyImageContext(info) {
        const provider = providerSelect.value;
        if (provider === 'copilot') return null;
        const options = buildOptions(provider, true);
        const samePlace = Boolean(info && currentPlaceInfo && placeKeyOf(info) === placeKeyOf(currentPlaceInfo));
        options.usePlacePhotos = options.usePlacePhotos && samePlace;
        options.shots = currentVisual ? currentVisual.shots : [];
        return {
            provider,
            geminiKey: apiKeyInput.value.trim(),
            openaiKey: openaiApiKeyInput.value.trim(),
            baseUrl: getOpenaiBaseUrl(),
            options,
            place: info,
            placeSlug: placeSlugOf(info && info.name)
        };
    }

    function placeSnapshot(info) {
        if (!info) return null;
        const { name, address, category, reviewCount, priceLevel, businessKey, signLocation, signItems } = info;
        return { name, address, category, reviewCount, priceLevel, businessKey, signLocation, signItems };
    }

    // Feeds the last few reviews back as negative examples so the model stops
    // opening every review the same way.
    function recentReviewTexts(limit) {
        return generationHistory.slice(0, limit).map(e => e.review).filter(Boolean);
    }

    function renderHistory() {
        historyList.innerHTML = '';
        if (!generationHistory.length) {
            const empty = document.createElement('p');
            empty.className = 'helper-text';
            empty.textContent = 'Nothing generated yet.';
            historyList.appendChild(empty);
            clearHistoryBtn.classList.add('hidden');
            return;
        }
        clearHistoryBtn.classList.remove('hidden');

        for (const entry of generationHistory) {
            const row = document.createElement('div');
            row.className = 'history-entry';

            const place = document.createElement('div');
            place.className = 'h-place';
            place.textContent = entry.place || 'Unknown place';

            const when = document.createElement('span');
            when.className = 'helper-text';
            when.textContent = `${new Date(entry.at).toLocaleString()}${entry.rating ? ` · ${entry.rating}★` : ''}`;

            const text = document.createElement('div');
            text.className = 'h-text';
            text.textContent = entry.review.length > 180 ? `${entry.review.slice(0, 180)}…` : entry.review;

            const buttons = document.createElement('div');
            buttons.className = 'row-buttons';

            const copyBtn = document.createElement('button');
            copyBtn.textContent = 'Copy';
            copyBtn.style.background = '#5f6368';
            copyBtn.onclick = async () => {
                await copyToClipboard(entry.review);
                copyBtn.textContent = 'Copied!';
                setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1500);
            };

            const reuseBtn = document.createElement('button');
            reuseBtn.textContent = 'Load';
            reuseBtn.style.background = '#e8eaed';
            reuseBtn.style.color = '#202124';
            reuseBtn.onclick = () => loadHistoryEntry(entry);

            buttons.appendChild(copyBtn);
            buttons.appendChild(reuseBtn);
            row.appendChild(place);
            row.appendChild(when);
            row.appendChild(text);
            row.appendChild(buttons);
            historyList.appendChild(row);
        }
    }

    clearHistoryBtn.addEventListener('click', () => {
        generationHistory = [];
        chrome.storage.local.remove(HISTORY_STORAGE_KEY);
        renderHistory();
    });

    loadHistory();

    async function copyToClipboard(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (_) {
            try {
                const tempArea = document.createElement('textarea');
                tempArea.value = text;
                tempArea.setAttribute('readonly', '');
                tempArea.style.position = 'fixed';
                tempArea.style.top = '-9999px';
                document.body.appendChild(tempArea);
                tempArea.focus();
                tempArea.select();
                const copied = document.execCommand('copy');
                document.body.removeChild(tempArea);
                return copied;
            } catch (__) {
                return false;
            }
        }
    }

    // ---------- Results rendering ----------
    function renderInsights() {
        const v = currentInsights;
        insightsContainer.classList.toggle('hidden', !v);
        insightsOutput.textContent = !v ? '' : [
            v.summary,
            v.good.length ? `\uD83D\uDC4D ${v.good.join(' · ')}` : '',
            v.bad.length ? `\uD83D\uDC4E ${v.bad.join(' · ')}` : ''
        ].filter(Boolean).join('\n');
    }

    function selectVariant(index) {
        if (!currentVariants[index]) return;
        activeVariantIndex = index;
        const variant = currentVariants[index];

        reviewOutput.value = variant.review;
        promptOutput.value = variant.imagePrompt || promptOutput.value;

        if (variant.rating) {
            ratingBadge.textContent = `Suggested: ${variant.rating}★`;
            ratingBadge.classList.remove('hidden');
        } else {
            ratingBadge.classList.add('hidden');
        }

        const words = variant.review.trim().split(/\s+/).filter(Boolean).length;
        reviewMeta.textContent = `${words} word${words === 1 ? '' : 's'} · ${variant.review.length} characters`;

        Array.from(variantTabs.children).forEach((tab, i) => {
            tab.classList.toggle('active', i === index);
        });

        refreshVideoPrompt();
    }

    function renderVariants() {
        variantTabs.innerHTML = '';
        if (currentVariants.length > 1) {
            currentVariants.forEach((variant, i) => {
                const tab = document.createElement('button');
                tab.type = 'button';
                tab.className = 'variant-tab';
                tab.textContent = variant.rating ? `Draft ${i + 1} · ${variant.rating}★` : `Draft ${i + 1}`;
                tab.onclick = () => selectVariant(i);
                variantTabs.appendChild(tab);
            });
            variantTabs.classList.remove('hidden');
        } else {
            variantTabs.classList.add('hidden');
        }
        selectVariant(0);
    }

    function createImageSlot(index) {
        const wrapper = document.createElement('div');
        wrapper.style.marginBottom = '10px';

        const img = document.createElement('img');
        img.style.width = '100%';
        img.style.borderRadius = '4px';
        img.style.minHeight = '150px';
        img.style.backgroundColor = '#e8eaed';
        img.alt = `Generating image ${index + 1}...`;

        const status = document.createElement('div');
        status.className = 'helper-text';
        status.textContent = 'Queued…';

        const buttons = document.createElement('div');
        buttons.className = 'row-buttons';
        buttons.style.marginTop = '4px';

        wrapper.appendChild(img);
        wrapper.appendChild(buttons);
        wrapper.appendChild(status);
        imagesContainer.appendChild(wrapper);

        return { wrapper, img, status, buttons };
    }

    function attachImageActions(slot, blob, filename, options) {
        const blobUrl = URL.createObjectURL(blob);
        slot.img.src = blobUrl;
        slot.img.style.minHeight = 'auto';
        slot.img.alt = filename;

        const download = () => {
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = filename;
            a.click();
        };

        const dlBtn = document.createElement('button');
        dlBtn.textContent = 'Download';
        dlBtn.style.background = '#0b8043';
        dlBtn.onclick = download;
        slot.buttons.appendChild(dlBtn);

        const uploadBtn = document.createElement('button');
        uploadBtn.textContent = 'Upload to ImgBB';
        uploadBtn.style.background = '#5f6368';
        uploadBtn.onclick = () => runImgbbUpload(slot, blob, uploadBtn);
        slot.buttons.appendChild(uploadBtn);

        slot.status.textContent = !options.stripMetadata ? 'Ready'
            : options.stripped ? 'Ready · metadata stripped'
            : 'Ready · metadata could not be stripped; original kept';

        if (options.autoDownloadImages) download();
        if (options.uploadToImgbb) runImgbbUpload(slot, blob, uploadBtn);
    }

    async function runImgbbUpload(slot, blob, button) {
        button.disabled = true;
        button.textContent = 'Uploading…';
        try {
            const { url } = await uploadImageToImgBB(blob);
            slot.status.innerHTML = '';

            const link = document.createElement('a');
            link.href = url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = url;
            link.style.color = '#1a73e8';
            slot.status.appendChild(link);

            button.disabled = false;
            button.textContent = 'Copy URL';
            button.onclick = async () => {
                await copyToClipboard(url);
                button.textContent = 'Copied!';
                setTimeout(() => { button.textContent = 'Copy URL'; }, 1500);
            };
        } catch (err) {
            slot.status.textContent = `ImgBB upload failed: ${err.message}`;
            slot.status.style.color = '#d93025';
            button.disabled = false;
            button.textContent = 'Retry upload';
        }
    }

    // One image failing (a 503, usually) should not cost the whole batch, so a
    // slot is self-contained and can be re-run on its own.
    async function runImageSlot(slot, index, ctx, promptText) {
        const { provider, geminiKey, openaiKey, baseUrl, options, placeSlug, place } = ctx;
        // The first image is always the signboard, however many are asked for;
        // the review's own pictures follow it.
        const sign = index === 0;

        slot.buttons.innerHTML = '';
        slot.img.style.display = '';
        slot.status.style.color = '';
        slot.status.textContent = 'Generating…';

        const slotOptions = {
            ...options,
            // The sign needs clean artwork, not a photo of the venue.
            ...(sign ? { aspectRatio: Signboard.SIGN_ASPECT, referenceImages: [], useWebGrounding: false, useImageGrounding: false } : {}),
            onRetry: (attempt, max, wait) => {
                slot.status.style.color = '#b06000';
                slot.status.textContent = `Model busy — retry ${attempt}/${max} in ${Math.ceil(wait / 1000)}s…`;
            }
        };

        try {
            const render = prompt => (provider === 'openai'
                ? generateImageViaOpenAI(openaiKey, baseUrl, prompt, slotOptions)
                : generateImageViaGemini(geminiKey, prompt, slotOptions));
            if (sign) {
                const { type } = businessOf(place);
                const goods = signItemsOf(place);
                const shopfront = slotOptions.signStyle !== 'flat';
                const [artwork, scene] = await Promise.all([
                    render(Signboard.artworkPrompt(goods)),
                    shopfront ? render(Signboard.shopfrontPrompt(type, goods)) : null
                ]);
                const blob = await Signboard.compose({
                    artwork, scene,
                    name: place.name,
                    location: signLocationOf(place),
                    colour: type.colour
                });
                attachImageActions(slot, blob, `Signboard_${placeSlug}.png`, slotOptions);
                slot.status.textContent = shopfront ? 'Shopfront with its signboard, marked as an AI demo.' : 'Flat signboard design, ready to print.';
                return;
            }
            const raw = await render(composeImagePrompt(promptText, slotOptions, index - 1));
            const { blob, stripped } = slotOptions.stripMetadata
                ? await stripImageMetadata(raw)
                : { blob: raw, stripped: false };
            attachImageActions(slot, blob, `Maps_${placeSlug}_${index + 1}.png`, { ...slotOptions, stripped });
        } catch (err) {
            console.error('Image gen error:', err);
            // A src-less <img> renders as a broken-image glyph, so hide it.
            slot.img.removeAttribute('src');
            slot.img.style.display = 'none';
            slot.status.style.color = '#d93025';
            slot.status.textContent = `Failed: ${err.message}`;

            const retryBtn = document.createElement('button');
            retryBtn.textContent = 'Retry this image';
            retryBtn.style.background = '#5f6368';
            retryBtn.onclick = () => runImageSlot(slot, index, ctx, promptText);
            slot.buttons.appendChild(retryBtn);
        }
    }

    async function renderImages(promptText) {
        if (!lastImageContext) return;
        const ctx = lastImageContext;

        imagesContainer.innerHTML = '';
        // Without a prompt there is nothing to draw beyond the signboard.
        const count = promptText.trim() ? Math.max(1, Math.min(4, parseInt(imageCountInput.value, 10) || 1)) : 1;
        const slots = Array.from({ length: count }, (_, i) => createImageSlot(i));

        let done = 0;
        const tasks = slots.map((slot, i) => async () => {
            await runImageSlot(slot, i, ctx, promptText);
            done++;
            loader.textContent = `Rendered ${done} of ${count} image${count === 1 ? '' : 's'}…`;
        });

        loader.style.display = 'block';
        loader.textContent = `Rendering ${count} image${count === 1 ? '' : 's'}…`;
        await runWithLimit(IMAGE_CONCURRENCY, tasks);
        loader.style.display = 'none';
        updateProviderVisibility();
    }

    async function collectReferenceImages(options) {
        const refs = userReferenceImages.slice(0, MAX_REFERENCE_IMAGES);
        const remaining = MAX_REFERENCE_IMAGES - refs.length;
        if (options.usePlacePhotos && remaining > 0 && currentPlaceInfo && currentPlaceInfo.photos?.length) {
            try {
                refs.push(...await fetchPlacePhotos(currentPlaceInfo.photos, remaining));
            } catch (err) {
                console.warn('Could not fetch place photos:', err.message);
            }
        }
        return refs;
    }

    // ---------- Main generate handler ----------
    function buildOptions(provider, enableImages) {
        return {
            sentiment: sentimentSelect.value,
            personaStyle: personaStyleSelect.value,
            languageMode: languageModeSelect.value,
            reviewLength: lengthSelect.value,
            // Too little to go on counts as no notes, and gets the overview.
            userVibe: PlaceFacts.hasVisitNotes(userVibeInput.value) ? PlaceFacts.visitNotes(userVibeInput.value) : '',
            polish: polishLevelForValue(polishLevelInput.value),
            variantCount: variantCountSelect.value,
            avoidPhrases: avoidRepeatsInput.checked ? recentReviewTexts(3) : [],
            thinkingLevel: thinkingLevelSelect.value,
            includeThoughts: includeThoughtsInput.checked,
            textModel: geminiModelInput.value.trim(),
            enableImages,
            imageStyle: imageStyleSelect.value,
            signStyle: signStyleSelect.value,
            aspectRatio: aspectRatioSelect.value,
            imageQuality: imageQualitySelect.value,
            imageModel: getSelectedImageModel(provider),
            varyImages: varyImagesInput.checked,
            usePlacePhotos: usePlacePhotosInput.checked,
            stripMetadata: stripMetadataInput.checked,
            autoDownloadImages: autoDownloadImagesInput.checked,
            uploadToImgbb: uploadToImgbbInput.checked,
            useWebGrounding: provider === 'gemini' && useWebGroundingInput.checked,
            useImageGrounding: provider === 'gemini' && useImageGroundingInput.checked,
            referenceImages: []
        };
    }

    generateBtn.addEventListener('click', async () => {
        const provider = providerSelect.value;
        const enableImages = enableImagesToggle.checked && provider !== 'copilot';

        if (!currentPlaceInfo) {
            showError('No place info. Map might not be loaded properly.');
            return;
        }

        const geminiKey = apiKeyInput.value.trim();
        const openaiKey = openaiApiKeyInput.value.trim();
        const copilotKey = copilotApiKeyInput.value.trim();
        if (provider === 'gemini' && !geminiKey) return showError('Please enter your Gemini API Key.');
        if (provider === 'openai' && !openaiKey) return showError('Please enter your API Key.');
        if (provider === 'copilot' && !copilotKey) return showError('Please enter your Copilot Proxy API Key.');

        const options = buildOptions(provider, enableImages);
        const place = currentPlaceInfo;

        generating = true;
        generateBtn.disabled = true;
        loader.style.display = 'block';
        loader.textContent = `Writing the review with ${({ gemini: 'Gemini', openai: 'OpenAI', copilot: 'Copilot Proxy' })[provider] || 'AI'}…`;
        resultsCard.classList.add('hidden');
        staleResultsBanner.classList.add('hidden');
        statusMessage.classList.add('hidden');
        imagesContainer.innerHTML = '';
        promptOutput.value = '';
        videoPromptOutput.value = '';
        videoPromptDirty = false;
        characterStillOutput.value = '';
        characterStillDirty = false;
        thoughtsOutput.value = '';
        thoughtsContainer.classList.add('hidden');

        // Reference photos do not depend on the review, so they download while
        // the model writes instead of after it.
        const referencesReady = enableImages
            ? collectReferenceImages(options).catch(() => [])
            : Promise.resolve([]);

        try {
            let result;
            if (provider === 'gemini') {
                result = await generateReviewViaGemini(geminiKey, place, options);
            } else if (provider === 'copilot') {
                const temperature = parseFloat(copilotTemperatureInput.value);
                result = await generateReviewViaCopilot(
                    copilotKey,
                    copilotModelSelect.value || COPILOT_DEFAULT_MODEL,
                    isNaN(temperature) ? 0.2 : temperature,
                    place,
                    options
                );
            } else {
                const temperature = parseFloat(openaiTemperatureInput.value);
                result = await generateReviewViaOpenAI(
                    openaiKey,
                    getOpenaiBaseUrl(),
                    openaiModelSelect.value || OPENAI_DEFAULT_MODEL,
                    isNaN(temperature) ? 0.7 : temperature,
                    place,
                    options
                );
            }

            if (!options.userVibe) {
                // Nobody described a visit, so a text that claims one is made up.
                result.variants = result.variants.filter(v => !PlaceFacts.claimsVisit(v.review)).map(v => ({ ...v, rating: null }));
                if (!result.variants.length) throw new Error('the model wrote about a visit nobody described. Try again, or add a few notes from your visit.');
            }

            currentVariants = result.variants;
            currentVisual = result.visual || null;
            // Without scraped reviews there is nothing to analyse, whatever the
            // model says.
            currentInsights = Array.isArray(place.reviews) && place.reviews.length ? result.insights || null : null;
            renderInsights();
            resultsPlaceInfo = place;
            resultsPlaceKey = placeKeyOf(place);
            renderVariants();
            reviewOutputContainer.style.display = 'block';
            resultsCard.classList.remove('hidden');
            // A manual re-scan while the model wrote may have moved the card on.
            syncStaleResults();

            if (result.thoughts) {
                thoughtsOutput.value = result.thoughts;
                thoughtsContainer.classList.remove('hidden');
            } else {
                thoughtsContainer.classList.add('hidden');
                if (options.includeThoughts) {
                    reviewMeta.textContent += ' · the model returned no reasoning';
                }
            }

            addToHistory({
                at: Date.now(),
                place: place.name,
                review: currentVariants[0].review,
                rating: currentVariants[0].rating,
                imagePrompt: currentVariants[0].imagePrompt || '',
                visual: currentVisual,
                insights: currentInsights,
                placeInfo: placeSnapshot(place)
            });

            const copied = await copyToClipboard(currentVariants[0].review);
            if (!copied) {
                statusMessage.textContent = 'Review generated. Auto-copy is blocked by browser policy, use "Copy Review".';
                statusMessage.classList.remove('hidden');
            }

            const promptText = currentVariants[activeVariantIndex].imagePrompt;
            if (enableImages) {
                promptOutputContainer.style.display = 'block';
                loader.textContent = 'Preparing reference photos…';
                options.referenceImages = await referencesReady;
                options.shots = currentVisual ? currentVisual.shots : [];
                setImageContext({
                    provider, geminiKey, openaiKey,
                    baseUrl: getOpenaiBaseUrl(),
                    options,
                    place,
                    placeSlug: placeSlugOf(place.name)
                });
                await renderImages(promptText);
            } else {
                promptOutputContainer.style.display = 'none';
                setImageContext(null);
            }
        } catch (error) {
            showError('Failed to generate: ' + error.message);
        } finally {
            generating = false;
            generateBtn.disabled = false;
            loader.style.display = 'none';
            updateProviderVisibility();
            settlePendingPlace();
        }
    });

    regenerateImagesBtn.addEventListener('click', async () => {
        if (!lastImageContext) {
            showError('Generate a review with images first.');
            return;
        }
        regenerateImagesBtn.disabled = true;
        try {
            // Re-read the toggles so changes made since the last run take effect,
            // and refresh references in case the file picker changed.
            Object.assign(lastImageContext.options, {
                imageStyle: imageStyleSelect.value,
                signStyle: signStyleSelect.value,
                aspectRatio: aspectRatioSelect.value,
                imageQuality: imageQualitySelect.value,
                imageModel: getSelectedImageModel(lastImageContext.provider),
                varyImages: varyImagesInput.checked,
                stripMetadata: stripMetadataInput.checked,
                autoDownloadImages: autoDownloadImagesInput.checked,
                uploadToImgbb: uploadToImgbbInput.checked
            });
            lastImageContext.options.referenceImages = await collectReferenceImages(lastImageContext.options);
            await renderImages(promptOutput.value);
        } catch (error) {
            showError('Failed to re-render: ' + error.message);
        } finally {
            regenerateImagesBtn.disabled = false;
        }
    });

    autoPasteBtn.addEventListener('click', async () => {
        const reviewText = reviewOutput.value;
        if (!reviewText) return;

        const tab = await getPanelTab();
        if (!tab || !self.MapsUrl.isMapsUrl(tab.url)) {
            showError('Open the Google Maps tab before pasting.');
            return;
        }

        chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: (text) => {
                const box = document.querySelector('textarea, div[role="textbox"]');
                if (!box) return 'no-box';
                box.focus();
                document.execCommand('insertText', false, text);
                return 'ok';
            },
            args: [reviewText]
        }).then(([injection]) => {
            if (injection && injection.result === 'no-box') {
                showError('Open the "Write a review" box on Maps first.');
            }
        }).catch(err => showError(`Could not paste: ${err.message}`));
    });

    if (copyReviewBtn) {
        copyReviewBtn.addEventListener('click', async () => {
            await copyToClipboard(reviewOutput.value);
            copyReviewBtn.textContent = 'Copied!';
            setTimeout(() => copyReviewBtn.textContent = 'Copy Review', 2000);
        });
    }

    // ---------- Video prompt ----------
    // Without a visual brief the scene bed comes from the image prompt, so an
    // edit there carries through to the video the same way it does to images.
    promptOutput.addEventListener('input', refreshVideoPrompt);

    videoPromptOutput.addEventListener('input', () => { videoPromptDirty = true; });
    characterStillOutput.addEventListener('input', () => { characterStillDirty = true; });

    rebuildVideoPromptBtn.addEventListener('click', () => {
        videoPromptDirty = false;
        characterStillDirty = false;
        refreshVideoPrompt();
        rebuildVideoPromptBtn.textContent = 'Rebuilt';
        setTimeout(() => rebuildVideoPromptBtn.textContent = 'Rebuild', 1500);
    });

    function wireCopyButton(button, source, label) {
        button.addEventListener('click', async () => {
            const copied = await copyToClipboard(source.value);
            button.textContent = copied ? 'Copied!' : 'Copy failed';
            setTimeout(() => button.textContent = label, 2000);
        });
    }

    wireCopyButton(copyVideoPromptBtn, videoPromptOutput, 'Copy Video Prompt');
    wireCopyButton(copyCharacterStillBtn, characterStillOutput, 'Copy Still Prompt');
    wireCopyButton(copyImagePromptBtn, promptOutput, 'Copy Image Prompt');
});

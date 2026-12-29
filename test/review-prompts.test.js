const test = require('node:test');
const assert = require('node:assert/strict');
require('../place-facts');
require('../review-prompts');
const { buildReviewSystemPrompt: system, buildReviewUserPrompt: user, finishDrafts } = globalThis.ReviewPrompts;

const shop = {
    name: 'M/s Bappy Enterprise', category: 'Gas station',
    address: '8V46+Q4J, Maheshpur - Bhairaba Rd, Maheshpur 7340, Bangladesh',
    reviews: ['ডেলিভারি দেরিতে হয়েছে', '8V46+Q4J দাম বেশি।']
};
const options = {
    personaStyle: 'Local Guide', languageMode: 'auto', sentiment: 'Average',
    userVibe: '১০ বস্তা সিমেন্ট কিনছি, দাম ঠিক ছিল, ডেলিভারি একদিন দেরি হইছে',
    reviewLength: 'medium', variantCount: '3', writingSample: 'দামটা ঠিকই ছিল 8V46+Q4J',
    avoidPhrases: ['এক কথায় 8V46+Q4J']
};

test('personal draft leads with notes, excludes category conflict, separates analysis and voice', () => {
    const instruction = system(options);
    const prompt = user(shop, options, { includeImagePrompt: true });
    assert.match(instruction, /first-person/);
    assert.match(instruction, /outside my review/);
    assert.match(instruction, /Write in Bangla/);
    assert.ok(prompt.indexOf(options.userVibe) < prompt.indexOf(shop.reviews[0]));
    assert.match(prompt, /Hardware and building materials shop/);
    assert.match(prompt, /Maheshpur - Bhairaba Rd, Maheshpur/);
    assert.doesNotMatch(prompt, /8V46|7340|Gas station|cement bags|Weave the three/i);
    assert.match(prompt, /Voice sample only/);
    assert.match(prompt, /Exactly 3 variants/);
    assert.match(prompt, /image_prompt/);
});

test('each persona changes the focus in both modes and language choice wins', () => {
    for (const personaStyle of ['Local Guide', 'Food Critic', 'Traveler', 'Family Visitor', 'Business Visitor']) {
        for (const userVibe of ['', 'দাম বেশি']) {
            const o = { ...options, personaStyle, userVibe, languageMode: 'en' };
            assert.ok(system(o).includes('Perspective: ' + personaStyle));
            assert.match(system(o), /everyday English/);
            assert.doesNotMatch(user(shop, o, { includeImagePrompt: false }), /image_prompt/);
        }
    }
    assert.match(system({ ...options, languageMode: 'bn', userVibe: '' }), /Write in Bangla/);
});

test('an overview keeps useful sentences, drops visit claims, stars and fabricated dialogue', () => {
    const result = { variants: [
        { review: 'আমি কাল গেছি। ডেলিভারিতে দেরির কথা কয়েকজন বলেছেন।', rating: 5 },
        { review: 'We ordered two bags.', rating: 4 },
        { review: 'ডেলিভারিতে দেরির কথা কয়েকজন বলেছেন।', rating: 3 }
    ], visual: { spokenLine: 'আমি কাল গেছি' } };
    assert.deepEqual(finishDrafts(result, {}), [
        { review: 'ডেলিভারিতে দেরির কথা কয়েকজন বলেছেন।', rating: null, imagePrompt: '' }
    ]);
    assert.equal(result.visual.spokenLine, '');
    const prompt = user({ ...shop, reviews: [] }, { ...options, userVibe: '', sentiment: 'Negative' }, {});
    assert.match(prompt, /rating to 0/);
    assert.match(prompt, /pinpoint the problem calmly/);
    assert.match(prompt, /No comments/);
});

test('personal review retains the voice and rating, strips code sentences and visual codes', () => {
    const variant = { review: options.userVibe + '। ঠিকানার জন্য 8V46+Q4J ব্যবহার করেন।', imagePrompt: '8V46+Q4J, counter', rating: 3 };
    assert.deepEqual(finishDrafts({ variants: [variant] }, options), [
        { review: options.userVibe + '।', imagePrompt: 'counter', rating: 3 }
    ]);
});

test('the Enterprise example loses the pump, Plus Code and navigation pitch, preserving real feedback', () => {
    const review = 'মহেশপুর–ভৈরবা রোড দিয়ে গেলে তেল নেওয়ার জন্য এই পাম্পটা মনে রাখার মতো। দাম ঠিকই ছিল। আগে না এসে থাকলে ম্যাপে পুরো নাম ‘M/s Bappy Enterprise’ দিয়ে পিনটা মিলিয়ে নিতে পারেন। ঠিকানার জন্য 8V46+Q4J কোডটাও কাজে লাগবে। রওনা দেওয়ার আগে পিনটা সেভ করে রাখলে পথে আবার নাম লিখে খুঁজতে হবে না।';
    const result = { variants: [{ review }], visual: { spokenLine: 'তেল নিতে থামলাম' } };
    assert.equal(finishDrafts(result, options, shop)[0].review, 'দাম ঠিকই ছিল।');
    assert.equal(result.visual.spokenLine, '');
    const corrected = { ...shop, businessKey: 'fuel' };
    const visit = 'তেল নিতে গেছি। ম্যাপে পিনটা ভুল।';
    assert.equal(finishDrafts({ variants: [{ review: visit }] }, { userVibe: visit }, corrected)[0].review, visit);
});

test('category keywords in the visitor’s notes still belong in their draft', () => {
    for (const [info, review] of [
        [shop, 'I bought a diesel generator.'],
        [{ category: 'Grocery store', businessKey: 'restaurant' }, 'I ordered fried rice.']
    ]) {
        const result = { variants: [{ review }], visual: { spokenLine: review } };
        assert.equal(finishDrafts(result, { userVibe: review }, info)[0].review, review);
        assert.equal(result.visual.spokenLine, review);
    }
});

test('an entirely wrong answer returns only editable notes with no rating or dialogue', () => {
    const result = { variants: [{ review: 'এই পাম্পটা ভালো। পিনটা সেভ করে রাখুন।', rating: 5 }], visual: { spokenLine: 'ভালোই ছিল।' } };
    assert.deepEqual(finishDrafts(result, options, shop), [
        { review: options.userVibe, rating: null, imagePrompt: '', notesOnly: true }
    ]);
    assert.equal(result.visual.spokenLine, '');
    assert.deepEqual(finishDrafts(result, {}, shop), []);
});

test('Binodia Long uses the main length target and a personal voice without notes or a sample', () => {
    const info = { name: 'Binodia Family Park', address: 'বিনোদিয়া ফ্যামিলি পার্ক Highway, Jashore 7400',
        category: 'Park', ratingValue: 4.3, reviewCount: 1249, topics: ['picnic (23)'], reviews: ['শান্ত পরিবেশ', 'ছোট লেক'] };
    const o = { ...options, sentiment: 'Positive', userVibe: '', writingSample: '', reviewLength: 'long', variantCount: 1 };
    const prompt = system(o, info) + user(info, o, { includeImagePrompt: false });
    assert.match(prompt, /Write in Bangla/);
    assert.match(prompt, /atmosphere/);
    assert.doesNotMatch(prompt, /collection works/);
    assert.match(prompt, /90–150 words/);
    assert.match(prompt, /5–7 complete/);
    assert.match(prompt, /first person for judgement/);
    assert.match(prompt, /"type":"Park"/);
    assert.match(prompt, /"reviewCount":1249/);
    assert.match(prompt, /picnic \(23\)/);
    assert.doesNotMatch(prompt, /one factual line|short, useful|overview|No first person|shop|inventory|Voice sample only/i);
    const lines = ['আমার মনে হয় বিকেলে যাওয়াই ভালো।', 'আমি হলে একটু সময় হাতে রাখতাম।', 'জায়গাটা খোলামেলা।', 'ছোট একটা লেক আছে।', 'পরিবার নিয়ে যেতে পারেন।'];
    const review = ReviewPrompts.reviewText(lines);
    assert.equal(finishDrafts({ variants: [{ review }] }, o, info)[0].review, lines.join(' '));
    assert.equal(ReviewPrompts.reviewText(review), review);
});

test('no notes still yields Bangla narration for an English review', () => {
    const o = { ...options, userVibe: '', languageMode: 'en', personaStyle: 'Traveler', videoSeconds: 12 };
    const info = { name: 'Binodia Family Park', category: 'Park' };
    const prompt = user(info, o, { includeImagePrompt: false });
    assert.match(prompt, /spoken_line.*conversational Bangla.*Traveler.*maximum 22/);
    assert.match(system(o, info), /everyday English/);
    const spokenLine = 'চলুন, পার্কের এই সবুজ পথটা ধরে একটু ঘুরে দেখি।';
    const result = { variants: [{ review: 'A peaceful spot for a walk.' }], visual: { spokenLine } };
    finishDrafts(result, o, info);
    assert.equal(result.visual.spokenLine, spokenLine);
    assert.match(user(info, { ...o, videoSeconds: 5 }, {}), /maximum 8/);
});

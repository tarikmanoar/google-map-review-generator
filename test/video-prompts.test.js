const test = require('node:test');
const assert = require('node:assert/strict');
require('../place-facts.js');
require('../video-prompts.js');
const { composeVideoPrompt, composeCharacterStill, VIDEO_DURATION_CHOICES } = globalThis.VideoPrompts;

const place = {
    name: 'M/s Bappy Enterprise', category: 'Gas station',
    address: '8V46+Q4J, Maheshpur - Bhairaba Rd, Maheshpur 7340, Bangladesh'
};
const personas = ['Local Guide', 'Traveler', 'Family Visitor', 'Business Visitor', 'Food Critic'];

test('every persona uses the resolved trade and one coherent shot, even with old conflicting visuals', () => {
    const visual = { setting: 'fuel station', signature: 'petrol nozzle' };
    for (const target of ['flow', 'generic']) {
        const cameras = new Set();
        for (const persona of personas) {
            const args = [persona, place, 'Restaurant seating.', visual, { target, character: 'Manoar' }];
            const { text } = composeVideoPrompt(...args);
            cameras.add(text.split('\n').find(line => line.startsWith('Camera:')));
            assert.match(text, /cement bags/);
            assert.match(text, /Maheshpur - Bhairaba Rd, Maheshpur/);
            assert.doesNotMatch(text, /8V46|7340|petrol|fuel|gas station|seating|coffee|plate|restaurant|undefined/i);
            if (target === 'flow') {
                const still = composeCharacterStill(...args);
                assert.match(still, /@Manoar/);
                assert.match(still, /cement bags/);
                assert.ok(still.startsWith(text.split('\n')[1]));
            } else {
                assert.match(text, /facing away/);
                assert.doesNotMatch(text, /@Manoar/);
            }
        }
        assert.equal(cameras.size, personas.length);
    }
});

test('each duration yields contiguous shot timings with the selected aspect', () => {
    for (const [target, choices] of Object.entries(VIDEO_DURATION_CHOICES)) {
        for (const [duration] of choices) {
            const { text, ratio, seconds } = composeVideoPrompt('Traveler', place, '', null, { target, duration, videoAspect: '9:16' });
            assert.equal(ratio, '9:16');
            assert.equal(seconds, Number(duration));
            let end = 0;
            for (const [, from, to] of text.matchAll(/^(\d+)-(\d+)s:/gm)) {
                assert.equal(Number(from), end);
                assert.ok(Number(to) > end);
                end = Number(to);
            }
            assert.equal(end, seconds);
        }
    }
    const auto = (target, aspectRatio) => composeVideoPrompt('Local Guide', place, '', null, { target, aspectRatio }).ratio;
    assert.equal(auto('flow', '1:1'), '9:16');
    assert.equal(auto('generic', '1:1'), '1:1');
    assert.equal(auto('generic', '4:3'), '16:9');
    assert.equal(auto('promo', '4:5'), '16:9');
});

test('a short Bangla note is spoken once by the selected guide or traveler', () => {
    const info = { name: 'Pizzaburg', category: 'Restaurant' };
    const line = 'পিজ্জাটা গরমই ছিল।';
    const render = (target, persona, spokenLine, dialogue = true) => composeVideoPrompt(persona, info, '',
        { signature: 'thin crust pizza', setting: 'open kitchen', spokenLine },
        { target, dialogue, duration: '5' }).text;
    const food = render('flow', 'Food Critic', line);
    assert.match(food, /thin crust pizza/);
    assert.match(food, /open kitchen/);
    assert.equal(food.split(line).length, 2);
    assert.match(render('generic', 'Traveler', line), /পিজ্জাটা/);
    assert.match(render('generic', 'Local Guide', line), /পিজ্জাটা/);
    assert.match(render('flow', 'Traveler', line, false), /no dialogue/);
    assert.doesNotMatch(render('flow', 'Traveler', 'পিন 8V46+Q4J'), /8V46/);
});

test('advert uses sign edits and keeps the flat and mounted compositions distinct', () => {
    const info = { ...place, businessKey: 'grocery', signLocation: '8V46+Q4J, মহেশপুর', signItems: 'চাল, ডাল' };
    const render = signStyle => composeVideoPrompt('Food Critic', info, '', null, { target: 'promo', signStyle }).text;
    const flat = render('flat');
    assert.match(flat, /exact name, location/);
    assert.match(flat, /মহেশপুর/);
    assert.match(flat, /চাল, ডাল/);
    assert.match(flat, /printed illustration/);
    assert.doesNotMatch(flat, /8V46|Maheshpur|fuel|cement|entrance|@me/);
    assert.match(render('shopfront'), /entrance/);
    const visitor = composeVideoPrompt('Local Guide', info, '', { signature: 'fuel' }, { target: 'flow' }).text;
    assert.match(visitor, /চাল/);
    assert.doesNotMatch(visitor, /fuel|cement/);
});

test('legacy results use only the opening setting of an image prompt', () => {
    const { text } = composeVideoPrompt('Local Guide', { name: 'New Jolly Jewellers' },
        'A mirrored counter in 8V46+Q4J Mirpur. Shot on 85mm.', null, { target: 'generic' });
    assert.match(text, /mirrored counter/);
    assert.match(text, /bangle/);
    assert.doesNotMatch(text, /8V46|85mm/);
});

test('a fresh brief for a corrected trade can be used until the next type change', () => {
    const visual = { businessKey: 'hardware', setting: 'red concrete floor', signature: 'steel rods', spokenLine: 'রড কিনছি' };
    const render = info => composeVideoPrompt('Local Guide', info, '', visual, { target: 'flow', dialogue: true }).text;
    assert.match(render(place), /red concrete floor/);
    assert.match(render(place), /রড কিনছি/);
    const edited = render({ ...place, businessKey: 'grocery' });
    assert.match(edited, /rice/);
    assert.doesNotMatch(edited, /concrete|steel|রড/);
});

test('the park promo becomes a location film without requiring sign artwork', () => {
    const park = { name: 'Binodia Family Park', category: 'Park', address: '8V46+Q4J, Jashore 7400' };
    for (const [duration] of VIDEO_DURATION_CHOICES.promo) {
        const { text, ratio } = composeVideoPrompt('Local Guide', park, '',
            { setting: 'a shaded walkway', signature: 'a small lake' },
            { target: 'promo', duration, aspectRatio: '9:16', signStyle: 'flat' });
        assert.equal(ratio, '9:16');
        assert.match(text, /Binodia Family Park.*Jashore.*shaded walkway/);
        assert.match(text, /a small lake/);
        assert.ok(text.includes('-' + duration + 's:'));
        assert.doesNotMatch(text, /8V46|7400|signboard|shop|goods|advert|supplied|undefined/i);
    }
});

test('all public place personas and character stills stay in the location', () => {
    for (const persona of personas) {
        for (const target of ['flow', 'generic']) {
            const args = [persona, { name: 'বিনোদিয়া ফ্যামিলি পার্ক', signItems: 'cement bags' }, '', null, { target }];
            const { text } = composeVideoPrompt(...args);
            const still = composeCharacterStill(...args);
            assert.match(text, /greenery/);
            assert.match(still, /greenery/);
            assert.doesNotMatch(text + still, /service area|counter|cement|signboard|dish|meal|undefined/i);
        }
    }
});

test('all video tools default to 12 seconds and cap out-of-range settings', () => {
    for (const [target, choices] of Object.entries(VIDEO_DURATION_CHOICES)) {
        assert.equal(Math.max(...choices.map(([value]) => Number(value))), 12);
        for (const duration of [undefined, '13', '120']) {
            const { seconds, text } = composeVideoPrompt('Traveler', place, '', null, { target, duration });
            assert.equal(seconds, 12);
            assert.match(text, /-12s:/);
        }
    }
});

test('Binodia without notes has one Bangla line in each persona and can play silently', () => {
    const park = { name: 'Binodia Family Park', category: 'Park' };
    for (const target of ['promo', 'flow', 'generic']) {
        for (const persona of ['Local Guide', 'Traveler']) {
            const render = dialogue => composeVideoPrompt(persona, park, '', null, { target, dialogue }).text;
            const spoken = render(true);
            assert.match(spoken, /Bangla/i);
            assert.match(spoken, new RegExp(persona, 'i'));
            assert.match(spoken, target === 'flow' ? /lip[ -]?sync/i : /voice[ -]?over/i);
            assert.doesNotMatch(spoken, /no dialogue/i);
            const lines = Array.from(spoken.matchAll(/“([^”]+)”/g));
            assert.equal(lines.length, 1);
            assert.match(lines[0][1], /[অ-হ]/);
            const silent = render(false);
            assert.match(silent, /no dialogue/i);
            assert.doesNotMatch(silent, /“/);
        }
    }
});

test('invalid or overlong speech falls back to a short Bangla line even for an advert', () => {
    for (const target of ['promo', 'flow', 'generic']) {
        for (const spokenLine of ['Visit today.', 'ভালোলাগা '.repeat(50).trim(), 'পিন 8V46+Q4J']) {
            const { text } = composeVideoPrompt('Traveler', place, '', { spokenLine }, { target, dialogue: true, duration: '5' });
            assert.match(text, /“[^”]*[অ-হ][^”]*”/);
            assert.doesNotMatch(text, /Visit today|ভালোলাগা|8V46|no dialogue/);
        }
    }
});

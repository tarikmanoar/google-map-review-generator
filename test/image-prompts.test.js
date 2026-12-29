const test = require('node:test');
const assert = require('node:assert/strict');
require('../place-facts');
require('../image-prompts');
const { composeImagePrompt: prompt } = globalThis.ImagePrompts;
const shop = { name: 'M/s Bappy Enterprise', category: 'Gas station', address: '8V46+Q4J, Maheshpur 7340' };

test('a conflicting legacy scene cannot turn the photo set back into a pump', () => {
    const options = { varyImages: true, shots: ['gas station', 'red nozzle', 'diesel dispenser'] };
    const list = [0, 1, 2].map(i => prompt('Fuel station in Maheshpur', options, i, shop));
    assert.match(list[0], /Wide .*loading path/);
    assert.match(list[1], /Close .*steel rods/);
    assert.match(list[2], /Medium .*cement sacks/);
    for (const text of list) {
        assert.match(text, /Hardware and building materials shop, Maheshpur/);
        assert.doesNotMatch(text, /7340|8V46|fuel|nozzle|dispenser|gas station|seating/i);
    }
});

test('all three shot ideas are used once and repetition remains an explicit choice', () => {
    const info = { name: 'New Jolly Jewellers' };
    const options = { varyImages: true, shots: ['aisle', 'gold links', 'display case'], imageStyle: 'night-vibrant' };
    options.shots.forEach((shot, i) => {
        const text = prompt('wood panelling', options, i, info);
        assert.ok(text.includes(shot));
        assert.ok(!text.includes(options.shots[(i + 1) % 3]));
        assert.match(text, /wood panelling.*Night exposure/);
    });
    options.varyImages = false;
    assert.equal(prompt('', options, 0, info), prompt('', options, 2, info));
});

test('missing or identical shots have fallbacks and edited goods take priority', () => {
    const opts = { varyImages: true, shots: ['barber chair', 'barber chair', 'barber chair'] };
    const salon = { name: 'Star Salon' };
    assert.match(prompt('', opts, 1, salon), /scissors/);
    assert.match(prompt('', opts, 2, salon), /footrest/);
    assert.match(prompt('', opts, 1, { ...shop, signItems: 'paint tins, hammers' }), /hammers/);
    assert.match(PlaceFacts.signItemsOf({ name: 'PizzaBurg' }), /pizza/);
    for (const { key } of PlaceFacts.BUSINESS_TYPES) {
        for (const i of [0, 1, 2]) {
            assert.doesNotMatch(prompt('', { varyImages: true }, i, { businessKey: key }), /undefined|Subject: \./);
        }
    }
});

test('grounded photos include a search name without printing it', () => {
    const info = { name: 'PizzaBurg', category: 'Restaurant', address: 'Dhaka' };
    const text = prompt('', { useImageGrounding: true }, 0, info);
    assert.match(text, /PizzaBurg/);
    assert.match(text, /Do not print/);
});

test('Binodia Family Park starts with the park itself and has four distinct scenes', () => {
    const info = { name: 'Binodia Family Park', category: 'Park', address: '8V46+Q4J, Jashore 7400', signItems: 'cement bags' };
    const shots = ['shaded walking route', 'leaf texture', 'lake edge', 'path seen from the water'];
    const list = shots.map((shot, i) => {
        const text = prompt('Green canopy over a path', { shots, varyImages: true }, i, info);
        assert.ok(text.includes(shot));
        assert.match(text, /Binodia Family Park/);
        assert.match(text, /Jashore/);
        assert.doesNotMatch(text, /8V46|7400|shop|cement|signboard|undefined/i);
        return text;
    });
    assert.match(list[0], /establishing/);
    assert.match(list[3], /Reverse/);
    assert.equal(prompt('Green canopy over a path', { shots, varyImages: false }, 3, info), list[0]);
});

test('public places have four fallback photo subjects without a model brief', () => {
    for (const businessKey of ['park', 'attraction', 'education', 'worship', 'transit']) {
        const photos = [0, 1, 2, 3].map(i => prompt('', {}, i, { businessKey }));
        const subjects = photos.map(text => text.match(/Subject: ([^.]+)/)[1]);
        assert.equal(new Set(subjects).size, 4);
        assert.doesNotMatch(photos.join(' '), /undefined|counter|shop|signboard/i);
    }
});

test('shopping mall shots preserve the building and specialise its tenant displays', () => {
    const place = { name: 'Jess Tower', category: 'Shopping mall', address: 'Jashore 7400' };
    const set = [0, 1, 2].map(i => prompt('', {}, i, place)).join(' ');
    assert.match(set, /shopping arcade/);
    assert.match(set, /keyboard and mouse/);
    assert.doesNotMatch(set, /ceiling fans|LED bulbs|undefined/);
    assert.doesNotMatch(prompt('', {}, 0, { ...place, name: 'Other Mall' }), /laptop/);
});

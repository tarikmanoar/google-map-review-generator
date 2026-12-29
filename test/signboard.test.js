const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
require('../place-facts.js');
require('../signboard.js');
const { Signboard, PlaceFacts } = globalThis;

test('the printed artwork matches the selected trade and editable goods', () => {
    for (const key of ['hardware', 'fuel', 'grocery', 'sanitary', 'electronics']) {
        const { items } = PlaceFacts.businessType(key);
        assert.ok(Signboard.artworkPrompt(items).includes(items));
    }
    assert.match(Signboard.artworkPrompt('চাল, ডাল'), /চাল, ডাল/);
    assert.match(Signboard.artworkPrompt(''), /decorative border/);
});

test('the frontage uses the resolved trade, area and physical goods, not printed symbols', () => {
    const { type } = PlaceFacts.resolveBusiness({ name: 'M/s Bappy Enterprise', category: 'Gas station' });
    const prompt = Signboard.shopfrontPrompt(type, type.items, '8V46+Q4J, Maheshpur');
    assert.match(prompt, /Maheshpur/);
    assert.match(prompt, /cement bags/);
    assert.doesNotMatch(prompt, /8V46|gas station|fuel/i);
    const fuel = PlaceFacts.businessType('fuel');
    const forecourt = Signboard.shopfrontPrompt(fuel, fuel.items);
    assert.match(forecourt, /dispenser/);
    assert.doesNotMatch(forecourt, /icon|shelves/);
});

// Record the actual draw calls without requiring a Chrome session or model key.
function recordingCanvas() {
    const lines = [];
    const pictures = [];
    const scales = [];
    const ctx = {
        scale(x, y) { scales.push([x, y]); },
        save() {}, restore() {}, fillRect() {}, arc() {}, beginPath() {}, closePath() {},
        moveTo() {}, lineTo() {}, fill() {},
        createLinearGradient: () => ({ addColorStop() {} }),
        measureText(text) { return { width: text.length * 16 }; },
        fillText(text) { lines.push(text); },
        drawImage(...args) { pictures.push(args); },
        getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
    };
    const sandbox = {
        PlaceFacts,
        createImageBitmap: async (id) => ({ id, width: 1024, height: 1024, close() {} }),
        document: { createElement: () => ({ getContext: () => ctx, toBlob(cb) { cb({ size: 1, width: this.width, height: this.height }); } }) }
    };
    vm.runInNewContext(fs.readFileSync(require.resolve('../signboard.js'), 'utf8'), sandbox);
    return { lines, pictures, scales, compose: sandbox.Signboard.compose };
}

test('a mounted board keeps the full bilingual name, area and artwork without extra lettering', async () => {
    const { lines, pictures, compose } = recordingCanvas();
    const name = 'মেসার্স বাপ্পি এন্টারপ্রাইজ '.repeat(8) + 'Bappy Enterprise Ltd.';
    const location = 'মহেশপুর রোড, মহেশপুর';
    await compose({ name, location: '8V46+Q4J, ' + location, artwork: 'goods', scene: 'street', colour: '#135' });
    assert.equal(lines.join(' '), name + ' ' + location);
    const [scene, , y, , h] = pictures[0];
    assert.equal(scene.id, 'street');
    assert.ok(Math.abs(y + h * 0.4 - 1024 * 0.4) < 1);
    assert.ok(pictures.some(args => args[0].id === 'goods' && args.length === 9));
});

test('a flat board has no street or invented location when only a code was available', async () => {
    const { lines, pictures, compose } = recordingCanvas();
    await compose({ name: 'মা স্টোর', location: '8V46+Q4J', artwork: 'goods', colour: '#135' });
    assert.deepEqual(lines, ['মা স্টোর']);
    assert.ok(pictures.every(args => args[0].id === 'goods'));
});

test('a shopping mall has a shared entrance and tenant displays reflecting selected goods', () => {
    const mall = { key: 'mall', label: 'Shopping mall' };
    const goods = 'laptops, keyboards, mice, headphones';
    const shop = Signboard.shopfrontPrompt(mall, goods, 'Jashore');
    assert.match(shop, /shopping mall in Jashore/);
    assert.match(shop, /central arcade/);
    assert.match(shop, /multiple distinct glass-fronted tenant shops/);
    assert.ok(shop.includes(goods));
    assert.ok(Signboard.artworkPrompt(goods).includes(goods));
    assert.doesNotMatch(shop, /bulb|ceiling fan|switch|socket/i);
});

test('mounted and flat signs draw directly at the selected resolution', async () => {
    for (const [imageQuality, scale] of [['512', 1], ['1K', 1], ['2K', 1.5], ['4K', 2.5]]) {
        for (const scene of [null, 'mall']) {
            const { compose, lines, scales } = recordingCanvas();
            const blob = await compose({ artwork: 'icons', name: 'Jess Tower', location: 'Jashore', colour: '#135', scene, imageQuality });
            assert.deepEqual(lines, ['Jess Tower', 'Jashore']);
            assert.deepEqual([blob.width, blob.height], [1536 * scale, 1024 * scale]);
            assert.deepEqual(scales, [[scale, scale]]);
        }
    }
});

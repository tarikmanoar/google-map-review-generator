const test = require('node:test');
const assert = require('node:assert/strict');
require('../place-facts.js');
const P = globalThis.PlaceFacts;

const typeOf = (name, category) => P.resolveBusiness({ name, category });

test('an "Enterprise" is a building materials shop even when Maps says gas station', () => {
    const b = typeOf('M/s Bappy Enterprise', 'Gas station');
    assert.equal(b.type.key, 'hardware');
    assert.equal(b.source, 'enterprise');
    assert.equal(b.conflict, true);
    assert.equal(typeOf('মেসার্স বাপ্পি এন্টারপ্রাইজ', 'গ্যাস স্টেশন').type.key, 'hardware');
});

test('a trade named in the title beats both "Enterprise" and the category', () => {
    assert.equal(typeOf('Rahim Electronics Enterprise', 'Hardware store').type.key, 'electronics');
    assert.equal(typeOf('Mollah Filling Station', 'Store').type.key, 'fuel');
    assert.equal(typeOf('New Jolly Jewellers', 'Gas station').type.key, 'jewellery');
    assert.equal(typeOf('সেরাজ হোটেল এন্ড রেস্টুরেন্ট', '').type.key, 'restaurant');
    assert.equal(typeOf('Seraj Hotel and Restaurant', 'Hotel').type.key, 'restaurant');
    assert.equal(typeOf('করিম স্যানিটারি', 'Hardware store').type.key, 'sanitary');
    assert.equal(typeOf('মা মুদি দোকান', '').type.key, 'grocery');
});

test('the category is used only when the name says nothing', () => {
    const b = typeOf('Pizzaburg', 'Restaurant');
    assert.deepEqual([b.type.key, b.conflict], ['restaurant', false]);
    assert.equal(typeOf('Bhai Bhai Store', 'Clothing store').type.key, 'fashion');
    assert.equal(typeOf('Bhai Bhai Store', 'Not specified').type.key, 'grocery');
    assert.equal(typeOf('Lalbagh Fort', 'Tourist attraction').type.key, 'attraction');
    assert.equal(typeOf('', '').type.key, 'general');
});

test('Bangla electric and electronics names are told apart', () => {
    assert.equal(typeOf('রহিম ইলেকট্রিক', '').type.key, 'electrical');
    assert.equal(typeOf('রহিম ইলেকট্রনিক্স', '').type.key, 'electronics');
});

test('Plus Codes are removed from addresses', () => {
    assert.equal(P.stripPlusCodes('8V46+Q4J, Maheshpur - Bhairaba Rd, Maheshpur 7340'), 'Maheshpur - Bhairaba Rd, Maheshpur 7340');
    assert.equal(P.stripPlusCodes('8V46+Q4J মহেশপুর'), 'মহেশপুর');
    assert.equal(P.stripPlusCodes('8V46+Q4J'), '');
    assert.equal(P.stripPlusCodes('House 12, Road 5'), 'House 12, Road 5');
    assert.equal(P.hasPlusCode('2345+23'), false);
});

test('the area drops the code, postcode, country and repeats, and adds nothing', () => {
    assert.equal(P.areaOf('8V46+Q4J, Maheshpur - Bhairaba Rd, Maheshpur 7340, Bangladesh'), 'Maheshpur - Bhairaba Rd, Maheshpur');
    assert.equal(P.areaOf('Road 5, Mirpur 1, Dhaka 1216, Dhaka'), 'Road 5, Mirpur 1, Dhaka');
    assert.equal(P.areaOf('মহেশপুর রোড, মহেশপুর ৭৩৪০, বাংলাদেশ'), 'মহেশপুর রোড, মহেশপুর');
});

test('a sentence built around a Plus Code is dropped whole', () => {
    const out = P.dropPlusCodeSentences('দাম ঠিক ছিল। ঠিকানার জন্য 8V46+Q4J কোডটাও কাজে লাগবে। আবার যাব।');
    assert.equal(out, 'দাম ঠিক ছিল। আবার যাব।');
    assert.equal(P.dropPlusCodeSentences('No code here.'), 'No code here.');
});

test('unfinished note starters do not count as notes', () => {
    assert.equal(P.hasVisitNotes(''), false);
    assert.equal(P.hasVisitNotes('ভালো'), true);
    assert.equal(P.hasVisitNotes('দাম বেশি'), true);
    assert.equal(P.hasVisitNotes('দাম: ৫৫০'), true);
    assert.equal(P.hasVisitNotes('8V46+Q4J'), false);
    assert.equal(P.hasVisitNotes(P.NOTE_STARTERS.map(s => s.text).join('\n')), false);
    assert.equal(P.hasVisitNotes('কী কিনেছি: \nদাম: ৫৫০ টাকা বস্তা'), true);
    assert.equal(P.visitNotes('কী কিনেছি: \nদাম: ৫৫০ টাকা বস্তা'), 'দাম: ৫৫০ টাকা বস্তা');
    assert.equal(P.hasVisitNotes('১০ বস্তা সিমেন্ট কিনছি'), true);
});

test('short Bangla trade words do not match inside other names', () => {
    assert.equal(typeOf('বালিয়াকান্দি ফার্নিচার', '').type.key, 'furniture');
    assert.equal(typeOf('ডালিয়া', '').type.key, 'general');
    assert.equal(typeOf('ভাই ভাই রড ঘর', '').type.key, 'hardware');
    assert.equal(typeOf('চালের আড়ত', '').type.key, 'grocery');
});

test('an overview that claims a visit is caught', () => {
    assert.equal(P.claimsVisit('গত সপ্তাহে সিমেন্ট কিনতে গিয়েছিলাম।'), true);
    assert.equal(P.claimsVisit('We ordered ten bags.'), true);
    assert.equal(P.claimsVisit('অনেকে বলে দাম ঠিক আছে, তবে ডেলিভারি দেরি হয়।'), false);
    assert.equal(P.claimsVisit('Visitors mention fair prices and slow delivery. IT is not sold here.'), false);
});

test('short and full Plus Codes stay out of corrected fields', () => {
    const info = { name: 'Bappy Enterprise', category: 'Gas station', signLocation: '8V46+Q4J, বাজার', signItems: 'V5+F8, রড' };
    assert.equal(P.signLocationOf(info), 'বাজার');
    assert.equal(P.signItemsOf(info), 'রড');
    assert.equal(P.areaOf('7MJ48V46+Q4JX, Dhaka 1216'), 'Dhaka');
    assert.equal(P.signLocationOf({ address: 'Address not found' }), '');
    assert.equal(P.businessLabel(P.businessOf({ ...info, businessKey: 'general' })), 'Shop');
    assert.equal(P.businessOf({ ...info, businessKey: 'fuel' }).type.key, 'fuel');
    assert.equal(typeOf('PizzaBurg', 'Store').type.key, 'restaurant');
});

test('recognises public places without a manual trade or reference sample', () => {
    for (const name of ['Binodia Family Park', 'বিনোদিয়া ফ্যামিলি পার্ক']) {
        assert.equal(typeOf(name, 'Park').type.key, 'park');
        assert.equal(P.isPublicPlace({ name }), true);
    }
    assert.equal(P.isPublicPlace({ name: 'Binodia', category: 'Park' }), true);
    assert.equal(P.isPublicPlace({ name: 'Binodia Family Park', businessKey: 'restaurant' }), false);
    assert.equal(P.isPublicPlace({ name: 'Park View Restaurant' }), false);
    assert.equal(P.isPublicPlace({ name: 'Park View', category: 'Electronics store' }), false);
});

test('Jess Tower keeps its mall type with local computer and accessory illustrations', () => {
    const mall = { name: 'Jess Tower', address: 'Jashore 7400', category: 'Shopping mall' };
    assert.equal(P.businessOf(mall).type.key, 'mall');
    for (const item of ['laptop', 'monitor', 'keyboard', 'mouse', 'headphones', 'router']) {
        assert.ok(P.signItemsOf(mall).includes(item));
    }
    assert.equal(P.signItemsOf({ ...mall, signItems: 'printers' }), 'printers');
    assert.equal(P.computerMall({ ...mall, businessKey: 'electrical' }), false);
    assert.equal(P.computerMall({ ...mall, name: 'Central Plaza' }), false);
    assert.equal(P.computerMall({ ...mall, name: 'Central Plaza', reviews: ['কম্পিউটার', 'ল্যাপটপ'] }), true);
    assert.equal(P.computerMall({ name: 'জেস টাওয়ার', address: 'যশোর', category: 'শপিং মল' }), true);
    assert.equal(typeOf('Metro Shopping Centre', '').type.key, 'mall');
});

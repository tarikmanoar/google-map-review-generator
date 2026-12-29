// What the panel may safely say about a place, worked out before any prompt.
//
// Google Maps listings in Bangladesh often carry the wrong category, and their
// addresses often start with a Plus Code. Both used to go straight into the
// prompts, which is how a cement-and-rod shop got reviewed as a fuel pump.
// Everything here is pure, so it can be tested with `node --test`.
(function (root) {
    // ---------- Location ----------
    // Open Location Code: short or full prefix, "+", 2-7 more, from a fixed alphabet.
    const PLUS_CODE = /(?<![A-Za-z0-9+])(?:[23456789CFGHJMPQRVWX]{2}){1,4}\+[23456789CFGHJMPQRVWX]{2,7}(?![A-Za-z0-9+])/gi;
    const COUNTRY = /^(bangladesh|বাংলাদেশ)$/i;

    // All-digit matches ("2345+23") are ordinary numbers far more often.
    function isPlusCode(match) {
        return /[A-Za-z]/.test(match);
    }

    function hasPlusCode(text) {
        return (String(text || '').match(PLUS_CODE) || []).some(isPlusCode);
    }

    function stripPlusCodes(text) {
        return String(text || '')
            .replace(PLUS_CODE, m => (isPlusCode(m) ? '' : m))
            .replace(/\s+,/g, ',')
            .replace(/,(\s*,)+/g, ',')
            .replace(/[ \t]{2,}/g, ' ')
            .replace(/^[\s,،·-]+|[\s,،·-]+$/g, '');
    }

    // Cutting only the code out of a sentence leaves a sentence about nothing
    // ("the code will also help"), so a finished text loses the whole sentence.
    function dropPlusCodeSentences(text) {
        const source = String(text || '');
        if (!hasPlusCode(source)) return source;
        const kept = (source.match(/[^।.!?\n]+[।.!?]*|\n/g) || []).filter(s => !hasPlusCode(s)).join('');
        const tidy = kept.replace(/[ \t]{2,}/g, ' ').trim();
        return tidy || stripPlusCodes(source);
    }

    // "8V46+Q4J, Maheshpur - Bhairaba Rd, Maheshpur 7340, Bangladesh"
    //   -> "Maheshpur - Bhairaba Rd, Maheshpur"
    // Only trims what the listing says; it never adds a landmark or a district.
    function areaOf(address) {
        const seen = new Set();
        return stripPlusCodes(address)
            .split(',')
            .map(part => part.trim().replace(/[\s-]+[\d০-৯]{4,6}$/, ''))
            .filter(part => {
                const key = part.toLowerCase();
                if (!part || COUNTRY.test(part) || /^[\d০-৯\s-]+$/.test(part) || seen.has(key)) return false;
                seen.add(key);
                return true;
            })
            .join(', ');
    }

    // ---------- Business type ----------
    // Checked in order, so the narrower trades come before the broad ones.
    // Short Bangla words match only as whole words: "বালি" (sand) is also the
    // start of place names such as বালিয়াকান্দি.
    // `items` are what a sign for that trade usually shows; the user can edit
    // them. `colour` is the sign's header band.
    const BUSINESS_TYPES = [
        { key: 'mall', label: 'Shopping mall', items: 'shopping bags, a shirt, shoes, a wristwatch, a smartphone', colour: '#10365b',
            match: /\b(?:shopping (?:mall|cent(?:er|re)|complex|plaza)|mall)\b|শপিং\s*(?:মল|সেন্টার|কমপ্লেক্স|প্লাজা)/i },
        { key: 'sanitary', label: 'Sanitary and tiles shop', items: 'washbasins, chrome taps, a commode, shower heads, PVC pipes, stacked tiles', colour: '#0b5c8a',
            match: /\b(sanitary|sanitaryware|tiles?|bathroom)\b|স্যানিটারি|সেনিটারি|টাইলস/i },
        { key: 'hardware', label: 'Hardware and building materials shop', items: 'cement bags, bundles of steel rods, a heap of sand, bricks, paint tins, hand tools', colour: '#a3341f',
            match: /\b(hardware|cement|steel|iron|building materials?|construction materials?|bricks?|paints?|rod)\b|হার্ডওয়্যার|হার্ডওয়ার|সিমেন্ট|স্টিল|ইট ভাটা|(?<![\p{L}\p{M}])(?:রড|বালি)(?:ের|র|য়ের)?(?![\p{L}\p{M}])/iu },
        { key: 'electrical', label: 'Electrical goods shop', items: 'LED bulbs, ceiling fans, coils of cable, switches and sockets', colour: '#7a4b00',
            match: /\b(electric|electrical|electricals)\b|ইলেকট্রিক(?!্)|ইলেক্ট্রিক(?!্)/i },
        { key: 'mobile', label: 'Mobile phone shop', items: 'smartphones, chargers, earphones, phone cases', colour: '#4527a0',
            match: /\b(mobiles?|telecom|smart ?phones?|cell phone)\b|মোবাইল|টেলিকম/i },
        { key: 'computer', label: 'Computers and accessories', items: 'an open laptop, a desktop monitor, a keyboard, a computer mouse, headphones, a Wi-Fi router', colour: '#1a4f8b',
            match: /\b(computers?|laptops?|IT solutions?)\b|কম্পিউটার/i },
        { key: 'electronics', label: 'Electronics shop', items: 'a flat television, a refrigerator, a washing machine, a rice cooker, a blender', colour: '#12466b',
            match: /\b(electronics?|appliances?)\b|ইলেকট্রনিক|ইলেক্ট্রনিক/i },
        { key: 'pharmacy', label: 'Pharmacy', items: 'medicine boxes, tablet strips, syrup bottles, a green cross', colour: '#0b6e3f',
            match: /\b(pharmacy|pharma|drug ?(house|store)|medicine|medical hall)\b|ফার্মেসি|ফার্মেসী|ঔষধ|ওষুধ|মেডিকেল হল/i },
        { key: 'clinic', label: 'Clinic or diagnostic centre', items: 'a stethoscope, a microscope, test tubes, a medical cross', colour: '#00607a',
            match: /\b(clinic|hospital|diagnostics?|dental|doctor)\b|ক্লিনিক|হাসপাতাল|ডায়াগনস্টিক|ডেন্টাল/i },
        { key: 'jewellery', label: 'Jewellery shop', items: 'gold bangles, a gold necklace, earrings, rings on red velvet', colour: '#7b1530',
            match: /\b(jewell?er(s|y)?|jewell?ery|gold)\b|জুয়েলার্স|জুয়েলারি|স্বর্ণ/i },
        { key: 'bakery', label: 'Sweets and bakery shop', items: 'rosogolla, sandesh, yoghurt in clay pots, bread and biscuits', colour: '#9c3b00',
            match: /\b(bakery|sweets?|confectionery|cakes?|mishti)\b|বেকারি|মিষ্টান্ন|মিষ্টি|কনফেকশনারি/i },
        { key: 'restaurant', label: 'Restaurant', items: 'a plate of biryani, grilled kebabs, naan, a bowl of curry', colour: '#8c1c13',
            match: /\b(restaurants?|caf[eé]|coffee|kitchen|biryani|biriyani|pizzaburg|pizza|burger|food|diner|kabab|kebab)\b|রেস্টুরেন্ট|রেস্তোরাঁ|রেস্তোরা|বিরিয়ানি|ক্যাফে|কফি|কাবাব/i },
        { key: 'agro', label: 'Seed and fertiliser shop', items: 'sacks of fertiliser, seed packets, young green plants, a hand sprayer', colour: '#33691e',
            match: /\b(agro|seeds?|fertili[sz]ers?|pesticides?|krishi)\b|কৃষি|বীজ|সার ঘর|কীটনাশক/i },
        { key: 'fashion', label: 'Clothing shop', items: 'folded saris, panjabis, shirts on hangers, rolls of cloth', colour: '#7a1550',
            match: /\b(fashions?|cloth(es|ing)?|garments?|boutique|tailors?|textiles?|saree|sari|bostraloy|bastraloy)\b|বস্ত্রালয়|বস্ত্র|ফ্যাশন|টেইলার্স|গার্মেন্টস|শাড়ি/i },
        { key: 'shoes', label: 'Shoe shop', items: 'leather shoes, sandals, sneakers', colour: '#4e342e',
            match: /\b(shoes?|footwear)\b|সু স্টোর|জুতা/i },
        { key: 'furniture', label: 'Furniture shop', items: 'a wooden bed, a sofa, a wardrobe, a dining table', colour: '#5d3a1a',
            match: /\b(furnitures?|doors?)\b|ফার্নিচার/i },
        { key: 'library', label: 'Book and stationery shop', items: 'stacked books, exercise books, pens, geometry boxes', colour: '#1b4d3e',
            match: /\b(library|books?|stationer(y|s))\b|লাইব্রেরি|লাইব্রেরী|পুস্তক|(?<![\p{L}\p{M}])(?:বই)(?:ের|র|য়ের)?(?![\p{L}\p{M}])/iu },
        { key: 'salon', label: 'Salon', items: 'scissors, combs, a hair dryer, a salon chair', colour: '#6a1b4d',
            match: /\b(salon|saloon|parlou?r|barber|beauty)\b|সেলুন|পার্লার/i },
        { key: 'auto', label: 'Motor parts and repair shop', items: 'tyres, engine oil bottles, spanners, a motorcycle chain', colour: '#263238',
            match: /\b(motors?|auto ?(parts|mobiles?)?|tyres?|tires?|garage|bike|scooters?|motorcycles?|car repair|servicing)\b|মোটরস|গ্যারেজ|টায়ার|মোটরসাইকেল|স্কুটার/i },
        { key: 'fuel', label: 'Fuel station', items: 'a fuel dispenser with its nozzle, a fuel drop icon, a car and a motorcycle', colour: '#14532d',
            match: /\b(filling|petrol|petroleum|fuel|gas station|cng|lpg)\b|ফিলিং|পেট্রোল|পেট্রল|গ্যাস স্টেশন|সিএনজি|তেল পাম্প/i },
        { key: 'grocery', label: 'Grocery shop', items: 'sacks of rice, sacks of paddy, bowls of lentils, bottles of cooking oil, spices', colour: '#1b5e20',
            match: /\b(grocer(y|ies)|supermarket|super ?shop|rice|mudi|departmental)\b|মুদি|সুপার শপ|ডিপার্টমেন্টাল|(?<![\p{L}\p{M}])(?:চাল|চাউল|ডাল)(?:ের|র|য়ের)?(?![\p{L}\p{M}])/iu },
        { key: 'lodging', label: 'Residential hotel', items: 'a made bed, a room key, a reception bell', colour: '#283593',
            match: /\b(guest ?house|resort|residential|lodge)\b|আবাসিক|রিসোর্ট|গেস্ট হাউজ/i }
    ];

    const PUBLIC_TYPES = [
        { key: 'park', label: 'Park', match: /\b(?:parks?|botanical gardens?|playground)\b|পার্ক|উদ্যান|খেলার মাঠ/i },
        { key: 'attraction', label: 'Attraction or landmark', match: /\b(?:tourist attraction|museum|zoo|monument|memorial|fort|landmark|historical place|beach|waterfall|viewpoint)\b|জাদুঘর|চিড়িয়াখানা|স্মৃতিসৌধ|সমুদ্র সৈকত|পর্যটন কেন্দ্র/i },
        { key: 'worship', label: 'Place of worship', match: /\b(?:mosque|temple|church|masjid|shrine)\b|মসজিদ|মন্দির|গির্জা/i },
        { key: 'education', label: 'Educational institution', match: /\b(?:school|college|university|madrasa)\b|বিদ্যালয়|স্কুল|কলেজ|মাদ্রাসা/i },
        { key: 'transit', label: 'Transport stop', match: /\b(?:bus (?:station|stand|stop|terminal)|railway station|train station|airport|ferry terminal)\b|বাসস্ট্যান্ড|রেলওয়ে স্টেশন|বিমানবন্দর/i }
    ].map(type => ({ ...type, items: '', publicPlace: true }));
    const PLACE_TYPES = BUSINESS_TYPES.concat(PUBLIC_TYPES);
    const isPublicPlace = info => Boolean(businessOf(info).type.publicPlace);

    const GENERAL = { key: 'general', label: 'Shop', items: '', colour: '#37474f' };

    // Words that say little on their own. "Enterprise" outranks the Maps
    // category (the usual trade behind that name here is building materials);
    // the others only fill in when the category says nothing either.
    const ENTERPRISE = /\b(enterprises?|enterprize|entarprise)\b|এন্টারপ্রাইজ|এন্টারপ্রাইস/i;
    const WEAK_NAMES = [
        { match: /\b(traders?|trading)\b|ট্রেডার্স|ট্রেডিং/i, key: 'hardware' },
        { match: /\b(store|bhandar|variety)\b|স্টোর|ভান্ডার|ভাণ্ডার/i, key: 'grocery' }
    ];

    // Bangla letters such as য় can arrive as one code point or two.
    const norm = text => String(text || '').normalize('NFC').trim();
    PLACE_TYPES.forEach(t => { t.match = new RegExp(t.match.source.normalize('NFC'), t.match.flags); });

    function businessType(key) {
        return PLACE_TYPES.find(t => t.key === key) || (key === GENERAL.key ? GENERAL : null);
    }

    function matchType(text) {
        const value = norm(text);
        return value ? PLACE_TYPES.find(t => t.match.test(value)) || null : null;
    }

    // The name is the source of truth; the Maps category is only a fallback.
    // Returns the type, where it came from, and whether Maps disagrees, so the
    // panel can show its working and let the user correct it.
    function resolveBusiness(place) {
        const info = place || {};
        const name = norm(info.name);
        const category = info.category && info.category !== 'Not specified' ? norm(info.category) : '';
        const fromCategory = matchType(category);
        const strong = matchType(name);
        // A landmark in a shop name is not necessarily the destination.
        const namedPublicPlace = strong?.publicPlace && /(?:park|উদ্যান|পার্ক|museum|fort|mosque|school|college|university|station|airport)$/i.test(name);
        const weak = WEAK_NAMES.find(w => w.match.test(name));

        let type = GENERAL;
        let source = 'unknown';
        if (strong?.publicPlace && !namedPublicPlace && fromCategory && !fromCategory.publicPlace) {
            type = fromCategory; source = 'category';
        } else if (strong) { type = strong; source = 'name'; }
        else if (ENTERPRISE.test(name)) { type = businessType('hardware'); source = 'enterprise'; }
        else if (fromCategory) { type = fromCategory; source = 'category'; }
        else if (category) { source = 'category'; }
        else if (weak) { type = businessType(weak.key); source = 'name'; }

        const conflict = Boolean(category && type !== GENERAL && source !== 'category'
            && (!fromCategory || fromCategory.key !== type.key));
        return { type, source, category, conflict };
    }

    // The type picked in the place card wins; otherwise the shop's name decides.
    function businessOf(info) {
        const resolved = resolveBusiness(info);
        const picked = info && businessType(info.businessKey);
        return picked ? { ...resolved, type: picked, source: 'you', conflict: false } : resolved;
    }

    function businessLabel(business) {
        // With no known trade, the Maps category is still better than "Shop".
        return business.type === GENERAL && business.source === 'category' && business.category ? business.category : business.type.label;
    }

    function signLocationOf(info) {
        if (!info) return '';
        if (typeof info.signLocation === 'string') return stripPlusCodes(info.signLocation);
        return info.address && info.address !== 'Address not found' ? areaOf(info.address) : '';
    }

    // The building type stays a mall even when many tenants sell the same
    // thing. Store the inferred focus with history, not the review text.
    function computerMall(info) {
        if (businessOf(info).type.key !== 'mall') return false;
        if (typeof info.computerMall === 'boolean') return info.computerMall;
        const computerCue = /\b(?:computers?|laptops?|keyboards?|pc accessories|computer accessories)\b|কম্পিউটার|ল্যাপটপ|কিবোর্ড/i;
        const jessTower = /^(?:jess\s*tower|জেস\s*টাওয়ার)$/i.test(norm(info.name));
        if (jessTower && /jashore|jessore|যশোর/i.test(signLocationOf(info) + ' ' + info.address)) return true;
        return computerCue.test(info.name) || (info.topics || []).some(t => computerCue.test(t))
            || (info.reviews || []).filter(r => computerCue.test(r)).length >= 2;
    }

    function signItemsOf(info) {
        if (typeof info?.signItems === 'string') return stripPlusCodes(info.signItems);
        const { type } = businessOf(info);
        if (type.key === 'mall' && computerMall(info)) return businessType('computer').items;
        if (type.key === 'restaurant' && /pizza|পিৎজা|পিজ্জা/i.test(info?.name)) return 'a pizza with a slice cut out, a pizza cutter, tomatoes, a wedge of cheese';
        return type.items;
    }

    // A saved or model-proposed scene can repeat the Maps category that
    // the name or the visitor corrected. Reject that cue, not the whole set.
    function conflictsWithTrade(info, text) {
        const business = businessOf(info);
        const wrong = matchType(business.category);
        if (!wrong || wrong === business.type) return false;
        return wrong.match.test(norm(text)) || (wrong.key === 'fuel'
            && /\b(?:dispenser|nozzle|refuel|diesel|gasoline)\b|তেল (?:নিতে|নেওয়া|লাগলে)|পাম্পটা|ডিজেল/iu.test(norm(text)));
    }

    // ---------- Visit notes ----------
    // The quick-start buttons drop these openers into the notes box. An opener
    // nobody finished is a form label, not something the visitor said.
    const NOTE_STARTERS = [
        { button: '+ What I bought', text: 'কী কিনেছি: ' },
        { button: '+ Price', text: 'দাম: ' },
        { button: '+ Staff', text: 'দোকানদার/স্টাফ: ' },
        { button: '+ Liked', text: 'ভালো লেগেছে: ' },
        { button: '+ Didn\'t like', text: 'খারাপ লেগেছে: ' }
    ];

    function visitNotes(raw) {
        const starters = NOTE_STARTERS.map(s => s.text.trim());
        return stripPlusCodes(String(raw || '')
            .split('\n')
            .map(line => line.trim())
            .filter(line => line && !starters.includes(line))
            .join('\n'));
    }

    function hasVisitNotes(raw) {
        const starters = NOTE_STARTERS.map(s => s.text.trim());
        const said = visitNotes(raw).split('\n').map(line => {
            const starter = starters.find(s => line.startsWith(s));
            return starter ? line.slice(starter.length) : line;
        }).join(' ');
        return /[\p{L}\p{N}]/u.test(said);
    }

    // A recommendation such as “আমি বলব” does not claim a visit.
    function claimsVisit(text) {
        const value = norm(text);
        return /\b(?:i|we)\s+(?:\w+\s+){0,2}(?:went|visited|ordered|ate|bought|paid|stayed|saw|spent|tried|took|came)\b|\b(?:my|our) visit\b/i.test(value)
            || /(?:গেছি|গেছিলাম|গিয়েছি|গিয়েছিলাম|গেলাম|কিনেছি|কিনেছিলাম|কিনলাম|কিনছি|খেয়েছি|খেয়েছিলাম|খেলাম|নিয়েছি|নিয়েছিলাম|নিলাম|পেয়েছি|পেলাম|পাইছি|নিছি|খাইছি|কিনছিলাম|দেখেছি|দেখলাম|ঘুরেছি|ঘুরলাম|কাটিয়েছি|আবার যাব)/u.test(value);
    }

    root.PlaceFacts = {
        BUSINESS_TYPES, PLACE_TYPES, isPublicPlace, GENERAL, NOTE_STARTERS,
        stripPlusCodes, hasPlusCode, dropPlusCodeSentences, areaOf,
        businessType, resolveBusiness, conflictsWithTrade, businessOf, businessLabel, signLocationOf, signItemsOf, computerMall, visitNotes, hasVisitNotes, claimsVisit
    };
})(typeof self !== 'undefined' ? self : globalThis);

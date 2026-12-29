// The first slot is composed separately by Signboard. Each remaining image
// gets one framing instruction and one subject, never a previous shot.
(function (root) {
    const P = root.PlaceFacts;
    const LIGHT = {
        photorealistic: 'Available light, ordinary phone exposure, natural colour and slight wear on surfaces',
        cinematic: 'Directional side light, restrained contrast, soft highlights and subtle film grain',
        'golden-hour': 'Warm low sunlight, long shadows, soft bounce from nearby surfaces',
        'night-vibrant': 'Night exposure under practical lights, rich shadows, controlled highlights'
    };
    const FRAMES = [
        'Wide 26 mm, eye level from the visitor side. Show the layout and a clear sense of scale',
        'Close detail at 55 mm, slightly above the subject. Resolve surface texture and keep its edges intact',
        'Medium 35 mm, off-centre side view at working height. Show a different part of the space in use'
    ];
    const SUBJECTS = {
        hardware: ['clear loading path beside stacked building materials', 'ribbed ends of a tied bundle of steel rods', 'cement sacks stacked beside the stock counter'],
        grocery: ['aisle between bulk bins and stocked shelves', 'rice grains spilling into a measuring scoop', 'weighing scale beside bowls of lentils'],
        electronics: ['appliance showroom and display bays', 'a control dial and the finish around it', 'televisions seen obliquely along the display wall'],
        sanitary: ['aisle of bathroom fittings', 'chrome tap on a glazed basin', 'wall of tile samples at an angle'],
        fuel: ['forecourt and canopy from a safe pedestrian position', 'nozzle resting in its cradle', 'the approach lane alongside the dispenser island'],
        restaurant: ['layout between entrance and tables', 'texture on the actual dish in the brief', 'serving area from the customer side'],
        salon: ['stations along the mirror wall', 'comb and closed scissors on the work surface', 'the chair and footrest in profile'],
        jewellery: ['layout of glass counters and wall displays', 'fine metalwork under glass', 'display lighting reflected in the counter edge'],
        library: ['path between shelves', 'paper and binding texture of a single volume', 'stack of exercise books at the counter'],
        auto: ['workshop bay seen from the entrance', 'tread on a tyre', 'tools arranged by the workbench'],
        general: ['approach to the main visitor area', 'a distinctive material visible in the brief', 'the transition between visitor areas']
    };

    const clean = text => P.stripPlusCodes(text).replace(/\s+/g, ' ').replace(/[.\s]+$/, '');

    function composeImagePrompt(promptText, options, index, info) {
        const business = P.businessOf(info);
        const type = business.type.key;
        const slot = options.varyImages ? index : 0;
        const shots = (options.shots || []).map(clean);
        const suggested = shots[slot];
        const custom = clean(info?.signItems);
        const context = clean(promptText);
        const subjects = SUBJECTS[type] || SUBJECTS.general;
        const fallback = slot === 1 && !SUBJECTS[type] ? clean(business.type.items.split(',')[0]) || subjects[slot] : subjects[slot];
        const distinct = suggested && shots.indexOf(suggested) === slot;
        const subject = distinct && !P.conflictsWithTrade(info, suggested) && !custom ? suggested
            : custom ? custom.split(/[,،]/).map(t => t.trim()).filter(Boolean)[slot] || custom : fallback;
        return [
            FRAMES[slot] + '.',
            `Subject: ${subject}.`,
            `Venue: ${[P.businessLabel(business), P.signLocationOf(info)].map(clean).filter(Boolean).join(', ')}.`,
            (options.useWebGrounding || options.useImageGrounding) && clean(info?.name)
                && `Search reference only: ${clean(info.name)}. Keep the venue type above. Do not print the name.`,
            context && !P.conflictsWithTrade(info, context) && `Setting only: ${context}.`,
            (LIGHT[options.imageStyle] || LIGHT.photorealistic) + '.',
            'One unposed photograph. Keep reference materials and proportions consistent. No collage, staged product lineup, identifiable people, added signage, legible text or watermark.'
        ].filter(Boolean).join(' ');
    }

    root.ImagePrompts = { composeImagePrompt };
})(typeof self !== 'undefined' ? self : globalThis);

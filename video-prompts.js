// Pure prompt composition for the side panel and saved results.
(function (root) {
    const facts = root.PlaceFacts;
    const FLOW_DEFAULT_CHARACTER = '@me';
    // Flow (Omni) renders up to 12 s. The other tools each cap lower or pick
    // from fixed lengths (Veo 8 s, Kling and Runway 5 or 10 s), so they get
    // their own list, and each target remembers its own pick.
    const VIDEO_DURATION_CHOICES = {
        flow: [['12', '12 seconds (Flow maximum)'], ['10', '10 seconds']],
        generic: [['8', '8 seconds (Veo maximum)'], ['5', '5 seconds'], ['10', '10 seconds'], ['12', '12 seconds']],
        promo: [['8', '8 seconds (Veo maximum)'], ['5', '5 seconds'], ['10', '10 seconds'], ['12', '12 seconds']]
    };
    const DEFAULT_VIDEO_DURATIONS = { flow: '12', generic: '12', promo: '12' };

    function normalizeCharacterTag(raw) {
        const tag = clean(raw).replace(/\s+/g, '');
        if (!tag || tag === '@') return FLOW_DEFAULT_CHARACTER;
        return tag.startsWith('@') ? tag : `@${tag}`;
    }

    function videoDurationFor(target, raw) {
        const choices = VIDEO_DURATION_CHOICES[target] || VIDEO_DURATION_CHOICES.flow;
        const value = String(raw || '');
        return choices.some(([v]) => v === value) ? value : (DEFAULT_VIDEO_DURATIONS[target] || DEFAULT_VIDEO_DURATIONS.flow);
    }

    const GRADES = {
        photorealistic: 'available light, true colour, natural contrast',
        cinematic: 'shaped side light, soft highlights and realistic shadow detail',
        'golden-hour': 'low warm sunlight, soft falloff, long shadows',
        'night-vibrant': 'after dark, practical lights and rich shadows with detail'
    };
    const REACTIONS = {
        Positive: 'a small approving nod',
        Average: 'a thoughtful pause',
        Negative: 'a slight hesitation',
        Funny: 'a brief deadpan double take'
    };

    // One reachable detail per location. Artwork cues like an illustrated fuel
    // drop or a medical cross on a sign are not physical props in the scene.
    const DETAILS = {
        park: 'light filtering through the greenery along the park grounds',
        attraction: 'the main point of interest seen from the public approach',
        worship: 'the exterior of the building from a respectful distance',
        education: 'the grounds from outside the public entrance',
        transit: 'the passenger route from a safe pedestrian position',
        sanitary: 'a chrome tap reflected in the glaze of a washbasin',
        hardware: 'stacked cement bags with ribbed steel rods alongside',
        electrical: 'a coil of insulated wire beside a row of switches',
        mobile: 'phone cases hanging beside the edge of a glass display',
        computer: 'the texture of a laptop keyboard on display',
        electronics: 'the edge of a television screen catching a soft reflection',
        pharmacy: 'a row of small medicine cartons behind the counter',
        clinic: 'the public reception desk from the visitor side',
        jewellery: 'light moving across the engraved rim of a bangle under glass',
        bakery: 'a tray of sweets behind display glass',
        restaurant: 'a freshly served dish at the near edge of the table',
        agro: 'seed packets fanned out above stacked sacks',
        fashion: 'a folded fabric edge showing its weave',
        shoes: 'the stitching on a shoe on the nearest shelf',
        furniture: 'the grain of a finished wooden panel',
        library: 'the paper edges of stacked exercise books',
        salon: 'the reflection of a salon chair in the mirror',
        auto: 'the tread of a tyre on the display rack',
        fuel: 'a docked nozzle on a fuel dispenser seen from the pedestrian side',
        grocery: 'grains of rice in an open sack next to lentils',
        lodging: 'the reception counter in the public lobby',
        general: 'one distinctive detail at the entrance'
    };

    function clean(value) {
        return facts.stripPlusCodes(value).replace(/\s+/g, ' ').trim();
    }

    // Older results have only an image prompt. Keep its opening description
    // without importing a still camera, aspect ratio or negative instructions.
    function imageSetting(prompt) {
        const first = clean(prompt).split(/(?<=[.!?])\s+|\b(?:style guidance|shot on|captured with|photographed with|no legible text)\b/i)[0];
        return first.replace(/[.,;\s]+$/, '');
    }

    function setting(info, visual, imagePrompt) {
        const business = facts.businessOf(info);
        const { type } = business;
        const location = [info.name, facts.businessLabel(business), facts.signLocationOf(info)]
            .map(clean).filter(Boolean).join(' · ');

        // A legacy visual may still describe the incorrect Maps category.
        const original = business.source === 'you' ? facts.resolveBusiness(info) : business;
        const conflict = visual.businessKey ? visual.businessKey !== type.key
            || facts.conflictsWithTrade(info, [visual.signature, visual.setting, imagePrompt].join(' '))
            : original.conflict || type !== original.type;
        const signature = conflict ? '' : clean(visual.signature);
        const publicPlace = facts.isPublicPlace(info);
        const goods = publicPlace ? '' : clean(info.signItems).split(/[,،]/)[0].trim();
        const detail = goods || signature || DETAILS[type.key] || DETAILS.general;
        const backdrop = !conflict && (clean(visual.setting).replace(/[.]+$/, '') || imageSetting(imagePrompt));
        const sound = {
            park: 'leaves moving gently and soft footsteps',
            transit: 'muted transport sounds in the distance',
            worship: 'quiet outdoor ambience',
            fuel: 'a distant idling engine and a light breeze',
            hardware: 'a faint metallic clink over distant street noise',
            restaurant: 'soft cutlery sounds and distant room tone',
            bakery: 'a paper bag rustling over quiet room tone',
            clinic: 'soft footsteps and low room tone'
        };
        return {
            type, location, detail, publicPlace,
            description: backdrop ? location + '. ' + backdrop : location,
            audio: sound[type.key] || 'quiet location ambience with soft footsteps'
        };
    }

    function videoAspect(options, locationFilm = false) {
        const { videoAspect, aspectRatio, target } = options;
        if (videoAspect === '16:9' || videoAspect === '9:16') return videoAspect;
        if (target === 'promo' && !locationFilm) return '16:9'; // The signboard image is landscape.
        const [width, height] = String(aspectRatio || '1:1').split(':').map(Number);
        const ratio = width > 0 && height > 0 ? width / height : 1;
        return ratio >= 1.3 ? '16:9' : ratio <= 0.8 || target === 'flow' ? '9:16' : '1:1';
    }

    // Each persona gets one camera move in one space. A short clip has time
    // for one gesture, not a walk through the building and back.
    function shotFor(persona, venue, actor) {
        const detail = venue.detail;
        const focus = 'the focus shifts gently to ' + detail;
        switch (persona) {
            case 'Traveler':
                return {
                    camera: '24mm, shoulder height, a level pan of just a few degrees',
                    start: actor + (venue.publicPlace ? ' pauses on the public approach, the view framed over one shoulder'
                        : ' pauses near the visitor entrance, the place framed over one shoulder'),
                    move: 'pan with the turn of the head to reveal ' + detail
                };
            case 'Family Visitor':
                return {
                    camera: '28mm, chest height, small handheld drift from a safe pedestrian position',
                    start: actor + ' pauses beside an adult companion seen only from behind, both facing ' + detail,
                    move: 'follow a shared glance with a slow sideways step, keeping space between both silhouettes'
                };
            case 'Business Visitor':
                return {
                    camera: '40mm, steady medium view with a short push forward',
                    start: actor + (venue.publicPlace ? ' pauses at the edge of the walking route to look across the scene'
                        : ' pauses at the visitor side of the service area with a closed notebook'),
                    move: 'ease forward as the visitor studies ' + detail
                };
            case 'Food Critic': {
                const food = ['restaurant', 'bakery'].includes(venue.type.key);
                return {
                    camera: '50mm, three-quarter view, a restrained lateral slide with shallow focus',
                    start: actor + (food ? ' looks closely at the serving in the foreground' : ' leans in slightly for a closer look'),
                    move: 'hold the visitor at the edge of frame as ' + focus
                };
            }
            default:
                return {
                    camera: '35mm, eye-level phone camera, a single step forward with light walking motion',
                    start: actor + ' stands to one side with a clear view of ' + detail,
                    move: 'follow a small open-hand gesture and shift focus to that detail'
                };
        }
    }

    // Generate the opening still and the first beat from the same composition.
    function visitorScene(persona, info, imagePrompt, visual, options) {
        const venue = setting(info, visual, imagePrompt);
        const flow = options.target === 'flow';
        const actor = flow ? normalizeCharacterTag(options.character) : 'One anonymous visitor';
        const shot = shotFor(persona, venue, actor);
        const identity = flow
            ? 'Match ' + actor + ' to the saved Flow character exactly, including face, hair, build and clothes.'
            : 'Keep the visitor facing away throughout, with their face hidden even in reflections.';
        const ratio = videoAspect(options);
        const framing = ratio === '16:9' ? 'Keep the visitor and detail side by side.'
            : 'Keep the visitor and detail near centre with breathing room at the top.';
        return {
            venue, flow, actor, shot, ratio,
            opening: [
                venue.description + '.',
                shot.start + '.',
                identity,
                'Frame ' + ratio + '. ' + framing,
                'Lighting: ' + (GRADES[options.imageStyle] || GRADES.photorealistic) + '.',
                venue.publicPlace ? 'Stay on public ground. Preserve the reference landscape and architecture. Keep bystanders indistinct.'
                    : 'Preserve any reference layout and existing signage. Keep bystanders indistinct.'
            ].join(' ')
        };
    }

    function composeCharacterStill(persona, info, imagePrompt, visual, options) {
        const scene = visitorScene(persona, info || {}, imagePrompt, visual || {}, options);
        const lens = scene.shot.camera.split(',')[0];
        const detail = scene.shot.start.includes(scene.venue.detail) ? '' : ' Keep ' + scene.venue.detail + ' visible.';
        return scene.opening + ' Opening photograph, ' + lens + ' perspective, natural skin texture. Focus on '
            + scene.actor + '.' + detail + ' No added text or logos.';
    }

    // Voice runs across the shot, with a short ambient lead-in and tail.
    // Never cut a sentence mid-word when switching to a shorter duration.
    function audioDirection(persona, info, visual, options, seconds, ambience) {
        if (!options.dialogue) return 'Audio: ' + ambience + ', no dialogue.';
        const traveler = persona === 'Traveler';
        const type = facts.businessOf(info).type.key;
        const limit = (seconds - 1) * 2;
        const fits = line => /[অ-হ]/.test(line) && !/[a-z]/i.test(line)
            && !facts.hasPlusCode(line) && !facts.conflictsWithTrade(info, line)
            && line.split(/\s+/).length <= limit;
        const candidates = [visual.spokenLine, ...(options.review || '').split(/(?<=[।!?])\s*/u)];
        const stale = visual.businessKey && visual.businessKey !== type;
        let line = !stale && candidates.find(value => typeof value === 'string' && fits(value.trim()));
        if (!line && type === 'park') {
            line = traveler ? 'চলুন, পার্কটা একটু হেঁটে ঘুরে দেখি।' : 'পার্কে এলে একটু সময় হাতে নিয়ে আসবেন।';
        }
        if (!line) line = traveler ? 'চলুন, জায়গাটা একটু ঘুরে দেখি।' : 'এই দিকটা একটু খেয়াল করে দেখুন।';
        const voice = traveler ? 'Traveler sharing a discovery with a friend' : 'Local Guide giving a neighbour a practical tip';
        const speaker = options.target === 'flow'
            ? normalizeCharacterTag(options.character) + ' speaks on camera with natural lip sync. Keep the face visible while speaking'
            : 'One off-camera voiceover, no visible speaker';
        return [
            'Audio: ' + ambience + ' low under the voice.',
            speaker + '. Conversational Bangla (Bangladesh), like a ' + voice + '.',
            'From 0.5s to ' + (seconds - 0.5) + 's, say exactly once at an easy pace: “' + clean(line) + '”',
            'No translation, extra speech or subtitles. Let the ambience continue after the line.'
        ].join(' ');
    }

    // Save the final 40% for an unhurried reaction.
    function timeline(seconds, start, move, finish) {
        const reveal = seconds <= 5 ? 1 : 2;
        const settle = Math.ceil(seconds * 0.6);
        return [
            '0-' + reveal + 's: ' + start + '.',
            reveal + '-' + settle + 's: ' + move + '.',
            settle + '-' + seconds + 's: ' + finish + (/[।.!?]”$/.test(finish) ? '' : '.')
        ].join('\n');
    }

    function composeVideoPrompt(persona, placeInfo, imagePrompt, visual, options) {
        const info = placeInfo || {};
        const brief = visual || {};
        if (options.target === 'promo') {
            return facts.isPublicPlace(info) ? composeLocationFilm(persona, info, brief, options, imagePrompt)
                : composePromoVideo(persona, info, brief, options);
        }
        const { venue, flow, actor, shot, ratio, opening } = visitorScene(persona, info, imagePrompt, brief, options);
        const seconds = Number(videoDurationFor(options.target, options.duration));
        const reaction = REACTIONS[options.sentiment] || REACTIONS.Positive;
        const finish = flow
            ? 'ease focus back to ' + actor + ' for ' + reaction
            : 'settle on the detail as the visitor reacts with ' + reaction + ' seen from behind';
        const text = [
            'One continuous ' + seconds + '-second location shot.',
            opening,
            'Camera: ' + shot.camera + '.',
            timeline(seconds, 'hold the opening composition', shot.move, finish),
            audioDirection(persona, info, brief, options, seconds, venue.audio),
            'Maintain the same light direction, object positions, scale and wardrobe as the opening frame.',
            'Avoid: cuts, whip pans, invented lettering, overlays, subtitles, duplicated objects, warped hands, changing faces.'
        ].join('\n');
        return { text, ratio, seconds };
    }

    function composeLocationFilm(persona, info, brief, options, imagePrompt) {
        const venue = setting(info, brief, imagePrompt);
        const seconds = Number(videoDurationFor('promo', options.duration));
        const ratio = videoAspect(options, true);
        const text = [
            'One continuous ' + seconds + '-second location film, ' + ratio + '. ' + venue.description + '.',
            'Camera: natural 28mm eye-level view from a public walking route. Keep the horizon level.',
            'Lighting: ' + (GRADES[options.imageStyle] || GRADES.photorealistic) + '.',
            timeline(seconds, 'hold a wide view with depth from foreground to background',
                'pan slowly a few degrees towards ' + venue.detail,
                'let the camera settle on that detail in its surroundings'),
            audioDirection(persona, info, brief, options, seconds, venue.audio),
            'Preserve the reference layout, scale and light throughout. Keep distant visitors indistinct.',
            'Avoid: invented landmarks, cuts, sudden zooms, captions, logos, warped geometry.'
        ].join('\n');
        return { text, ratio, seconds };
    }

    function composePromoVideo(persona, info, brief, options) {
        const { location, audio } = setting(info, {});
        const seconds = Number(videoDurationFor('promo', options.duration));
        const ratio = videoAspect(options);
        const flat = options.signStyle === 'flat';
        const goods = clean(facts.signItemsOf(info));
        const subject = goods ? 'Choose one visible detail already depicted from this selection: ' + goods : 'Focus on the existing artwork';
        const text = [
            'Shop advert for ' + location + '. One continuous ' + seconds + '-second shot, ' + ratio + '.',
            'Start with the supplied signboard image. Lock lettering and graphics to the surface, preserving the exact name, location, script, spacing and colours.',
            ratio === '9:16'
                ? 'Fit the full width of the sign in the vertical frame with extra background above and below.'
                : 'Keep a small margin on both ends of the sign.',
            flat ? 'Keep the printed design flat. Keep its background and ink texture intact.'
                : 'Preserve the facade, entrance, shadows and stock exactly as pictured. Keep the lens square to the sign.',
            subject + '.',
            timeline(seconds, 'hold the whole sign still for reading',
                flat ? 'move a soft glint across the printed illustration below the lettering'
                    : 'tilt down slowly from the lettering towards the matching detail at the entrance',
                seconds <= 5 ? 'settle on that detail and hold steady'
                    : 'ease back to the full sign, holding the final second still'),
            audioDirection(persona, info, brief, options, seconds, flat ? 'a soft paper rustle' : audio),
            'Avoid: people, hands, extra or rewritten text, new logos, subtitles, floating products, morphing, cuts.'
        ].join('\n');
        return { text, ratio, seconds };
    }

    root.VideoPrompts = {
        composeVideoPrompt, composeCharacterStill,
        FLOW_DEFAULT_CHARACTER, VIDEO_DURATION_CHOICES, DEFAULT_VIDEO_DURATIONS, normalizeCharacterTag, videoDurationFor
    };
})(typeof self !== 'undefined' ? self : globalThis);

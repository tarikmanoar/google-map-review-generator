// The shop's signboard: its name, its area and the goods it deals in, either
// mounted on a shopfront or as a flat design for printing.
//
// The image model only paints the goods and the shopfront. The lettering is
// drawn here on a canvas, because image models misspell names and break Bangla
// conjuncts, and a sign with a wrong name or address is worse than none.
(function (root) {
    // Signs are wide, so this ignores the panel's aspect ratio setting.
    const SIGN_ASPECT = '3:2';
    const WIDTH = 1536;
    const HEIGHT = 1024;
    const PANEL = '#fff6e3';
    const GOLD = '#ffd54a';
    const FONT = '"Noto Sans Bengali", "Noto Sans", "Nirmala UI", "Kohinoor Bangla", system-ui, sans-serif';

    function lettering(text) {
        const value = String(text || '').replace(/\s+/g, ' ').trim();
        return root.PlaceFacts.hasPlusCode(value) ? root.PlaceFacts.stripPlusCodes(value) : value;
    }

    function artworkPrompt(items) {
        const goods = lettering(items);
        return [
            'Artwork for the product strip on a printed sign. One continuous, wide row, centred vertically on the canvas.',
            goods
                ? `Draw these goods as separate, recognisable illustrations in that row: ${goods}.`
                : 'Draw a single decorative border of interlocking leaves and geometric shapes.',
            'Use bold, finely edged product icons with distinct silhouettes, natural colour and simple shading. Show each item from its most recognisable angle. Omit fine textures that would disappear at small scale.',
            'Keep every object whole, at similar visual weight, with a little space between objects. Use almost the full width. Leave broad empty margins above and below.',
            `Uniform matte cream background (${PANEL}), including the corners. No gradients, frames or cast shadows.`,
            'Illustrations only. No building, street, people, hands, lettering, numbers, logos or watermark. Leave all packaging unlettered.'
        ].join(' ');
    }

    // Printed motifs (e.g. a giant key or a fuel drop icon) are not props to
    // stack in front of a shop. Give those venues their own physical setting.
    const ENTRANCES = {
        fuel: 'A canopy supported on columns above a forecourt with a dispenser island, hose and nozzle. Reserve the canopy fascia for the sign.',
        restaurant: 'A clear entrance with a small glimpse of the serving counter and tables inside.',
        bakery: 'A glass display counter just inside, with shallow trays visible through the glass.',
        salon: 'A glass door with a glimpse of a chair and wall mirror inside.',
        clinic: 'A clear, accessible entrance leading to a reception desk.',
        pharmacy: 'A counter with small medicine cartons on organised shelves behind it.',
        lodging: 'A covered entrance with a glimpse of the reception area.',
        jewellery: 'A glazed entrance with low display cases and soft reflections in the glass.',
        auto: 'An open workshop bay with tools hung against a wall and a clear approach.'
    };

    function mallEntrance(goods) {
        return [
            'A broad shopping mall entrance opening into a central arcade. Show multiple distinct glass-fronted tenant shops on both sides, overhead lighting, tiled flooring and clear sightlines down the shared walkway.',
            goods && `Show real examples of ${goods} in the tenants’ window displays at realistic scale. Keep the shared entrance clear.`
        ].filter(Boolean).join(' ');
    }

    function shopfrontPrompt(type, items, location = '') {
        const goods = lettering(items);
        const area = lettering(location);
        const entrance = type.key === 'mall' ? mallEntrance(goods) : ENTRANCES[type.key] || (goods
            ? `An open entrance with real stock just inside: ${goods}. Arrange it in practical groups at true scale, leaving room to walk through.`
            : 'A clear entrance with a glimpse of the interior appropriate to this venue.');
        return [
            `Street-level photograph of the frontage. Venue: ${type.label.toLowerCase()}${area ? ` in ${area}` : ''}. Use local building materials without inventing landmarks.`,
            'If reference photos are supplied, match the actual frontage, finishes and proportions. Keep only the architectural details, omit faces and lettering.',
            'A level, head-on 3:2 view from across the street. Vertical posts upright, horizontal lintel, no wide-angle distortion. Centre the full frontage with narrow slivers of its surroundings on both sides.',
            'Keep the upper 40% a continuous blank, flat fascia, free of wires, awnings or objects. The entrance begins just below it and fills the lower 60% down to a narrow strip of pavement.',
            entrance,
            'Soft daylight from upper left, light wear on edges, realistic shadows inside. Keep the facade and nearby displays sharp with fine edge detail and realistic glass reflections. Preserve detail in shadow without HDR halos or oversharpening.',
            'No people, legible text, logos, existing signs or watermarks.'
        ].join(' ');
    }

    // Largest size at which the text fits on one line, or on two for long names.
    function fitText(ctx, text, { maxWidth, maxHeight, maxSize, minSize, weight, maxLines }) {
        const words = text.split(/\s+/).filter(Boolean);
        const font = size => `${weight} ${size}px ${FONT}`;
        const wrap = () => {
            const lines = [''];
            for (const word of words) {
                const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
                if (!lines[lines.length - 1] || ctx.measureText(next).width <= maxWidth) lines[lines.length - 1] = next;
                else lines.push(word);
            }
            return lines;
        };
        for (let size = maxSize; size >= minSize; size -= 4) {
            ctx.font = font(size);
            const lines = wrap();
            const fits = lines.length <= maxLines
                && lines.length * size * 1.25 <= maxHeight
                && lines.every(line => ctx.measureText(line).width <= maxWidth);
            if (fits) return { lines, size };
        }
        ctx.font = font(minSize);
        // Keep even the tail of a long bilingual name or address. fillText's
        // maxWidth can compress the last line without splitting a conjunct.
        const lines = wrap();
        if (lines.length > maxLines) {
            const tail = lines.splice(maxLines - 1);
            lines.push(tail.join(' '));
        }
        return { lines, size: minSize };
    }

    function drawCentred(ctx, block, centreX, centreY, maxWidth) {
        const step = block.size * 1.25;
        const top = centreY - (step * (block.lines.length - 1)) / 2;
        block.lines.forEach((line, i) => ctx.fillText(line, centreX, top + i * step, maxWidth));
    }

    function drawPin(ctx, x, y, r) {
        ctx.beginPath();
        ctx.arc(x, y - r * 0.4, r, Math.PI * 0.85, Math.PI * 2.15);
        ctx.lineTo(x, y + r * 1.5);
        ctx.closePath();
        ctx.moveTo(x + r * 0.4, y - r * 0.4);
        ctx.arc(x, y - r * 0.4, r * 0.4, 0, Math.PI * 2, true);
        ctx.fill();
    }

    // Where the goods are in the artwork. Models do not keep to the row they are
    // asked for, so the crop follows what was really painted.
    function goodsArea(bitmap) {
        const w = 192;
        const h = Math.max(1, Math.round(w * bitmap.height / bitmap.width));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(bitmap, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);
        const at = (x, y) => (y * w + x) * 4;
        const corners = [at(1, 1), at(w - 2, 1), at(1, h - 2), at(w - 2, h - 2)];
        const ground = [0, 1, 2].map(c => Math.round(corners.reduce((sum, i) => sum + data[i + c], 0) / 4));

        let left = w, right = -1, top = h, bottom = -1;
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const i = at(x, y);
                const off = Math.abs(data[i] - ground[0]) + Math.abs(data[i + 1] - ground[1]) + Math.abs(data[i + 2] - ground[2]);
                if (off < 60) continue;
                left = Math.min(left, x); right = Math.max(right, x);
                top = Math.min(top, y); bottom = Math.max(bottom, y);
            }
        }
        if (right < left) { left = 0; right = w - 1; top = 0; bottom = h - 1; }
        const k = bitmap.width / w;
        const x = Math.max(0, left - 1) * k;
        const y = Math.max(0, top - 1) * k;
        return {
            x, y,
            width: Math.min(bitmap.width, (right + 2) * k) - x,
            height: Math.min(bitmap.height, (bottom + 2) * k) - y,
            ground: `rgb(${ground.join(',')})`
        };
    }

    // Header band with the name, the goods, and a footer band with the area.
    function drawSign(ctx, artwork, box, { name, location, colour }) {
        const wide = box.height / box.width <= 0.5;
        const footer = location ? Math.round(box.height * (wide ? 0.2 : 0.16)) : 0;
        const header = Math.round(box.height * (wide ? 0.4 : 0.3));
        const middle = box.height - header - footer;
        const rule = Math.max(4, Math.round(box.height * 0.009));
        const centreX = box.x + box.width / 2;

        const area = goodsArea(artwork);
        ctx.fillStyle = area.ground;
        ctx.fillRect(box.x, box.y, box.width, box.height);
        const pad = middle * 0.05;
        const scale = Math.min((box.width - pad * 2) / area.width, (middle - pad * 2) / area.height);
        const w = area.width * scale;
        const h = area.height * scale;
        ctx.drawImage(artwork, area.x, area.y, area.width, area.height,
            centreX - w / 2, box.y + header + (middle - h) / 2, w, h);

        ctx.fillStyle = colour;
        ctx.fillRect(box.x, box.y, box.width, header);
        if (footer) ctx.fillRect(box.x, box.y + box.height - footer, box.width, footer);
        ctx.fillStyle = GOLD;
        ctx.fillRect(box.x, box.y + header - rule, box.width, rule);
        if (footer) ctx.fillRect(box.x, box.y + box.height - footer, box.width, rule);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        const nameWidth = box.width * 0.91;
        const nameBlock = fitText(ctx, name, { maxWidth: nameWidth, maxHeight: header * 0.86, maxSize: Math.round(header * 0.58), minSize: 32, weight: 800, maxLines: 2 });
        drawCentred(ctx, nameBlock, centreX, box.y + (header - rule) / 2, nameWidth);

        if (!footer) return;
        const pin = footer * 0.16;
        const textWidth = box.width * 0.84;
        const block = fitText(ctx, location, { maxWidth: textWidth, maxHeight: footer * 0.86, maxSize: Math.round(footer * 0.46), minSize: 20, weight: 600, maxLines: 2 });
        const centreY = box.y + box.height - footer / 2 + rule / 2;
        const widest = Math.min(textWidth, Math.max(...block.lines.map(line => ctx.measureText(line).width)));
        drawCentred(ctx, block, centreX + pin * 1.2, centreY, textWidth);
        ctx.fillStyle = GOLD;
        drawPin(ctx, centreX + pin * 1.2 - widest / 2 - pin * 2.2, centreY - pin * 0.2, pin);
    }

    // Keep the opening at the same height when a provider returns a square
    // scene. A centred vertical crop would cut into the shop opening.
    function drawCover(ctx, bitmap, width, height) {
        const scale = Math.max(width / bitmap.width, height / bitmap.height);
        const w = bitmap.width * scale;
        const h = bitmap.height * scale;
        ctx.drawImage(bitmap, (width - w) / 2, (height - h) * 0.4, w, h);
    }

    function drawMountedSign(ctx, goods, text, scale) {
        // Match the fascia requested in shopfrontPrompt. Show a rim of the
        // mounting surface on all sides and leave most of the shop visible.
        const box = { x: 96, y: 54, width: WIDTH - 192, height: 338 };
        const frame = 8;
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
        // Canvas shadows are in device pixels, independent of the transform.
        ctx.shadowBlur = 16 * scale;
        ctx.shadowOffsetX = 4 * scale;
        ctx.shadowOffsetY = 11 * scale;
        ctx.fillStyle = '#393b39';
        ctx.fillRect(box.x - frame, box.y - frame, box.width + frame * 2, box.height + frame * 2);
        ctx.restore();
        ctx.fillStyle = '#a7a8a2';
        ctx.fillRect(box.x - frame, box.y - frame, box.width + frame * 2, 3);
        drawSign(ctx, goods, box, text);

        // A little directional light across the print, plus recessed fixings.
        const light = ctx.createLinearGradient(box.x, box.y, box.x + box.width, box.y + box.height);
        light.addColorStop(0, 'rgba(255, 249, 227, 0.09)');
        light.addColorStop(0.42, 'rgba(255, 249, 227, 0)');
        light.addColorStop(1, 'rgba(30, 25, 18, 0.12)');
        ctx.fillStyle = light;
        ctx.fillRect(box.x, box.y, box.width, box.height);
        for (const x of [box.x + 12, box.x + box.width - 12]) {
            for (const y of [box.y + 12, box.y + box.height - 12]) {
                ctx.beginPath();
                ctx.arc(x, y, 4, 0, Math.PI * 2);
                ctx.fillStyle = '#b5b6b0';
                ctx.fill();
                ctx.fillStyle = '#47494a';
                ctx.fillRect(x - 2, y - 1, 4, 2);
            }
        }
    }

    // With a scene the sign hangs on the shopfront; without one it is the image.
    async function compose({ artwork, scene, name, location, colour, imageQuality }) {
        const [goods, shop] = await Promise.all([
            createImageBitmap(artwork),
            scene ? createImageBitmap(scene) : null
        ]);
        const canvas = document.createElement('canvas');
        // Draw text and artwork at export resolution, not onto a small canvas
        // that would then be enlarged. Keep the original 3:2 layout units.
        const scale = imageQuality === '4K' ? 2.5 : imageQuality === '2K' ? 1.5 : 1;
        canvas.width = WIDTH * scale;
        canvas.height = HEIGHT * scale;
        const ctx = canvas.getContext('2d');
        ctx.scale(scale, scale);
        ctx.imageSmoothingQuality = 'high';
        const text = { name: lettering(name), location: lettering(location), colour };

        if (shop) {
            drawCover(ctx, shop, WIDTH, HEIGHT);
            shop.close();
            drawMountedSign(ctx, goods, text, scale);
        } else {
            drawSign(ctx, goods, { x: 0, y: 0, width: WIDTH, height: HEIGHT }, text);
        }
        goods.close();

        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!blob || !blob.size) throw new Error('The signboard could not be drawn.');
        return blob;
    }

    root.Signboard = { SIGN_ASPECT, artworkPrompt, shopfrontPrompt, compose };
})(typeof self !== 'undefined' ? self : globalThis);

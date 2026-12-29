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

    const tidy = text => String(text || '').replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '');

    function artworkPrompt(items) {
        const goods = tidy(items);
        return [
            goods
                ? `Commercial illustration for a printed shop sign, showing these goods side by side in one horizontal row: ${goods}.`
                : 'Commercial illustration for a printed shop sign: a simple decorative border pattern of leaves and geometric shapes in one horizontal row.',
            'Clean painted-advertisement style with crisp outlines, rich colour and soft shadows, every item whole, clearly recognisable, at a similar scale and about as wide as it is tall.',
            'The row runs the full width through the middle of the frame, with empty space above and below it.',
            `Perfectly plain, even cream background (${PANEL}).`,
            'Flat artwork only: no building, shopfront, street, people or hands.',
            'All packaging is blank and unbranded. No letters, numbers, logos or watermarks anywhere.'
        ].join(' ');
    }

    // The sign covers the upper part of this picture, so that part must be bare.
    function shopfrontPrompt(type, items) {
        const goods = tidy(items);
        return [
            `Photorealistic straight-on view of a small ${type.label.toLowerCase()} in a Bangladeshi market street, camera square to the front, eye level, the whole shop width in frame.`,
            'The upper half of the frame is only a plain, bare plastered wall above the shop opening, with nothing mounted on it.',
            `The lower half is the open shopfront with its shutter up${goods ? `, stocked with ${goods}, some of it stacked neatly outside the entrance` : ' and stock on simple shelves inside'}, and a strip of pavement in front.`,
            'Bright, soft daylight, natural colours, real textures.',
            'No people. All packaging is blank. No signs, letters, numbers, logos or watermarks anywhere.'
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
        return { lines: wrap().slice(0, maxLines), size: minSize };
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
        const footer = location ? Math.round(box.height * 0.16) : 0;
        const header = Math.round(box.height * (box.height / box.width > 0.5 ? 0.3 : 0.4));
        const middle = box.height - header - footer;
        const rule = Math.max(4, Math.round(box.height * 0.009));
        const centreX = box.x + box.width / 2;

        const area = goodsArea(artwork);
        ctx.fillStyle = area.ground;
        ctx.fillRect(box.x, box.y, box.width, box.height);
        const pad = middle * 0.08;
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

    function drawCover(ctx, bitmap, width, height) {
        const scale = Math.max(width / bitmap.width, height / bitmap.height);
        const w = bitmap.width * scale;
        const h = bitmap.height * scale;
        ctx.drawImage(bitmap, (width - w) / 2, (height - h) / 2, w, h);
    }

    // The shop in the picture is invented, so the picture says so itself.
    function drawDemoMark(ctx) {
        const text = 'AI demo';
        ctx.font = `600 26px ${FONT}`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const width = ctx.measureText(text).width + 28;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(WIDTH - width - 16, HEIGHT - 60, width, 44);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, WIDTH - 30, HEIGHT - 37);
    }

    // With a scene the sign hangs on the shopfront; without one it is the image.
    async function compose({ artwork, scene, name, location, colour }) {
        const [goods, shop] = await Promise.all([
            createImageBitmap(artwork),
            scene ? createImageBitmap(scene) : null
        ]);
        const canvas = document.createElement('canvas');
        canvas.width = WIDTH;
        canvas.height = HEIGHT;
        const ctx = canvas.getContext('2d');
        const text = { name, location, colour };

        if (shop) {
            drawCover(ctx, shop, WIDTH, HEIGHT);
            shop.close();
            const box = { x: 84, y: 44, width: WIDTH - 168, height: 470 };
            const frame = 12;
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
            ctx.shadowBlur = 28;
            ctx.shadowOffsetY = 16;
            ctx.fillStyle = '#4a4f54';
            ctx.fillRect(box.x - frame, box.y - frame, box.width + frame * 2, box.height + frame * 2);
            ctx.restore();
            drawSign(ctx, goods, box, text);
            drawDemoMark(ctx);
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

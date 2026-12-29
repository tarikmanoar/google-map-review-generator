// The signboard design: a flat, print-ready sign with the shop's name, its area
// and the goods it deals in.
//
// The image model only paints the goods. The lettering is drawn here on a
// canvas, because image models misspell names and break Bangla conjuncts, and a
// sign with a wrong name or address is worse than none.
(function (root) {
    // Signs are wide, so this ignores the panel's aspect ratio setting.
    const SIGN_ASPECT = '3:2';
    const WIDTH = 1536;
    const HEIGHT = 1024;
    const HEADER = 300;
    const FOOTER = 130;
    const PANEL = '#fff6e3';
    const FONT = '"Noto Sans Bengali", "Noto Sans", "Nirmala UI", "Kohinoor Bangla", system-ui, sans-serif';

    function artworkPrompt(type, items) {
        const goods = String(items || '').replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '');
        return [
            goods
                ? `Commercial illustration for a printed shop sign, showing these goods side by side in one horizontal row: ${goods}.`
                : 'Commercial illustration for a printed shop sign: a simple decorative border pattern of leaves and geometric shapes in one horizontal row.',
            `Clean painted-advertisement style with crisp outlines, rich colour and soft shadows, every item whole, clearly recognisable and at a similar scale.`,
            `The row sits in the middle half of the frame and runs the full width, with empty space above and below it.`,
            `Perfectly plain, even cream background (${PANEL}).`,
            'Flat artwork only: no building, shopfront, street, people or hands.',
            'All packaging is blank and unbranded. No letters, numbers, logos or watermarks anywhere.'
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

    async function compose(artworkBlob, { name, location, colour }) {
        const bitmap = await createImageBitmap(artworkBlob);
        const canvas = document.createElement('canvas');
        canvas.width = WIDTH;
        canvas.height = HEIGHT;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = PANEL;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);

        // Fill the middle panel, cropping the artwork's spare top and bottom.
        const footer = location ? FOOTER : 0;
        const panelHeight = HEIGHT - HEADER - footer;
        const scale = Math.max(WIDTH / bitmap.width, panelHeight / bitmap.height);
        const w = bitmap.width * scale;
        const h = bitmap.height * scale;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, HEADER, WIDTH, panelHeight);
        ctx.clip();
        ctx.drawImage(bitmap, (WIDTH - w) / 2, HEADER + (panelHeight - h) / 2, w, h);
        ctx.restore();
        bitmap.close();

        ctx.fillStyle = colour;
        ctx.fillRect(0, 0, WIDTH, HEADER);
        if (footer) ctx.fillRect(0, HEIGHT - footer, WIDTH, footer);
        ctx.fillStyle = '#ffd54a';
        ctx.fillRect(0, HEADER - 10, WIDTH, 10);
        if (footer) ctx.fillRect(0, HEIGHT - footer, WIDTH, 6);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        const nameWidth = WIDTH - 140;
        const nameBlock = fitText(ctx, name, { maxWidth: nameWidth, maxHeight: HEADER - 50, maxSize: 168, minSize: 48, weight: 800, maxLines: 2 });
        drawCentred(ctx, nameBlock, WIDTH / 2, (HEADER - 10) / 2, nameWidth);

        if (footer) {
            const textWidth = WIDTH - 240;
            const block = fitText(ctx, location, { maxWidth: textWidth, maxHeight: footer - 24, maxSize: 58, minSize: 28, weight: 600, maxLines: 2 });
            const centreY = HEIGHT - footer / 2 + 3;
            const widest = Math.min(textWidth, Math.max(...block.lines.map(line => ctx.measureText(line).width)));
            drawCentred(ctx, block, WIDTH / 2 + 24, centreY, textWidth);
            ctx.fillStyle = '#ffd54a';
            drawPin(ctx, WIDTH / 2 + 24 - widest / 2 - 44, centreY - 4, 20);
        }

        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!blob || !blob.size) throw new Error('The signboard could not be drawn.');
        return blob;
    }

    root.Signboard = { SIGN_ASPECT, artworkPrompt, compose };
})(typeof self !== 'undefined' ? self : globalThis);

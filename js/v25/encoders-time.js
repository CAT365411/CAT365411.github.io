function bytesToBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
    }
    return btoa(binary);
}

export function encodeBase64Text(text) {
    return bytesToBase64(new TextEncoder().encode(text));
}

export function decodeBase64Text(base64) {
    const normalized = base64.replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized) || normalized.length % 4 === 1 ||
        (normalized.includes('=') && normalized.length % 4 !== 0)) {
        throw new Error('Enter valid standard Base64 text.');
    }
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export async function encodeFileBase64(file) {
    const maxBytes = 25 * 1024 * 1024;
    if (file.size > maxBytes) throw new Error('For browser memory safety, Base64 file encoding is limited to 25 MB.');
    return bytesToBase64(new Uint8Array(await file.arrayBuffer()));
}

export function encodeUrl(value) {
    return encodeURIComponent(value);
}

export function decodeUrl(value) {
    return decodeURIComponent(value);
}

export function escapeHtml(value) {
    return value.replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

const HTML_ENTITIES = {
    amp: '&',
    apos: "'",
    bull: '•',
    cent: '¢',
    copy: '©',
    deg: '°',
    divide: '÷',
    euro: '€',
    gt: '>',
    hellip: '…',
    laquo: '«',
    lt: '<',
    mdash: '—',
    micro: 'µ',
    middot: '·',
    nbsp: '\u00a0',
    ndash: '–',
    para: '¶',
    pound: '£',
    quot: '"',
    raquo: '»',
    reg: '®',
    times: '×',
    trade: '™',
    yen: '¥',
};

export function unescapeHtml(value) {
    if (typeof document !== 'undefined') {
        const textarea = document.createElement('textarea');
        textarea.innerHTML = value;
        return textarea.value;
    }
    return value.replace(/&(#(?:x[0-9a-f]+|\d+)|[a-z]+);/gi, (entity, token) => {
        if (token[0] !== '#') return HTML_ENTITIES[token.toLowerCase()] ?? entity;
        const hex = token[1]?.toLowerCase() === 'x';
        const codePoint = Number.parseInt(token.slice(hex ? 2 : 1), hex ? 16 : 10);
        if (!Number.isInteger(codePoint) || codePoint < 0 || codePoint > 0x10ffff ||
            (codePoint >= 0xd800 && codePoint <= 0xdfff)) return '\ufffd';
        return String.fromCodePoint(codePoint);
    });
}

export function unixTimestampToDate(value) {
    if (value.trim() === '') throw new Error('Enter a Unix timestamp.');
    const timestamp = Number(value);
    if (!Number.isFinite(timestamp)) throw new Error('Timestamp must be a finite number.');
    const milliseconds = Math.abs(timestamp) >= 1e12 ? timestamp : timestamp * 1000;
    const date = new Date(milliseconds);
    if (Number.isNaN(date.getTime())) throw new Error('Timestamp is outside the supported date range.');
    return {
        iso: date.toISOString(),
        local: date.toLocaleString(),
        seconds: Math.floor(date.getTime() / 1000),
        milliseconds: date.getTime()
    };
}

export function dateToUnixTimestamp(value) {
    if (!value) throw new Error('Choose a date and time.');
    const milliseconds = new Date(value).getTime();
    if (!Number.isFinite(milliseconds)) throw new Error('Enter a valid date and time.');
    return {
        seconds: Math.floor(milliseconds / 1000),
        milliseconds
    };
}

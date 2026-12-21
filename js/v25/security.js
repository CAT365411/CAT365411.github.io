const WORDS = `amber anchor apple arch arrow artist autumn bamboo beacon berry birch bloom blue breeze brick brook cactus candle canyon cedar cherry circle citrus clay cloud cobalt comet copper coral cosmos crane creek crimson crystal dahlia dawn delta denim desert diamond drift eagle earth echo elm ember emerald evening falcon fern field finch flame flora forest fossil frost galaxy garden garnet gentle glacier glimmer gold granite harbor hazel heather hidden hill honey horizon island ivory jade jasmine juniper kernel kestrel kiwi lagoon lantern larch laurel lavender leaf lemon lilac lime linen lotus lunar maple marble meadow mercury mellow melody memory mesa midnight mineral mint mirror mist monsoon moss mountain mouse nebula nectar nickel night noble north oak ocean olive onyx orchid origin otter oxygen oyster paper pearl pebble pepper pine planet plum prairie quartz quiet rabbit radar rainbow raven reed river robin rocket rose ruby saffron sage sailor salmon sandalwood sapphire scarlet season shadow shale silver sky slate solar sparrow spice spruce spring star stone summer summit sun swift symbol tangerine temple thistle thunder timber topaz trail tulip umber valley velvet violet walnut water willow winter wren yellow zephyr`.split(' ');

function randomIndex(max) {
    if (!globalThis.crypto?.getRandomValues) {
        throw new Error('Secure random generation is unavailable in this browser context.');
    }
    const limit = 256 - (256 % max);
    const byte = new Uint8Array(1);
    do {
        globalThis.crypto.getRandomValues(byte);
    } while (byte[0] >= limit);
    return byte[0] % max;
}

export function generatePassword({ length, lowercase, uppercase, numbers, symbols }) {
    const size = Number(length);
    if (!Number.isInteger(size) || size < 8 || size > 128) {
        throw new Error('Password length must be between 8 and 128 characters.');
    }

    const alphabet = [
        lowercase && 'abcdefghijklmnopqrstuvwxyz',
        uppercase && 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
        numbers && '0123456789',
        symbols && '!@#$%^&*()-_=+[]{}:,.?'
    ].filter(Boolean).join('');
    if (!alphabet) throw new Error('Select at least one character group.');

    let value = '';
    for (let index = 0; index < size; index += 1) {
        value += alphabet[randomIndex(alphabet.length)];
    }
    return { value, entropyBits: size * Math.log2(alphabet.length), alphabetSize: alphabet.length };
}

export function generatePassphrase(wordCount) {
    const count = Number(wordCount);
    if (!Number.isInteger(count) || count < 3 || count > 12) {
        throw new Error('Passphrase length must be between 3 and 12 words.');
    }
    const words = Array.from({ length: count }, () => WORDS[randomIndex(WORDS.length)]);
    return {
        value: words.join('-'),
        entropyBits: count * Math.log2(WORDS.length),
        wordListSize: WORDS.length
    };
}

export function generateUuidV4() {
    if (typeof globalThis.crypto?.randomUUID !== 'function') {
        throw new Error('crypto.randomUUID is unavailable. Use a modern browser over HTTPS or localhost.');
    }
    return globalThis.crypto.randomUUID();
}

function readDerNode(bytes, offset) {
    if (offset >= bytes.length) throw new Error('Unexpected end of DER certificate.');
    const tag = bytes[offset];
    let cursor = offset + 1;
    if (cursor >= bytes.length) throw new Error('Malformed DER length.');
    let length = bytes[cursor++];

    if (length & 0x80) {
        const count = length & 0x7f;
        if (count === 0 || count > 4 || cursor + count > bytes.length) {
            throw new Error('Unsupported or malformed DER length.');
        }
        length = 0;
        for (let index = 0; index < count; index += 1) {
            length = length * 256 + bytes[cursor++];
        }
    }
    const end = cursor + length;
    if (end > bytes.length) throw new Error('DER element extends beyond certificate data.');
    return { tag, contentStart: cursor, end };
}

function derChildren(bytes, parent) {
    const children = [];
    let offset = parent.contentStart;
    while (offset < parent.end) {
        const child = readDerNode(bytes, offset);
        if (child.end <= offset || child.end > parent.end) throw new Error('Malformed DER structure.');
        children.push(child);
        offset = child.end;
    }
    return children;
}

function nodeBytes(bytes, node) {
    return bytes.subarray(node.contentStart, node.end);
}

function decodeOid(bytes, node) {
    if (!node || node.tag !== 0x06) throw new Error('Malformed object identifier.');
    const values = nodeBytes(bytes, node);
    if (!values.length) throw new Error('Empty object identifier.');
    const subidentifiers = [];
    let current = 0n;
    for (let index = 0; index < values.length; index += 1) {
        current = (current << 7n) | BigInt(values[index] & 0x7f);
        if (!(values[index] & 0x80)) {
            subidentifiers.push(current);
            current = 0n;
        }
    }
    if (values[values.length - 1] & 0x80) throw new Error('Truncated object identifier.');
    const first = subidentifiers.shift();
    const firstArc = first < 40n ? 0 : first < 80n ? 1 : 2;
    const arcs = [firstArc, first - BigInt(firstArc * 40), ...subidentifiers];
    return arcs.join('.');
}

function decodeAsn1String(bytes, node) {
    const value = nodeBytes(bytes, node);
    if (node.tag === 0x0c) return new TextDecoder().decode(value);
    if (node.tag === 0x1e) {
        let text = '';
        for (let index = 0; index + 1 < value.length; index += 2) {
            text += String.fromCharCode((value[index] << 8) | value[index + 1]);
        }
        return text;
    }
    let text = '';
    const chunkSize = 0x8000;
    for (let offset = 0; offset < value.length; offset += chunkSize) {
        text += String.fromCharCode(...value.subarray(offset, offset + chunkSize));
    }
    return text;
}

const NAME_OIDS = {
    '2.5.4.3': 'CN',
    '2.5.4.4': 'SN',
    '2.5.4.5': 'serialNumber',
    '2.5.4.6': 'C',
    '2.5.4.7': 'L',
    '2.5.4.8': 'ST',
    '2.5.4.9': 'street',
    '2.5.4.10': 'O',
    '2.5.4.11': 'OU',
    '1.2.840.113549.1.9.1': 'emailAddress'
};

function decodeName(bytes, node) {
    return derChildren(bytes, node).flatMap(set => derChildren(bytes, set)).map(sequence => {
        const [oidNode, valueNode] = derChildren(bytes, sequence);
        if (oidNode?.tag !== 0x06 || !valueNode) throw new Error('Malformed certificate name.');
        const oid = decodeOid(bytes, oidNode);
        return `${NAME_OIDS[oid] ?? oid}=${decodeAsn1String(bytes, valueNode)}`;
    }).join(', ');
}

function decodeAsn1Date(bytes, node) {
    const value = String.fromCharCode(...nodeBytes(bytes, node));
    let normalized;
    if (node.tag === 0x17) {
        const match = value.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/);
        if (!match) throw new Error('Unsupported X.509 UTC time format.');
        const year = Number(match[1]);
        normalized = `${year >= 50 ? 19 : 20}${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6] ?? '00'}Z`;
    } else if (node.tag === 0x18) {
        const match = value.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.\d+)?Z$/);
        if (!match) throw new Error('Unsupported X.509 generalized time format.');
        normalized = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}Z`;
    } else {
        throw new Error('Unsupported X.509 validity time type.');
    }
    const date = new Date(normalized);
    if (Number.isNaN(date.getTime())) throw new Error('Unsupported certificate validity date.');
    return date.toISOString();
}

export function decodeX509Pem(pem) {
    const match = pem.trim().match(/^-----BEGIN CERTIFICATE-----\s*([\s\S]+?)\s*-----END CERTIFICATE-----$/);
    if (!match) throw new Error('Paste one PEM certificate between BEGIN/END CERTIFICATE lines.');
    const base64 = match[1].replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new Error('Certificate PEM contains invalid Base64.');

    let binary;
    try {
        binary = atob(base64);
    } catch {
        throw new Error('Certificate PEM contains invalid Base64.');
    }
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    const certificate = readDerNode(bytes, 0);
    if (certificate.tag !== 0x30 || certificate.end !== bytes.length) {
        throw new Error('Certificate is not a valid DER-encoded X.509 sequence.');
    }
    const [tbs, signatureAlgorithm] = derChildren(bytes, certificate);
    if (tbs?.tag !== 0x30 || signatureAlgorithm?.tag !== 0x30) {
        throw new Error('Malformed X.509 certificate structure.');
    }

    const fields = derChildren(bytes, tbs);
    const firstField = fields[0]?.tag === 0xa0 ? 1 : 0;
    const serial = fields[firstField];
    const issuer = fields[firstField + 2];
    const validity = fields[firstField + 3];
    const subject = fields[firstField + 4];
    if (serial?.tag !== 0x02 || issuer?.tag !== 0x30 || validity?.tag !== 0x30 || subject?.tag !== 0x30) {
        throw new Error('Certificate is missing required X.509 fields.');
    }

    const validityFields = derChildren(bytes, validity);
    if (validityFields.length !== 2) throw new Error('Malformed certificate validity period.');
    return {
        serialNumber: Array.from(nodeBytes(bytes, serial), byte => byte.toString(16).padStart(2, '0')).join(''),
        issuer: decodeName(bytes, issuer),
        subject: decodeName(bytes, subject),
        notBefore: decodeAsn1Date(bytes, validityFields[0]),
        notAfter: decodeAsn1Date(bytes, validityFields[1]),
        signatureAlgorithm: decodeOid(bytes, derChildren(bytes, signatureAlgorithm)[0]),
        note: 'Parsed certificate fields only. This does not verify its signature, trust chain, revocation status, or identity.'
    };
}

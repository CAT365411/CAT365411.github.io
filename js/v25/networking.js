function parseIpv4Tail(value) {
    const octets = value.split('.');
    if (octets.length !== 4 || octets.some(part => !/^\d{1,3}$/.test(part) || Number(part) > 255)) {
        throw new Error('Invalid embedded IPv4 address.');
    }
    return [
        ((Number(octets[0]) << 8) | Number(octets[1])).toString(16),
        ((Number(octets[2]) << 8) | Number(octets[3])).toString(16)
    ];
}

function parseIpv6(value) {
    let address = value.trim().toLowerCase();
    if (address.includes('.')) {
        const lastColon = address.lastIndexOf(':');
        if (lastColon < 0) throw new Error('Invalid IPv6 address.');
        address = `${address.slice(0, lastColon + 1)}${parseIpv4Tail(address.slice(lastColon + 1)).join(':')}`;
    }

    const pieces = address.split('::');
    if (pieces.length > 2) throw new Error('IPv6 may contain only one "::" compression marker.');
    const left = pieces[0] ? pieces[0].split(':') : [];
    const right = pieces.length === 2 && pieces[1] ? pieces[1].split(':') : [];
    const missing = 8 - left.length - right.length;
    if ((pieces.length === 1 && missing !== 0) || (pieces.length === 2 && missing < 1)) {
        throw new Error('IPv6 address must expand to exactly eight groups.');
    }
    const groups = [...left, ...Array(missing).fill('0'), ...right];
    if (groups.some(group => !/^[0-9a-f]{1,4}$/.test(group))) {
        throw new Error('Invalid IPv6 group.');
    }
    return groups.reduce((value, group) => (value << 16n) | BigInt(`0x${group}`), 0n);
}

function formatIpv6(value) {
    const groups = Array.from({ length: 8 }, (_, index) =>
        Number((value >> BigInt((7 - index) * 16)) & 0xffffn).toString(16));
    let bestStart = -1;
    let bestLength = 1;
    for (let index = 0; index < groups.length;) {
        if (groups[index] !== '0') {
            index += 1;
            continue;
        }
        let end = index;
        while (end < groups.length && groups[end] === '0') end += 1;
        if (end - index > bestLength) {
            bestStart = index;
            bestLength = end - index;
        }
        index = end;
    }
    if (bestStart < 0) return groups.join(':');
    const before = groups.slice(0, bestStart).join(':');
    const after = groups.slice(bestStart + bestLength).join(':');
    return `${before}::${after}`;
}

export function calculateIpv6Subnet(input) {
    const match = input.trim().match(/^(.+)\/(\d{1,3})$/);
    if (!match) throw new Error('Use IPv6 CIDR notation, for example 2001:db8::1/64.');
    const address = parseIpv6(match[1]);
    const prefix = Number(match[2]);
    if (prefix < 0 || prefix > 128) throw new Error('IPv6 prefix must be between 0 and 128.');
    const allBits = (1n << 128n) - 1n;
    const hostBits = 128 - prefix;
    const hostMask = hostBits === 128 ? allBits : (1n << BigInt(hostBits)) - 1n;
    const network = address & (allBits ^ hostMask);
    const lastAddress = network | hostMask;
    return [
        `Network: ${formatIpv6(network)}/${prefix}`,
        `First address: ${formatIpv6(network)}`,
        `Last address: ${formatIpv6(lastAddress)}`,
        `Address count: ${1n << BigInt(hostBits)}`,
        'IPv6 has no broadcast address.'
    ].join('\n');
}

export function calculateChmod(value) {
    const input = value.trim();
    let octal;
    let symbolic;

    if (/^[0-7]{3,4}$/.test(input)) {
        octal = input.padStart(4, '0');
        const special = Number(octal[0]);
        const digits = octal.slice(1).split('').map(Number);
        const modes = digits.map((digit, index) => {
            const execute = Boolean(digit & 1);
            const specialBit = index === 0 ? special & 4 : index === 1 ? special & 2 : special & 1;
            let third = execute ? 'x' : '-';
            if (specialBit) {
                if (index === 2) third = execute ? 't' : 'T';
                else third = execute ? 's' : 'S';
            }
            return `${digit & 4 ? 'r' : '-'}${digit & 2 ? 'w' : '-'}${third}`;
        });
        symbolic = modes.join('');
    } else {
        const match = input.match(/^([r-][w-][xsS-])([r-][w-][xsS-])([r-][w-][xtT-])$/);
        if (!match) throw new Error('Enter a three- or four-digit octal mode (755 / 4755) or nine-character symbolic mode.');
        let special = 0;
        const digits = match.slice(1).map((triplet, index) => {
            let digit = (triplet[0] === 'r' ? 4 : 0) | (triplet[1] === 'w' ? 2 : 0);
            const execChar = triplet[2];
            if (execChar === 'x' || execChar === 's' || execChar === 't') digit |= 1;
            if (execChar === 's' || execChar === 'S') special |= index === 0 ? 4 : 2;
            if (execChar === 't' || execChar === 'T') special |= 1;
            return digit;
        });
        octal = `${special}${digits.join('')}`;
        symbolic = input;
    }
    const digits = octal.slice(1);
    const special = Number(octal[0]);
    return `Octal: ${special ? `${special}${digits}` : digits}\nSymbolic: ${symbolic}`;
}

function validateDomain(domain) {
    const normalized = domain.endsWith('.') ? domain.slice(0, -1) : domain;
    return normalized.length <= 253 && normalized.split('.').every(label =>
        label.length > 0 && label.length <= 63 &&
        /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label));
}

function validateSpf(record) {
    const terms = record.trim().split(/\s+/);
    if (terms.shift()?.toLowerCase() !== 'v=spf1') throw new Error('SPF record must start with "v=spf1".');
    if (!terms.length) throw new Error('SPF record must contain at least one mechanism or modifier.');
    let redirectCount = 0;

    for (const rawTerm of terms) {
        const term = rawTerm.replace(/^[+\-~?]/, '');
        if (term.includes('=')) {
            const [name, value, ...extra] = term.split('=');
            if (extra.length || !['redirect', 'exp'].includes(name) || !validateDomain(value)) {
                throw new Error(`Invalid SPF modifier: "${rawTerm}".`);
            }
            if (name === 'redirect' && ++redirectCount > 1) throw new Error('SPF may contain only one redirect modifier.');
            continue;
        }

        if (term === 'all') continue;
        const ip4 = term.match(/^ip4:(\d{1,3}(?:\.\d{1,3}){3})(?:\/(\d{1,2}))?$/i);
        if (ip4) {
            const octets = ip4[1].split('.');
            if (octets.some(part => Number(part) > 255) || (ip4[2] && Number(ip4[2]) > 32)) {
                throw new Error(`Invalid SPF IPv4 mechanism: "${rawTerm}".`);
            }
            continue;
        }
        const ip6 = term.match(/^ip6:([0-9a-f:.]+)(?:\/(\d{1,3}))?$/i);
        if (ip6) {
            parseIpv6(ip6[1]);
            if (ip6[2] && Number(ip6[2]) > 128) throw new Error(`Invalid SPF IPv6 prefix: "${rawTerm}".`);
            continue;
        }
        const domainMechanism = term.match(/^(include|exists|ptr):([a-z0-9.-]+)$/i);
        if (domainMechanism && validateDomain(domainMechanism[2])) continue;
        if (/^ptr(?::[a-z0-9.-]+)?$/i.test(term)) {
            const domain = term.includes(':') ? term.slice(term.indexOf(':') + 1) : '';
            if (!domain || validateDomain(domain)) continue;
        }
        const dnsMechanism = term.match(/^(a|mx)(?::([a-z0-9.-]+))?(?:\/(\d{1,2}))?(?:\/\/(\d{1,3}))?$/i);
        if (dnsMechanism && (!dnsMechanism[2] || validateDomain(dnsMechanism[2])) &&
            (!dnsMechanism[3] || Number(dnsMechanism[3]) <= 32) &&
            (!dnsMechanism[4] || Number(dnsMechanism[4]) <= 128)) continue;
        throw new Error(`Unrecognized or invalid SPF term: "${rawTerm}".`);
    }
}

function validateDmarc(record) {
    const tags = record.split(';').map(tag => tag.trim()).filter(Boolean);
    if (!tags.length || !/^v\s*=\s*DMARC1$/i.test(tags[0])) {
        throw new Error('DMARC record must begin with "v=DMARC1".');
    }
    const values = new Map();
    for (const tag of tags) {
        const match = tag.match(/^([a-z]+)\s*=\s*(.+)$/i);
        if (!match) throw new Error(`Malformed DMARC tag: "${tag}".`);
        const name = match[1].toLowerCase();
        if (!['v', 'p', 'sp', 'np', 'rua', 'ruf', 'adkim', 'aspf', 'pct', 'fo', 'rf', 'ri'].includes(name)) {
            throw new Error(`Unknown DMARC tag: "${name}".`);
        }
        if (values.has(name)) throw new Error(`Duplicate DMARC tag: "${name}".`);
        values.set(name, match[2].trim());
    }
    if (!['none', 'quarantine', 'reject'].includes((values.get('p') || '').toLowerCase())) {
        throw new Error('DMARC requires p=none, p=quarantine, or p=reject.');
    }
    for (const name of ['sp', 'np']) {
        if (values.has(name) && !['none', 'quarantine', 'reject'].includes(values.get(name).toLowerCase())) {
            throw new Error(`${name}= must be none, quarantine, or reject.`);
        }
    }
    for (const name of ['adkim', 'aspf']) {
        if (values.has(name) && !['r', 's'].includes(values.get(name).toLowerCase())) {
            throw new Error(`${name}= must be r or s.`);
        }
    }
    if (values.has('pct') && !/^(?:100|[1-9]?\d)$/.test(values.get('pct'))) throw new Error('pct= must be between 0 and 100.');
    if (values.has('fo') && !/^(?:0|1|d|s)(?::(?:0|1|d|s))*$/i.test(values.get('fo'))) {
        throw new Error('fo= must contain one or more of 0, 1, d, or s.');
    }
    if (values.has('ri') && !/^\d+$/.test(values.get('ri'))) throw new Error('ri= must be a positive number of seconds.');
    for (const name of ['rua', 'ruf']) {
        if (values.has(name) && !values.get(name).split(/\s*,\s*/).every(uri => /^mailto:[^,\s@]+@[^,\s@]+(?:!\d+[kKmMgG]?)?$/.test(uri))) {
            throw new Error(`${name}= must contain comma-separated mailto: addresses.`);
        }
    }
}

export function checkSpfDmarc(type, record) {
    if (!record.trim()) throw new Error('Paste a DNS record to check.');
    if (type === 'spf') validateSpf(record);
    else if (type === 'dmarc') validateDmarc(record);
    else throw new Error('Choose SPF or DMARC.');
    return `${type.toUpperCase()} syntax looks valid. This is a local syntax check only; no DNS lookup or policy evaluation was performed.`;
}

const CRON_FIELDS = [
    { name: 'minute', min: 0, max: 59 },
    { name: 'hour', min: 0, max: 23 },
    { name: 'day of month', min: 1, max: 31 },
    { name: 'month', min: 1, max: 12 },
    { name: 'day of week', min: 0, max: 7 }
];

export async function sha256Hex(data) {
    if (!globalThis.crypto?.subtle) {
        throw new Error('Web Crypto is unavailable. Use HTTPS or localhost in a supported browser.');
    }

    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function ipv4ToInteger(address) {
    const octets = address.split('.');
    if (octets.length !== 4 || octets.some(octet => !/^\d{1,3}$/.test(octet) || Number(octet) > 255)) {
        throw new Error('Enter a valid IPv4 address.');
    }
    return octets.reduce((value, octet) => ((value << 8) | Number(octet)) >>> 0, 0);
}

function integerToIpv4(value) {
    return [24, 16, 8, 0].map(shift => (value >>> shift) & 255).join('.');
}

export function calculateSubnet(input) {
    const match = input.trim().match(/^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/);
    if (!match) throw new Error('Use IPv4 CIDR notation, for example 192.168.1.10/24.');

    const address = ipv4ToInteger(match[1]);
    const prefix = Number(match[2]);
    if (prefix > 32) throw new Error('The IPv4 prefix must be between 0 and 32.');

    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    const network = (address & mask) >>> 0;
    const broadcast = (network | (~mask)) >>> 0;
    const count = 2 ** (32 - prefix);
    const usableRange = prefix <= 30
        ? `${integerToIpv4(network + 1)} – ${integerToIpv4(broadcast - 1)}`
        : prefix === 31 ? `${integerToIpv4(network)} – ${integerToIpv4(broadcast)} (point-to-point)` : 'Single address';

    return [
        `Address: ${match[1]}/${prefix}`,
        `Network: ${integerToIpv4(network)}/${prefix}`,
        `Netmask: ${integerToIpv4(mask)}`,
        `Broadcast: ${integerToIpv4(broadcast)}`,
        `Total addresses: ${count.toLocaleString()}`,
        `Usable host range: ${usableRange}`
    ].join('\n');
}

function validateCronField(value, field) {
    return value.split(',').every(part => {
        const stepParts = part.split('/');
        if (stepParts.length > 2 || (stepParts.length === 2 && (!/^\d+$/.test(stepParts[1]) || Number(stepParts[1]) < 1))) {
            return false;
        }

        const range = stepParts[0];
        if (range === '*') return true;
        const bounds = range.split('-');
        if (bounds.length > 2 || bounds.some(bound => !/^\d+$/.test(bound))) return false;

        const start = Number(bounds[0]);
        const end = bounds.length === 2 ? Number(bounds[1]) : start;
        return start >= field.min && start <= field.max &&
            end >= field.min && end <= field.max && start <= end;
    });
}

function describeCronField(value) {
    if (value === '*') return 'every value';
    const step = value.match(/^\*\/(\d+)$/);
    if (step) return `every ${step[1]}`;
    if (value.includes('/')) return `${value} (step/range)`;
    if (value.includes(',')) return `values ${value}`;
    if (value.includes('-')) return `from ${value.replace('-', ' through ')}`;
    return `at ${value}`;
}

export function explainCron(expression) {
    const fields = expression.trim().split(/\s+/);
    if (fields.length !== 5) throw new Error('A standard cron expression must contain exactly five fields.');

    fields.forEach((value, index) => {
        if (!validateCronField(value, CRON_FIELDS[index])) {
            throw new Error(`Invalid ${CRON_FIELDS[index].name} field: "${value}".`);
        }
    });

    return [
        'Valid five-field cron expression.',
        ...fields.map((value, index) => `${CRON_FIELDS[index].name}: ${describeCronField(value)}`)
    ].join('\n');
}

function decodeBase64Url(value) {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    return new TextDecoder().decode(bytes);
}

export function decodeJwt(token) {
    const parts = token.trim().split('.');
    if (parts.length !== 3 || parts.some(part => !part)) {
        throw new Error('A JWT must contain three non-empty dot-separated parts.');
    }

    try {
        return {
            header: JSON.parse(decodeBase64Url(parts[0])),
            payload: JSON.parse(decodeBase64Url(parts[1])),
            note: 'Read-only decode: the signature has not been verified.'
        };
    } catch (error) {
        throw new Error(`Could not decode JWT header or payload: ${error.message}`);
    }
}

export function formatJson(source) {
    return JSON.stringify(JSON.parse(source), null, 2);
}

export function diffJson(leftSource, rightSource) {
    const left = JSON.parse(leftSource);
    const right = JSON.parse(rightSource);
    const differences = [];

    function compare(a, b, path) {
        const canRecurse = value => value !== null && typeof value === 'object';
        if (canRecurse(a) && canRecurse(b) && Array.isArray(a) === Array.isArray(b)) {
            const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
            for (const key of keys) {
                const childPath = Array.isArray(a) ? `${path}[${key}]` : `${path}.${key}`;
                if (!Object.prototype.hasOwnProperty.call(a, key)) {
                    differences.push(`+ ${childPath}: ${JSON.stringify(b[key])}`);
                } else if (!Object.prototype.hasOwnProperty.call(b, key)) {
                    differences.push(`- ${childPath}: ${JSON.stringify(a[key])}`);
                } else {
                    compare(a[key], b[key], childPath);
                }
            }
        } else if (!Object.is(a, b)) {
            differences.push(`~ ${path}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
        }
    }

    compare(left, right, '$');
    return differences.length ? differences.join('\n') : 'No differences.';
}

export function testRegex(pattern, flags, text) {
    if (pattern.length > 500) throw new Error('Pattern is too long (maximum 500 characters).');
    if (text.length > 100000) throw new Error('Test text is too long (maximum 100,000 characters).');

    const expression = new RegExp(pattern, flags);
    const matches = [];
    if (expression.global || expression.sticky) {
        let match;
        while ((match = expression.exec(text)) !== null) {
            matches.push({ match: match[0], index: match.index });
            if (match[0] === '') expression.lastIndex += 1;
            if (matches.length >= 1000) break;
        }
    } else {
        const match = expression.exec(text);
        if (match) matches.push({ match: match[0], index: match.index });
    }

    return matches.length
        ? `${matches.length}${matches.length === 1000 ? '+' : ''} match(es):\n${matches.map(item => `@${item.index}: ${JSON.stringify(item.match)}`).join('\n')}`
        : 'No matches.';
}

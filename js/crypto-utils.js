import { sha256Hex } from './engine.js';

export function initCryptoHasher() {
    const fileInput = document.getElementById('crypto-file-input');
    const outputBox = document.getElementById('crypto-output');
    const expectedHashInput = document.getElementById('expected-hash-input');
    const compareOutput = document.getElementById('hash-compare-output');
    if (!fileInput || !outputBox || !expectedHashInput || !compareOutput) return;

    fileInput.addEventListener('change', async () => {
        const file = fileInput.files?.[0];
        if (!file) return;

        outputBox.textContent = `Computing SHA-256 for ${file.name}...`;
        fileInput.disabled = true;
        try {
            const buffer = await file.arrayBuffer();
            const hash = await sha256Hex(buffer);
            outputBox.textContent = `File: ${file.name}\nSHA-256: ${hash}`;
            const expected = expectedHashInput.value.trim().replace(/^sha-?256\s*:/i, '');
            if (!expected) {
                compareOutput.textContent = 'No expected hash provided.';
            } else if (!/^[a-f0-9]{64}$/i.test(expected)) {
                compareOutput.textContent = 'Expected hash must be 64 hexadecimal characters (optional SHA-256: prefix).';
            } else {
                compareOutput.textContent = expected.toLowerCase() === hash
                    ? 'MATCH: computed SHA-256 equals the expected hash.'
                    : 'MISMATCH: computed SHA-256 does not equal the expected hash.';
            }
        } catch (error) {
            outputBox.textContent = `Unable to hash file: ${error.message}`;
            compareOutput.textContent = 'Hash comparison unavailable because hashing failed.';
        } finally {
            fileInput.disabled = false;
        }
    });
}

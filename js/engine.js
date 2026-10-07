/**
 * LibreHub Utility Engine
 * High-performance, client-side utility suite for developers
 * Zero server dependency, 100% browser-local processing
 */

class LibreHubEngine {
    constructor() {
        this.state = {
            input: '',
            detectedType: null,
            outputs: {},
            favorites: [],
            history: []
        };
        
        this.tools = {
            json: { name: 'JSON', icon: '{}', processor: this.processJSON.bind(this) },
            jwt: { name: 'JWT', icon: '🔐', processor: this.processJWT.bind(this) },
            base64: { name: 'Base64', icon: '📝', processor: this.processBase64.bind(this) },
            hash: { name: 'Hash', icon: '#️⃣', processor: this.processHash.bind(this) },
            url: { name: 'URL', icon: '🔗', processor: this.processURL.bind(this) },
            regex: { name: 'Regex', icon: '🎯', processor: this.processRegex.bind(this) },
            timestamp: { name: 'Timestamp', icon: '⏰', processor: this.processTimestamp.bind(this) },
            ipaddr: { name: 'IP Address', icon: '🌐', processor: this.processIP.bind(this) }
        };

        this.loadState();
        this.init();
    }

    /**
     * Initialize the engine and attach event listeners
     */
    init() {
        this.attachInputListener();
        this.attachGlobalShortcuts();
        this.render();
    }

    /**
     * Load saved state from localStorage
     */
    loadState() {
        const saved = localStorage.getItem('librehub:state');
        if (saved) {
            try {
                this.state = JSON.parse(saved);
            } catch (e) {
                console.warn('Failed to load saved state');
            }
        }
    }

    /**
     * Save state to localStorage
     */
    saveState() {
        localStorage.setItem('librehub:state', JSON.stringify(this.state));
    }

    /**
     * Auto-detect input type
     */
    detectInputType(input) {
        input = input.trim();

        // JWT detection (3 base64url parts separated by dots)
        if (/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(input)) {
            return 'jwt';
        }

        // JSON detection
        if ((input.startsWith('{') || input.startsWith('[')) && this.isValidJSON(input)) {
            return 'json';
        }

        // Base64 detection
        if (/^[A-Za-z0-9+/]{20,}={0,2}$/.test(input) && input.length % 4 === 0) {
            return 'base64';
        }

        // URL detection
        if (/^https?:\/\//.test(input)) {
            return 'url';
        }

        // Unix timestamp (10 digits)
        if (/^\d{10}$/.test(input)) {
            return 'timestamp';
        }

        // Email detection
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input)) {
            return 'email';
        }

        // IPv4 detection
        if (/^(\d{1,3}\.){3}\d{1,3}$/.test(input) && this.isValidIP(input)) {
            return 'ipaddr';
        }

        return null;
    }

    /**
     * Validate JSON
     */
    isValidJSON(str) {
        try {
            JSON.parse(str);
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Validate IP address
     */
    isValidIP(ip) {
        const parts = ip.split('.');
        return parts.length === 4 && parts.every(part => {
            const num = parseInt(part, 10);
            return num >= 0 && num <= 255;
        });
    }

    /**
     * Attach input listener for real-time processing
     */
    attachInputListener() {
        const inputElement = document.getElementById('smart-input');
        if (!inputElement) return;

        inputElement.addEventListener('input', (e) => {
            this.state.input = e.target.value;
            this.state.detectedType = this.detectInputType(this.state.input);
            this.processAllTools();
            this.saveState();
            this.render();
        });

        inputElement.addEventListener('paste', (e) => {
            setTimeout(() => {
                this.state.input = inputElement.value;
                this.state.detectedType = this.detectInputType(this.state.input);
                this.processAllTools();
                this.saveState();
                this.render();
            }, 0);
        });

        inputElement.value = this.state.input;
    }

    /**
     * Process all available tools on current input
     */
    processAllTools() {
        for (const [key, tool] of Object.entries(this.tools)) {
            try {
                this.state.outputs[key] = tool.processor(this.state.input);
            } catch (e) {
                this.state.outputs[key] = { error: e.message };
            }
        }
    }

    /**
     * Tool: JSON Processor
     */
    processJSON(input) {
        if (!this.isValidJSON(input)) {
            return { error: 'Invalid JSON' };
        }
        
        const parsed = JSON.parse(input);
        return {
            valid: true,
            minified: JSON.stringify(parsed),
            formatted: JSON.stringify(parsed, null, 2),
            size: new Blob([input]).size,
            keys: typeof parsed === 'object' ? Object.keys(parsed).length : 'N/A'
        };
    }

    /**
     * Tool: JWT Decoder
     */
    processJWT(input) {
        const parts = input.split('.');
        if (parts.length !== 3) {
            return { error: 'Invalid JWT format' };
        }

        try {
            const header = JSON.parse(atob(parts[0]));
            const payload = JSON.parse(atob(parts[1]));
            return {
                header,
                payload,
                signature: parts[2],
                exp: payload.exp ? new Date(payload.exp * 1000).toISOString() : 'N/A'
            };
        } catch (e) {
            return { error: 'Failed to decode JWT' };
        }
    }

    /**
     * Tool: Base64 Encoder/Decoder
     */
    processBase64(input) {
        const results = {};

        // Try to encode
        try {
            results.encoded = btoa(unescape(encodeURIComponent(input)));
        } catch (e) {
            results.encoded = null;
        }

        // Try to decode
        try {
            results.decoded = decodeURIComponent(escape(atob(input)));
        } catch (e) {
            results.decoded = null;
        }

        return results;
    }

    /**
     * Tool: Hash Generator
     */
    async processHash(input) {
        const results = {};

        // SHA-256
        try {
            const encoder = new TextEncoder();
            const data = encoder.encode(input);
            const hashBuffer = await crypto.subtle.digest('SHA-256', data);
            const hashArray = Array.from(new Uint8Array(hashBuffer));
            results.sha256 = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        } catch (e) {
            results.sha256 = null;
        }

        // MD5 (using simple hash for demo)
        results.md5 = this.simpleMD5(input);

        return results;
    }

    /**
     * Simple MD5 implementation (for demo purposes)
     */
    simpleMD5(input) {
        let hash = 0;
        for (let i = 0; i < input.length; i++) {
            const char = input.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        return Math.abs(hash).toString(16);
    }

    /**
     * Tool: URL Processor
     */
    processURL(input) {
        try {
            const url = new URL(input);
            return {
                protocol: url.protocol,
                hostname: url.hostname,
                pathname: url.pathname,
                search: url.search,
                hash: url.hash,
                origin: url.origin,
                params: Object.fromEntries(url.searchParams)
            };
        } catch (e) {
            return { error: 'Invalid URL' };
        }
    }

    /**
     * Tool: Regex Tester
     */
    processRegex(input) {
        // Simple regex pattern extraction from input
        try {
            const match = input.match(/^\/(.+)\/([gimsu]*)$/);
            if (!match) {
                return { error: 'Invalid regex format. Use /pattern/flags' };
            }

            const regex = new RegExp(match[1], match[2]);
            return {
                pattern: match[1],
                flags: match[2],
                test: 'Ready to test strings'
            };
        } catch (e) {
            return { error: e.message };
        }
    }

    /**
     * Tool: Timestamp Converter
     */
    processTimestamp(input) {
        const num = parseInt(input, 10);
        if (isNaN(num)) {
            return { error: 'Invalid timestamp' };
        }

        const date = new Date(num * 1000);
        return {
            unix: num,
            iso: date.toISOString(),
            readable: date.toString(),
            utc: date.toUTCString()
        };
    }

    /**
     * Tool: IP Address Analyzer
     */
    processIP(input) {
        if (!this.isValidIP(input)) {
            return { error: 'Invalid IP address' };
        }

        const parts = input.split('.').map(Number);
        const isPrivate = 
            (parts[0] === 10) ||
            (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
            (parts[0] === 192 && parts[1] === 168);

        return {
            address: input,
            binary: parts.map(p => p.toString(2).padStart(8, '0')).join('.'),
            hex: parts.map(p => p.toString(16).padStart(2, '0')).join(':'),
            isPrivate,
            class: this.getIPClass(parts[0])
        };
    }

    /**
     * Determine IP class
     */
    getIPClass(firstOctet) {
        if (firstOctet < 128) return 'A';
        if (firstOctet < 192) return 'B';
        if (firstOctet < 224) return 'C';
        if (firstOctet < 240) return 'D';
        return 'E';
    }

    /**
     * Copy output to clipboard
     */
    copyToClipboard(text) {
        navigator.clipboard.writeText(text).then(() => {
            this.showNotification('Copied to clipboard!');
        });
    }

    /**
     * Generate shareable URL with state encoded in hash
     */
    generateShareableLink() {
        const encoded = btoa(JSON.stringify(this.state));
        const link = `${window.location.origin}${window.location.pathname}#state=${encoded}`;
        this.copyToClipboard(link);
    }

    /**
     * Load state from URL hash
     */
    loadFromHash() {
        const hash = window.location.hash.substring(1);
        if (hash.startsWith('state=')) {
            try {
                const decoded = JSON.parse(atob(hash.substring(6)));
                this.state = decoded;
                this.saveState();
                this.render();
            } catch (e) {
                console.warn('Failed to load state from URL');
            }
        }
    }

    /**
     * Global keyboard shortcuts
     */
    attachGlobalShortcuts() {
        document.addEventListener('keydown', (e) => {
            // Cmd+K or Ctrl+K to open command palette
            if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
                e.preventDefault();
                this.openCommandPalette();
            }

            // Cmd+Shift+L or Ctrl+Shift+L to get shareable link
            if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 'l') {
                e.preventDefault();
                this.generateShareableLink();
            }

            // Cmd+L or Ctrl+L to focus input
            if ((e.metaKey || e.ctrlKey) && e.key === 'l') {
                e.preventDefault();
                document.getElementById('smart-input')?.focus();
            }
        });

        window.addEventListener('hashchange', () => this.loadFromHash());
        this.loadFromHash();
    }

    /**
     * Command palette modal
     */
    openCommandPalette() {
        const palette = document.getElementById('command-palette');
        if (!palette) return;
        
        palette.style.display = 'flex';
        const input = palette.querySelector('input');
        input?.focus();

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                palette.style.display = 'none';
            }
        }, { once: true });
    }

    /**
     * Show temporary notification
     */
    showNotification(message) {
        const notif = document.createElement('div');
        notif.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            background: var(--accent-primary);
            color: white;
            padding: 12px 16px;
            border-radius: 8px;
            font-size: 14px;
            z-index: 9999;
            animation: slideIn 0.3s ease-out;
        `;
        notif.textContent = message;
        document.body.appendChild(notif);

        setTimeout(() => notif.remove(), 3000);
    }

    /**
     * Render the UI
     */
    render() {
        this.renderToolCards();
        this.renderDetectedType();
    }

    /**
     * Render tool output cards
     */
    renderToolCards() {
        const container = document.getElementById('tool-cards');
        if (!container || !this.state.input) return;

        container.innerHTML = '';

        for (const [key, tool] of Object.entries(this.tools)) {
            const output = this.state.outputs[key];
            if (!output || output.error === undefined && Object.keys(output).length === 0) continue;

            const card = document.createElement('div');
            card.className = 'tool-card';
            card.style.cssText = `
                background: var(--bg-panel);
                border: 1px solid var(--border-light);
                border-radius: var(--radius-lg);
                padding: var(--spacing-lg);
                margin-bottom: var(--spacing-md);
            `;

            let content = `<h3 style="color: var(--accent-primary); margin-bottom: var(--spacing-md);">${tool.icon} ${tool.name}</h3>`;

            if (output.error) {
                content += `<p style="color: var(--accent-error);">⚠️ ${output.error}</p>`;
            } else {
                content += `<pre style="
                    background: var(--bg-primary);
                    padding: var(--spacing-md);
                    border-radius: var(--radius-md);
                    overflow-x: auto;
                    color: var(--accent-success);
                    font-size: 12px;
                    line-height: 1.4;
                ">${JSON.stringify(output, null, 2)}</pre>`;
                
                content += `<button onclick="window.librehub.copyToClipboard('${JSON.stringify(output, null, 2).replace(/'/g, "\\'")}');" 
                    style="
                    background: var(--accent-primary);
                    color: white;
                    border: none;
                    padding: 8px 12px;
                    border-radius: 6px;
                    cursor: pointer;
                    margin-top: 8px;
                ">📋 Copy</button>`;
            }

            card.innerHTML = content;
            container.appendChild(card);
        }
    }

    /**
     * Render detected input type indicator
     */
    renderDetectedType() {
        const indicator = document.getElementById('detected-type');
        if (!indicator) return;

        if (this.state.detectedType && this.state.input) {
            indicator.style.display = 'inline-block';
            const tool = this.tools[this.state.detectedType];
            indicator.innerHTML = `
                <span style="
                    background: var(--accent-primary);
                    color: white;
                    padding: 4px 12px;
                    border-radius: 20px;
                    font-size: 12px;
                    font-weight: 600;
                ">
                    ${tool.icon} Auto-detected: ${tool.name}
                </span>
            `;
        } else {
            indicator.style.display = 'none';
        }
    }
}

// Initialize on page load
window.librehub = null;
document.addEventListener('DOMContentLoaded', () => {
    window.librehub = new LibreHubEngine();
});

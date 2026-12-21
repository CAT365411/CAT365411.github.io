# LibreHub V2.5

LibreHub is a free, lightweight IT hub built as a static website for GitHub Pages. It uses modular browser ES modules and needs no build step, backend, account, API key, or package installation.

## Features

### Encoders & Time
- UTF-8 Base64 text encode/decode and local file-to-Base64 conversion (files up to 25 MB).
- URL component encode/decode and HTML entity escape/unescape.
- Unix timestamp to date/time and local date/time to seconds/milliseconds.

### Security & Crypto
- SHA-256 file hashing with an optional expected-hash comparison.
- Password and passphrase generation using `crypto.getRandomValues`, with an approximate entropy estimate.
- UUID v4 generation using `crypto.randomUUID`.
- Read-only X.509 PEM field decoder. It does not verify signatures, trust chains, revocation, or identity.
- Existing JWT decoding remains read-only and does not verify signatures.

### Networking
- IPv4 and IPv6 CIDR/subnet calculators (IPv6 ranges use `BigInt`).
- `chmod` octal/symbolic permission converter, including special permission bits.
- Basic local SPF and DMARC syntax checks; no DNS queries or policy/deliverability evaluation.

### Command Builders
- `tar`, `robocopy`, `ffmpeg`, `ssh`, and systemd service unit text generators.
- Basic single-command `curl` conversion to JavaScript `fetch` and PowerShell `Invoke-RestMethod`.
- Builders only generate text in the page; they do not execute commands. Review output before running it. The curl converter intentionally does not interpret shell variables, pipelines, or redirects.

### Other
- Five-field cron explainer/validator, JSON formatter/diff, regex tester, and a Web OS desktop with a live clock.
- Optional WebGPU AI model and local Ollama / LM Studio endpoint. These are opt-in and not required for the utilities.

Standard tool inputs and files are processed in the browser and are not uploaded. The optional WebGPU runtime/model is fetched only after clicking its load button. Optional local AI prompts are sent directly to the configured loopback service only after clicking submit. A local AI service must allow browser CORS requests.

## Run locally

From the project directory, start Python's built-in static web server:

```powershell
py -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). If `py` is not available, use `python -m http.server 8000`. Serve over HTTP rather than opening `index.html` directly so browser ES modules and Web Crypto work correctly.

## Quick manual checks

1. In **File hash**, hash a small file and compare against a known 64-character SHA-256 digest.
2. In **IT tools → Encoders & Time**, round-trip Unicode text through Base64, encode a small file, URL-encode text containing spaces, and convert timestamp `1735689600`.
3. In **Security & Crypto**, generate a password/passphrase and UUID. Paste a PEM certificate to inspect fields; decoding is not certificate verification.
4. In **Networking**, calculate `2001:db8::1/64`; expect network `2001:db8::/64` and `2^64` addresses. Convert `755` and `rwxr-xr-x`, then check a sample SPF and DMARC record.
5. In **Command Builders**, generate a tar command and systemd unit; switch to curl and convert `curl -X POST -H 'Content-Type: application/json' -d '{"ok":true}' https://example.com/api`.
6. Confirm all command output is text only and that optional AI features do not download or send prompts until explicitly selected.

No build step or package installation is required. GitHub Pages can serve the site directly from the repository.

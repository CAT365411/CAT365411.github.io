import {
    decodeBase64Text,
    decodeUrl,
    dateToUnixTimestamp,
    encodeBase64Text,
    encodeFileBase64,
    encodeUrl,
    escapeHtml,
    unescapeHtml,
    unixTimestampToDate
} from './v25/encoders-time.js';
import { decodeX509Pem, generatePassphrase, generatePassword, generateUuidV4 } from './v25/security.js';
import { calculateChmod, calculateIpv6Subnet, checkSpfDmarc } from './v25/networking.js';
import {
    buildFfmpegCommand,
    buildRobocopyCommand,
    buildSshCommand,
    buildSystemdUnit,
    buildTarCommand,
    convertCurlCommand
} from './v25/command-builders.js';

function bind(buttonId, outputId, action) {
    const button = document.getElementById(buttonId);
    const output = document.getElementById(outputId);
    if (!button || !output) return;

    button.addEventListener('click', async () => {
        button.disabled = true;
        try {
            output.textContent = await action();
        } catch (error) {
            output.textContent = `Error: ${error.message}`;
        } finally {
            button.disabled = false;
        }
    });
}

function inputValue(id) {
    return document.getElementById(id).value;
}

function bindCategories() {
    const buttons = document.querySelectorAll('.tool-category-btn');
    const panels = document.querySelectorAll('.tool-category');
    buttons.forEach(button => button.addEventListener('click', () => {
        const selected = button.dataset.toolCategory;
        buttons.forEach(item => {
            const active = item === button;
            item.classList.toggle('active', active);
            item.setAttribute('aria-selected', String(active));
        });
        panels.forEach(panel => {
            const active = panel.id === `category-${selected}`;
            panel.classList.toggle('active', active);
            panel.hidden = !active;
        });
    }));

    const builderSelect = document.getElementById('command-builder-select');
    builderSelect?.addEventListener('change', () => {
        document.querySelectorAll('[data-builder-panel]').forEach(panel => {
            panel.hidden = panel.dataset.builderPanel !== builderSelect.value;
        });
        document.getElementById('command-output').textContent = 'Generated text appears here.';
    });
}

function passwordResult(result, kind) {
    return `${kind}: ${result.value}\nApproximate entropy: ${result.entropyBits.toFixed(1)} bits`;
}

function buildSelectedCommand() {
    const type = inputValue('command-builder-select');
    if (type === 'tar') {
        return buildTarCommand({
            operation: inputValue('tar-operation'),
            archive: inputValue('tar-archive'),
            paths: inputValue('tar-paths'),
            directory: inputValue('tar-directory')
        });
    }
    if (type === 'robocopy') {
        return buildRobocopyCommand({
            source: inputValue('robocopy-source'),
            destination: inputValue('robocopy-destination'),
            recurse: document.getElementById('robocopy-recurse').checked,
            restartable: document.getElementById('robocopy-restartable').checked,
            copyData: document.getElementById('robocopy-copy-data').checked
        });
    }
    if (type === 'ffmpeg') {
        return buildFfmpegCommand({
            input: inputValue('ffmpeg-input'),
            output: inputValue('ffmpeg-output'),
            videoCodec: inputValue('ffmpeg-video-codec'),
            audioCodec: inputValue('ffmpeg-audio-codec'),
            width: inputValue('ffmpeg-width')
        });
    }
    if (type === 'ssh') {
        return buildSshCommand({
            user: inputValue('ssh-user'),
            host: inputValue('ssh-host'),
            port: inputValue('ssh-port'),
            identity: inputValue('ssh-identity'),
            remoteCommand: inputValue('ssh-remote-command')
        });
    }
    if (type === 'systemd') {
        return buildSystemdUnit({
            description: inputValue('systemd-description'),
            user: inputValue('systemd-user'),
            workingDirectory: inputValue('systemd-directory'),
            execStart: inputValue('systemd-exec'),
            restart: inputValue('systemd-restart')
        });
    }
    if (type === 'curl') return convertCurlCommand(inputValue('curl-input'));
    throw new Error('Choose a supported command builder.');
}

export function initV25Tools() {
    bindCategories();

    bind('base64-encode', 'base64-text-output', () =>
        encodeBase64Text(inputValue('base64-text')));
    bind('base64-decode', 'base64-decode-output', () =>
        decodeBase64Text(inputValue('base64-decode-input')));
    bind('url-encode', 'text-encode-output', () => encodeUrl(inputValue('text-encode-input')));
    bind('url-decode', 'text-encode-output', () => decodeUrl(inputValue('text-encode-input')));
    bind('html-escape', 'text-encode-output', () => escapeHtml(inputValue('text-encode-input')));
    bind('html-unescape', 'text-encode-output', () => unescapeHtml(inputValue('text-encode-input')));
    bind('unix-to-date', 'unix-date-output', () => {
        const date = unixTimestampToDate(inputValue('unix-input'));
        return `ISO: ${date.iso}\nLocal: ${date.local}\nSeconds: ${date.seconds}\nMilliseconds: ${date.milliseconds}`;
    });
    bind('date-to-unix', 'date-unix-output', () => {
        const timestamp = dateToUnixTimestamp(inputValue('date-input'));
        return `Seconds: ${timestamp.seconds}\nMilliseconds: ${timestamp.milliseconds}`;
    });

    const fileInput = document.getElementById('base64-file');
    const fileOutput = document.getElementById('base64-file-output');
    fileInput?.addEventListener('change', async () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        fileOutput.textContent = `Encoding ${file.name} locally...`;
        fileInput.disabled = true;
        try {
            fileOutput.textContent = await encodeFileBase64(file);
        } catch (error) {
            fileOutput.textContent = `Error: ${error.message}`;
        } finally {
            fileInput.disabled = false;
        }
    });

    bind('password-generate', 'password-output', () => {
        const result = generatePassword({
            length: inputValue('password-length'),
            lowercase: document.getElementById('password-lower').checked,
            uppercase: document.getElementById('password-upper').checked,
            numbers: document.getElementById('password-numbers').checked,
            symbols: document.getElementById('password-symbols').checked
        });
        return passwordResult(result, 'Password');
    });
    bind('passphrase-generate', 'passphrase-output', () =>
        passwordResult(generatePassphrase(inputValue('passphrase-words')), 'Passphrase'));
    bind('uuid-generate', 'uuid-output', generateUuidV4);
    bind('x509-decode', 'x509-output', () =>
        JSON.stringify(decodeX509Pem(inputValue('x509-pem')), null, 2));
    bind('ipv6-calculate', 'ipv6-output', () => calculateIpv6Subnet(inputValue('ipv6-cidr-input')));
    bind('chmod-calculate', 'chmod-output', () => calculateChmod(inputValue('chmod-input')));
    bind('dns-record-check', 'dns-record-output', () =>
        checkSpfDmarc(inputValue('dns-record-type'), inputValue('dns-record-input')));
    bind('command-build', 'command-output', buildSelectedCommand);
}

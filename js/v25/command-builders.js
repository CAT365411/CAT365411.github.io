function required(value, label) {
    const result = value.trim();
    if (!result) throw new Error(`${label} is required.`);
    if (/[\0\r\n]/.test(result)) throw new Error(`${label} must be a single line.`);
    return result;
}

function shellQuote(value) {
    return `'${required(value, 'Argument').replace(/'/g, "'\\''")}'`;
}

function windowsPath(value, label) {
    const result = required(value, label);
    if (result.includes('"')) throw new Error(`${label} cannot contain a double quote.`);
    return `"${result}"`;
}

export function buildTarCommand({ operation, archive, paths, directory }) {
    const archiveName = shellQuote(archive);
    if (operation === 'create') {
        const entries = paths.split(/\r?\n/).map(path => path.trim()).filter(Boolean);
        if (!entries.length) throw new Error('Add at least one path to archive.');
        return `tar -czf ${archiveName} -- ${entries.map(shellQuote).join(' ')}`;
    }
    if (operation === 'extract') {
        return `tar -xzf ${archiveName} -C ${shellQuote(directory || '.')}`;
    }
    if (operation === 'list') return `tar -tzf ${archiveName}`;
    throw new Error('Choose create, extract, or list.');
}

export function buildRobocopyCommand({ source, destination, recurse, restartable, copyData }) {
    const switches = [];
    if (recurse) switches.push('/E');
    if (restartable) switches.push('/Z');
    if (copyData) switches.push('/COPY:DAT');
    switches.push('/R:2', '/W:2');
    return `robocopy ${windowsPath(source, 'Source')} ${windowsPath(destination, 'Destination')} ${switches.join(' ')}`;
}

export function buildFfmpegCommand({ input, output, videoCodec, audioCodec, width }) {
    if (!['libx264', 'copy', 'libx265'].includes(videoCodec)) throw new Error('Choose a supported video codec.');
    if (!['aac', 'copy', 'libmp3lame'].includes(audioCodec)) throw new Error('Choose a supported audio codec.');
    const args = ['ffmpeg', '-i', shellQuote(input), '-c:v', videoCodec, '-c:a', audioCodec];
    if (width) {
        const parsedWidth = Number(width);
        if (!Number.isInteger(parsedWidth) || parsedWidth < 16 || parsedWidth > 16384) {
            throw new Error('Width must be an integer between 16 and 16384.');
        }
        args.push('-vf', shellQuote(`scale=${parsedWidth}:-2`));
    }
    args.push(shellQuote(output));
    return args.join(' ');
}

export function buildSshCommand({ user, host, port, identity, remoteCommand }) {
    const destinationHost = required(host, 'Host');
    if (!/^[a-z0-9._:-]+$/i.test(destinationHost)) throw new Error('Host may contain only letters, numbers, dot, underscore, colon, and hyphen.');
    const parsedPort = Number(port);
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) throw new Error('Port must be between 1 and 65535.');

    const args = ['ssh', '-p', String(parsedPort)];
    if (identity.trim()) args.push('-i', shellQuote(identity));
    const login = user.trim() ? `${required(user, 'User')}@${destinationHost}` : destinationHost;
    if (user && !/^[a-z0-9._-]+$/i.test(user)) throw new Error('User contains unsupported characters.');
    args.push(login);
    if (remoteCommand.trim()) args.push(shellQuote(remoteCommand));
    return args.join(' ');
}

function systemdQuote(value, label) {
    const result = required(value, label);
    return `"${result.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export function buildSystemdUnit({ description, user, workingDirectory, execStart, restart }) {
    if (!['no', 'on-failure', 'always'].includes(restart)) throw new Error('Choose a supported restart policy.');
    const lines = [
        '[Unit]',
        `Description=${required(description, 'Description')}`,
        'After=network.target',
        '',
        '[Service]',
        'Type=simple'
    ];
    if (user.trim()) lines.push(`User=${required(user, 'User')}`);
    if (workingDirectory.trim()) lines.push(`WorkingDirectory=${systemdQuote(workingDirectory, 'Working directory')}`);
    lines.push(`ExecStart=${required(execStart, 'ExecStart')}`);
    lines.push(`Restart=${restart}`, '', '[Install]', 'WantedBy=multi-user.target');
    return lines.join('\n');
}

function tokenizeCurl(command) {
    const tokens = [];
    let token = '';
    let quote = '';
    let escaped = false;
    for (const character of command.trim()) {
        if (escaped) {
            token += character;
            escaped = false;
        } else if (character === '\\' && quote !== "'") {
            escaped = true;
        } else if (quote) {
            if (character === quote) quote = '';
            else token += character;
        } else if (character === '"' || character === "'") {
            quote = character;
        } else if (/\s/.test(character)) {
            if (token) tokens.push(token);
            token = '';
        } else {
            token += character;
        }
    }
    if (escaped || quote) throw new Error('Unclosed quote or trailing escape in curl command.');
    if (token) tokens.push(token);
    if (tokens.some(value => ['|', '||', '&&', ';', '>', '>>', '<'].includes(value))) {
        throw new Error('Shell pipelines and redirections are not supported; paste a single curl command.');
    }
    return tokens;
}

function powershellQuote(value) {
    return `'${value.replace(/'/g, "''")}'`;
}

export function convertCurlCommand(source) {
    const tokens = tokenizeCurl(source);
    if (tokens[0] === 'curl' || tokens[0] === 'curl.exe') tokens.shift();

    let url = '';
    let method = '';
    let body;
    const headers = [];
    for (let index = 0; index < tokens.length; index += 1) {
        const option = tokens[index];
        const next = () => {
            if (index + 1 >= tokens.length) throw new Error(`Missing value after ${option}.`);
            return tokens[++index];
        };
        if (option === '--url') url = next();
        else if (option === '-X' || option === '--request') method = next().toUpperCase();
        else if (option === '-H' || option === '--header') {
            const header = next();
            const separator = header.indexOf(':');
            if (separator <= 0) throw new Error(`Invalid header: "${header}".`);
            headers.push([header.slice(0, separator).trim(), header.slice(separator + 1).trim()]);
        } else if (['-d', '--data', '--data-raw', '--data-binary'].includes(option)) {
            body = next();
        } else if (option === '-I' || option === '--head') method = 'HEAD';
        else if (['-L', '--location', '-s', '--silent', '-S', '--show-error', '--compressed'].includes(option)) {
            continue;
        } else if (option.startsWith('http://') || option.startsWith('https://')) {
            if (url) throw new Error('Only one URL is supported.');
            url = option;
        } else {
            throw new Error(`Unsupported curl option or argument: "${option}".`);
        }
    }
    url = required(url, 'URL');
    const parsedUrl = new URL(url);
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error('Only HTTP and HTTPS URLs are supported.');
    const requestMethod = method || (body === undefined ? 'GET' : 'POST');
    if (!/^[A-Z]+$/.test(requestMethod)) throw new Error('Invalid HTTP method.');
    if (body !== undefined && ['GET', 'HEAD'].includes(requestMethod)) {
        throw new Error(`${requestMethod} requests cannot include a body in fetch.`);
    }

    const fetchOptions = {
        method: requestMethod,
        ...(headers.length ? { headers: Object.fromEntries(headers) } : {}),
        ...(body !== undefined ? { body } : {})
    };
    const fetchSnippet = `const response = await fetch(${JSON.stringify(url)}, ${JSON.stringify(fetchOptions, null, 2)});\nconst result = await response.text();\nconsole.log(response.status, result);`;
    const powerShellHeaders = headers.length
        ? ` -Headers @{ ${headers.map(([key, value]) => `${powershellQuote(key)} = ${powershellQuote(value)}`).join('; ')} }`
        : '';
    const powerShellBody = body === undefined ? '' : ` -Body ${powershellQuote(body)}`;
    const invokeSnippet = `Invoke-RestMethod -Uri ${powershellQuote(url)} -Method ${requestMethod}${powerShellHeaders}${powerShellBody}`;
    return `JavaScript fetch:\n${fetchSnippet}\n\nPowerShell:\n${invokeSnippet}`;
}

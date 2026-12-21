import { calculateSubnet, decodeJwt, diffJson, explainCron, formatJson, testRegex } from './engine.js';

function bindTool(buttonId, outputId, action) {
    const button = document.getElementById(buttonId);
    const output = document.getElementById(outputId);
    if (!button || !output) return;

    button.addEventListener('click', () => {
        try {
            output.textContent = action();
        } catch (error) {
            output.textContent = `Error: ${error.message}`;
        }
    });
}

export function initClientTools() {
    bindTool('cidr-calculate', 'cidr-output', () =>
        calculateSubnet(document.getElementById('cidr-input').value));

    bindTool('cron-explain', 'cron-output', () =>
        explainCron(document.getElementById('cron-input').value));

    bindTool('jwt-decode', 'jwt-output', () =>
        JSON.stringify(decodeJwt(document.getElementById('jwt-input').value), null, 2));

    bindTool('json-format', 'json-output', () => {
        const formatted = formatJson(document.getElementById('json-left').value);
        document.getElementById('json-left').value = formatted;
        return formatted;
    });

    bindTool('json-diff', 'json-output', () =>
        diffJson(document.getElementById('json-left').value, document.getElementById('json-right').value));

    bindTool('regex-run', 'regex-output', () =>
        testRegex(
            document.getElementById('regex-pattern').value,
            document.getElementById('regex-flags').value,
            document.getElementById('regex-test').value
        ));
}

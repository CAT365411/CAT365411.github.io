const MODEL_ID = 'onnx-community/Qwen2.5-0.5B-Instruct';
const TRANSFORMERS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2';

function isLoopbackHostname(hostname) {
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

function extractGeneratedText(result) {
    const generated = result?.[0]?.generated_text;
    if (typeof generated === 'string') return generated;
    if (Array.isArray(generated)) {
        const lastMessage = generated[generated.length - 1];
        if (typeof lastMessage?.content === 'string') return lastMessage.content;
    }
    return JSON.stringify(result, null, 2);
}

export function initWebGPUAssistant() {
    const status = document.getElementById('webgpu-status');
    const loadButton = document.getElementById('load-webgpu-model');
    const promptButton = document.getElementById('run-webgpu-prompt');
    const promptInput = document.getElementById('ai-prompt');
    const browserOutput = document.getElementById('webgpu-output');
    const localButton = document.getElementById('run-local-ai');
    const endpointInput = document.getElementById('local-ai-endpoint');
    const modelInput = document.getElementById('local-ai-model');
    const localOutput = document.getElementById('local-ai-output');
    if (!status || !loadButton || !promptButton || !promptInput || !browserOutput ||
        !localButton || !endpointInput || !modelInput || !localOutput) return;

    const webgpuAvailable = Boolean(globalThis.navigator?.gpu);
    status.textContent = webgpuAvailable
        ? 'WebGPU is available. The optional model has not been downloaded.'
        : 'WebGPU is unavailable here. No model will be downloaded; use a local Ollama or LM Studio endpoint below instead.';
    loadButton.disabled = !webgpuAvailable;
    if (!webgpuAvailable) {
        loadButton.title = 'This browser does not expose WebGPU.';
        browserOutput.textContent = 'Browser model unavailable. A local endpoint is available as an alternative.';
    }

    let generator = null;
    let loadingModel = false;
    loadButton.addEventListener('click', async () => {
        if (!webgpuAvailable || loadingModel || generator) return;
        loadingModel = true;
        loadButton.disabled = true;
        browserOutput.textContent = `Loading ${MODEL_ID}. This explicit action downloads the model and runtime; it may take a while.`;

        try {
            const { pipeline } = await import(TRANSFORMERS_URL);
            generator = await pipeline('text-generation', MODEL_ID, {
                device: 'webgpu',
                dtype: 'q4',
                progress_callback: progress => {
                    if (progress?.status) browserOutput.textContent = `Model download/load: ${progress.status}`;
                }
            });
            status.textContent = `Browser model ready: ${MODEL_ID}.`;
            browserOutput.textContent = 'Model loaded. Enter a prompt and choose Generate.';
            promptButton.disabled = false;
        } catch (error) {
            status.textContent = 'The WebGPU model could not be loaded. You can try the local endpoint below.';
            browserOutput.textContent = `Model load failed: ${error.message}`;
            loadButton.disabled = false;
        } finally {
            loadingModel = false;
        }
    });

    promptButton.addEventListener('click', async () => {
        const prompt = promptInput.value.trim();
        if (!generator || !prompt) {
            browserOutput.textContent = generator ? 'Enter a prompt first.' : 'Load the model before generating.';
            return;
        }

        promptButton.disabled = true;
        browserOutput.textContent = 'Generating locally in this browser...';
        try {
            const result = await generator(prompt, { max_new_tokens: 256 });
            browserOutput.textContent = extractGeneratedText(result);
        } catch (error) {
            browserOutput.textContent = `Generation failed: ${error.message}`;
        } finally {
            promptButton.disabled = false;
        }
    });

    localButton.addEventListener('click', async () => {
        const prompt = promptInput.value.trim();
        if (!prompt) {
            localOutput.textContent = 'Enter a prompt before sending it to your local endpoint.';
            return;
        }

        let endpoint;
        try {
            endpoint = new URL(endpointInput.value);
        } catch {
            localOutput.textContent = 'Enter a valid endpoint URL.';
            return;
        }
        if (!['http:', 'https:'].includes(endpoint.protocol) || !isLoopbackHostname(endpoint.hostname)) {
            localOutput.textContent = 'For privacy, the endpoint must use HTTP(S) on localhost, 127.0.0.1, or ::1.';
            return;
        }

        const model = modelInput.value.trim();
        if (!model) {
            localOutput.textContent = 'Enter the model name configured in your local service.';
            return;
        }

        localButton.disabled = true;
        localOutput.textContent = `Sending this prompt directly to ${endpoint.origin}...`;
        try {
            const response = await fetch(endpoint.href, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model,
                    messages: [{ role: 'user', content: prompt }],
                    stream: false
                })
            });
            if (!response.ok) throw new Error(`Local service returned HTTP ${response.status}.`);

            const data = await response.json();
            const answer = data.message?.content ?? data.choices?.[0]?.message?.content;
            if (typeof answer !== 'string') {
                throw new Error('Unrecognized response. Use an Ollama /api/chat or OpenAI-compatible /v1/chat/completions endpoint.');
            }
            localOutput.textContent = answer;
        } catch (error) {
            localOutput.textContent = `Local request failed: ${error.message}. Check that the service is running and allows browser CORS requests.`;
        } finally {
            localButton.disabled = false;
        }
    });
}

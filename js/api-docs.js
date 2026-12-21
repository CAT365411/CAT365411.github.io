export function initApiDocs() {
    const container = document.getElementById('api-docs-content');
    if (!container) return;

    const items = [
        ['Standard utilities', 'Run entirely in the page; no backend API is called.'],
        ['File hashing', 'Uses the browser Web Crypto API after you select a file.'],
        ['WebGPU model', 'Loads the runtime and model only after you click the opt-in load button.'],
        ['Local AI endpoint', 'Sends prompts directly to the loopback endpoint you configure, only after submission.']
    ];

    const heading = document.createElement('h3');
    heading.textContent = 'Runtime & data flow';
    const list = document.createElement('ul');
    list.className = 'info-list';
    items.forEach(([label, description]) => {
        const item = document.createElement('li');
        const strong = document.createElement('strong');
        strong.textContent = `${label}: `;
        item.append(strong, document.createTextNode(description));
        list.appendChild(item);
    });

    container.replaceChildren(heading, list);
}

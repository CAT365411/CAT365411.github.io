import { initCryptoHasher } from './crypto-utils.js';
import { initApiDocs } from './api-docs.js';
import { initWebOS } from './web-os/window-manager.js';
import { initClientTools } from './tools.js';
import { initV25Tools } from './v25-tools.js';
import { initWebGPUAssistant } from './ai-webgpu.js';

function initNavigation() {
    const navButtons = document.querySelectorAll('.nav-btn[data-tab]');
    const tabs = document.querySelectorAll('.tab-content');

    function openTab(name) {
        const target = document.getElementById(`tab-${name}`);
        if (!target) return;

        navButtons.forEach(button => {
            const active = button.dataset.tab === name;
            button.classList.toggle('active', active);
            if (active) button.setAttribute('aria-current', 'page');
            else button.removeAttribute('aria-current');
        });
        tabs.forEach(tab => tab.classList.toggle('active', tab === target));
    }

    navButtons.forEach(button => button.addEventListener('click', () => openTab(button.dataset.tab)));
    document.querySelector('.brand')?.addEventListener('click', event => {
        event.preventDefault();
        openTab('dashboard');
    });
    document.querySelectorAll('[data-open-tab]').forEach(button => {
        button.addEventListener('click', () => openTab(button.dataset.openTab));
    });

    const themeToggle = document.getElementById('theme-toggle');
    themeToggle?.addEventListener('click', () => {
        const html = document.documentElement;
        const theme = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        html.setAttribute('data-theme', theme);
        try {
            localStorage.setItem('librehub:theme', theme);
        } catch (error) {
            console.warn('Theme preference could not be saved.', error);
        }
    });

    try {
        const savedTheme = localStorage.getItem('librehub:theme');
        if (savedTheme === 'light' || savedTheme === 'dark') {
            document.documentElement.setAttribute('data-theme', savedTheme);
        }
    } catch (error) {
        console.warn('Theme preference could not be loaded.', error);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initCryptoHasher();
    initClientTools();
    initV25Tools();
    initWebGPUAssistant();
    initApiDocs();
    initWebOS();
});

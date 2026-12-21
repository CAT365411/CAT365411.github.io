import { initTerminal } from './terminal.js';

export function initWebOS() {
    const workspace = document.getElementById('desktop-workspace');
    const taskbar = document.getElementById('taskbar-windows');
    const clock = document.getElementById('os-clock');
    const startButton = document.getElementById('start-menu-btn');
    if (!workspace || !taskbar || !clock || !startButton) return;

    let nextZIndex = 10;
    let nextWindowId = 0;

    function updateTaskbarButton(button, win) {
        const minimized = win.classList.contains('minimized');
        button.textContent = win.dataset.title;
        button.classList.toggle('active', !minimized && Number(win.style.zIndex) === nextZIndex);
        button.setAttribute('aria-pressed', String(!minimized));
    }

    function focusWindow(win) {
        if (win.classList.contains('minimized')) {
            win.classList.remove('minimized');
            win.hidden = false;
        }
        win.style.zIndex = String(++nextZIndex);
        taskbar.querySelectorAll('.taskbar-btn').forEach(button => {
            button.classList.toggle('active', button.dataset.windowId === win.dataset.windowId);
            button.setAttribute('aria-pressed', String(button.dataset.windowId === win.dataset.windowId));
        });
    }

    function createWindow(title, contentBuilder) {
        const id = `window-${++nextWindowId}`;
        const offset = (nextWindowId - 1) % 8;
        const win = document.createElement('section');
        win.className = 'os-window';
        win.dataset.windowId = id;
        win.dataset.title = title;
        win.style.top = `${24 + offset * 24}px`;
        win.style.left = `${24 + offset * 24}px`;
        win.style.zIndex = String(++nextZIndex);

        const header = document.createElement('div');
        header.className = 'window-header';
        const heading = document.createElement('span');
        heading.textContent = title;
        const controls = document.createElement('div');
        controls.className = 'window-controls';

        const minimizeButton = document.createElement('button');
        minimizeButton.className = 'win-btn win-minimize';
        minimizeButton.type = 'button';
        minimizeButton.textContent = '—';
        minimizeButton.setAttribute('aria-label', `Minimize ${title}`);
        const closeButton = document.createElement('button');
        closeButton.className = 'win-btn win-close';
        closeButton.type = 'button';
        closeButton.textContent = '×';
        closeButton.setAttribute('aria-label', `Close ${title}`);
        controls.append(minimizeButton, closeButton);
        header.append(heading, controls);

        const body = document.createElement('div');
        body.className = 'window-body';
        win.append(header, body);
        workspace.appendChild(win);

        const taskbarButton = document.createElement('button');
        taskbarButton.className = 'taskbar-btn active';
        taskbarButton.type = 'button';
        taskbarButton.dataset.windowId = id;
        taskbarButton.textContent = title;
        taskbarButton.setAttribute('aria-pressed', 'true');
        taskbar.querySelectorAll('.taskbar-btn').forEach(button => {
            button.classList.remove('active');
            button.setAttribute('aria-pressed', 'false');
        });
        taskbar.appendChild(taskbarButton);

        contentBuilder(body);

        closeButton.addEventListener('click', () => {
            win.remove();
            taskbarButton.remove();
        });
        minimizeButton.addEventListener('click', () => {
            win.classList.add('minimized');
            win.hidden = true;
            taskbarButton.classList.remove('active');
            taskbarButton.setAttribute('aria-pressed', 'false');
        });
        taskbarButton.addEventListener('click', () => {
            if (!win.classList.contains('minimized') && Number(win.style.zIndex) === nextZIndex) {
                win.classList.add('minimized');
                win.hidden = true;
                taskbarButton.classList.remove('active');
                taskbarButton.setAttribute('aria-pressed', 'false');
            } else {
                focusWindow(win);
            }
        });
        win.addEventListener('pointerdown', () => focusWindow(win));

        header.addEventListener('pointerdown', event => {
            if (event.target.closest('button')) return;
            focusWindow(win);
            const bounds = win.getBoundingClientRect();
            const offsetX = event.clientX - bounds.left;
            const offsetY = event.clientY - bounds.top;
            header.setPointerCapture(event.pointerId);
            const move = moveEvent => {
                win.style.left = `${Math.max(0, moveEvent.clientX - offsetX - workspace.getBoundingClientRect().left)}px`;
                win.style.top = `${Math.max(0, moveEvent.clientY - offsetY - workspace.getBoundingClientRect().top)}px`;
            };
            const stop = stopEvent => {
                if (header.hasPointerCapture(stopEvent.pointerId)) header.releasePointerCapture(stopEvent.pointerId);
                header.removeEventListener('pointermove', move);
                header.removeEventListener('pointerup', stop);
                header.removeEventListener('pointercancel', stop);
            };
            header.addEventListener('pointermove', move);
            header.addEventListener('pointerup', stop);
            header.addEventListener('pointercancel', stop);
        });

        updateTaskbarButton(taskbarButton, win);
        return win;
    }

    function updateClock() {
        const now = new Date();
        clock.dateTime = now.toISOString();
        clock.textContent = new Intl.DateTimeFormat(undefined, {
            hour: '2-digit',
            minute: '2-digit'
        }).format(now);
        clock.title = new Intl.DateTimeFormat(undefined, {
            dateStyle: 'full',
            timeStyle: 'medium'
        }).format(now);
    }

    updateClock();
    window.setInterval(updateClock, 30_000);
    createWindow('Retro Terminal Shell', initTerminal);
    startButton.addEventListener('click', () => createWindow('Terminal Shell', initTerminal));
}

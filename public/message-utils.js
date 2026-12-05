(function (root) {
    'use strict';

    const COPIED_IDS_KEY = 'textit_copied_ids';
    const HISTORY_CACHE_KEY = 'textit_history_cache';
    const HISTORY_CACHE_LIMIT = 50;
    const LENGTHY_CHAR_LIMIT = 220;
    const LENGTHY_LINE_LIMIT = 4;

    function getCachedHistory() {
        try {
            const raw = localStorage.getItem(HISTORY_CACHE_KEY);
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch {
            return [];
        }
    }

    function saveCachedHistory(messages) {
        try {
            const trimmed = Array.isArray(messages) ? messages.slice(-HISTORY_CACHE_LIMIT) : [];
            localStorage.setItem(HISTORY_CACHE_KEY, JSON.stringify(trimmed));
        } catch {
            // Ignore storage quota errors
        }
    }

    function appendCachedHistory(message) {
        if (!message) return;
        const cached = getCachedHistory();
        if (!cached.some((m) => m.id === message.id)) {
            cached.push(message);
            saveCachedHistory(cached);
        }
    }

    function clearCachedHistory() {
        try {
            localStorage.removeItem(HISTORY_CACHE_KEY);
        } catch {
            // Ignore
        }
    }

    function getCopiedIds() {
        try {
            const raw = localStorage.getItem(COPIED_IDS_KEY);
            const arr = raw ? JSON.parse(raw) : [];
            return new Set(Array.isArray(arr) ? arr : []);
        } catch {
            return new Set();
        }
    }

    function saveCopiedIds(idSet) {
        try {
            localStorage.setItem(COPIED_IDS_KEY, JSON.stringify([...idSet]));
        } catch {
            // Ignore storage quota errors
        }
    }

    function isMessageCopied(id) {
        return id ? getCopiedIds().has(String(id)) : false;
    }

    function markMessageCopied(id) {
        if (!id) return;
        const ids = getCopiedIds();
        ids.add(String(id));
        saveCopiedIds(ids);
    }

    function unmarkMessageCopied(id) {
        if (!id) return;
        const ids = getCopiedIds();
        ids.delete(String(id));
        saveCopiedIds(ids);
    }

    function clearCopiedIds() {
        try {
            localStorage.removeItem(COPIED_IDS_KEY);
        } catch {
            // Ignore
        }
    }

    async function copyText(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            const textArea = document.createElement('textarea');
            textArea.value = text;
            document.body.appendChild(textArea);
            textArea.focus();
            textArea.select();
            let ok = false;
            try {
                ok = document.execCommand('copy');
            } catch {
                ok = false;
            }
            document.body.removeChild(textArea);
            return ok;
        }
    }

    const URL_REGEX = /(https?:\/\/[^\s<>"']+)/g;

    function trimTrailingPunctuation(urlStr) {
        return urlStr.replace(/[.,!?:;)\]]+$/, '');
    }

    function appendLinkifiedText(container, str) {
        const urls = [];
        let lastIndex = 0;
        URL_REGEX.lastIndex = 0;
        let match;

        while ((match = URL_REGEX.exec(str)) !== null) {
            const rawMatch = match[0];
            const cleanUrl = trimTrailingPunctuation(rawMatch);
            const trailing = rawMatch.slice(cleanUrl.length);

            if (match.index > lastIndex) {
                container.appendChild(document.createTextNode(str.slice(lastIndex, match.index)));
            }

            let validUrl = null;
            try {
                const parsed = new URL(cleanUrl);
                if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                    validUrl = parsed.href;
                }
            } catch {
                validUrl = null;
            }

            if (validUrl) {
                urls.push(validUrl);
                const a = document.createElement('a');
                a.href = validUrl;
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
                a.className = 'message-link';
                a.textContent = cleanUrl;
                container.appendChild(a);
                if (trailing) {
                    container.appendChild(document.createTextNode(trailing));
                }
            } else {
                container.appendChild(document.createTextNode(rawMatch));
            }

            lastIndex = match.index + rawMatch.length;
        }

        if (lastIndex < str.length) {
            container.appendChild(document.createTextNode(str.slice(lastIndex)));
        }

        return urls;
    }

    function renderTextContent(contentDiv, text) {
        const str = text || '';
        const textEl = document.createElement('div');
        textEl.className = 'message-text';
        const urls = appendLinkifiedText(textEl, str);
        contentDiv.appendChild(textEl);

        const isLengthy = str.length > LENGTHY_CHAR_LIMIT || str.split('\n').length > LENGTHY_LINE_LIMIT;
        if (isLengthy) {
            textEl.classList.add('message-text-clamped');
            const toggleBtn = document.createElement('button');
            toggleBtn.type = 'button';
            toggleBtn.className = 'show-more-btn';
            toggleBtn.textContent = 'Show more';
            toggleBtn.addEventListener('click', () => {
                const expanded = !textEl.classList.toggle('message-text-clamped');
                toggleBtn.textContent = expanded ? 'Show less' : 'Show more';
            });
            contentDiv.appendChild(toggleBtn);
        }

        return urls;
    }

    function setupCopyControls(messageDiv, actionsDiv, message, defaultLabel, defaultButtonClass) {
        const copyIcon = '<svg class="icon" viewBox="0 0 24 24"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/></svg>';
        const checkIcon = '<svg class="icon" viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>';
        const undoIcon = '<svg class="icon" viewBox="0 0 24 24"><path d="M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z"/></svg>';

        const copyBtn = document.createElement('button');
        if (defaultButtonClass) copyBtn.className = defaultButtonClass;

        const undoBtn = document.createElement('button');
        undoBtn.className = 'undo-copy-btn';
        undoBtn.title = 'Undo copied mark';
        undoBtn.setAttribute('aria-label', 'Undo copied mark');
        undoBtn.innerHTML = undoIcon;

        function setCopiedState(copied) {
            if (copied) {
                copyBtn.innerHTML = `${checkIcon} Copied`;
                copyBtn.classList.add('copied');
                messageDiv.classList.add('message-copied');
                undoBtn.style.display = 'inline-flex';
            } else {
                copyBtn.innerHTML = `${copyIcon} ${defaultLabel}`;
                copyBtn.classList.remove('copied');
                messageDiv.classList.remove('message-copied');
                undoBtn.style.display = 'none';
            }
        }

        setCopiedState(isMessageCopied(message.id));

        copyBtn.addEventListener('click', async () => {
            const ok = await copyText(message.text);
            if (ok) {
                markMessageCopied(message.id);
                setCopiedState(true);
            }
        });

        undoBtn.addEventListener('click', () => {
            unmarkMessageCopied(message.id);
            setCopiedState(false);
        });

        actionsDiv.appendChild(copyBtn);
        actionsDiv.appendChild(undoBtn);
    }

    root.TextItUtils = {
        clearCopiedIds,
        getCachedHistory,
        saveCachedHistory,
        appendCachedHistory,
        clearCachedHistory,
        renderTextContent,
        setupCopyControls
    };
}(typeof window !== 'undefined' ? window : this));

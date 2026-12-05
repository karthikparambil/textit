const loginOverlay = document.getElementById('loginOverlay');
const mainApp = document.getElementById('mainApp');
const passcodeInput = document.getElementById('passcodeInput');
const e2eeKeyInput = document.getElementById('e2eeKeyInput');
const loginBtn = document.getElementById('loginBtn');
const loginError = document.getElementById('loginError');

let token = localStorage.getItem('textit_passcode');
let savedE2eePassphrase = localStorage.getItem('textit_e2ee_key');
let e2eeKey = null;
let pendingE2eePassphrase = null;

const socket = io({
    transports: ['websocket'],
    autoConnect: false
});

function attemptLogin(passcode, e2eePassphrase) {
    loginError.style.display = 'none';
    pendingE2eePassphrase = e2eePassphrase;
    e2eeKey = TextItE2EE.deriveKey(e2eePassphrase);
    socket.auth = { token: passcode };
    socket.connect();
}

function handleLoginSubmit() {
    const passcode = passcodeInput.value.trim();
    const keyPhrase = e2eeKeyInput.value;
    if (!passcode || !keyPhrase) {
        loginError.textContent = 'Please enter both server passcode and encryption key';
        loginError.style.display = 'block';
        return;
    }
    attemptLogin(passcode, keyPhrase);
}

socket.on('connect', () => {
    loginOverlay.style.display = 'none';
    mainApp.style.display = 'flex';
    loginError.style.display = 'none';
    localStorage.setItem('textit_passcode', socket.auth.token);
    if (pendingE2eePassphrase) {
        localStorage.setItem('textit_e2ee_key', pendingE2eePassphrase);
    }
});

// Handle authentication errors
socket.on('connect_error', (err) => {
    if (err.message === 'invalid_passcode') {
        loginOverlay.style.display = 'flex';
        mainApp.style.display = 'none';
        loginError.textContent = 'Invalid passcode';
        loginError.style.display = 'block';
        localStorage.removeItem('textit_passcode');
        socket.disconnect();
    }
});

if (token && savedE2eePassphrase) {
    attemptLogin(token, savedE2eePassphrase);
} else {
    if (token) passcodeInput.value = token;
    if (savedE2eePassphrase) e2eeKeyInput.value = savedE2eePassphrase;
    loginOverlay.style.display = 'flex';
}

loginBtn.addEventListener('click', handleLoginSubmit);

[passcodeInput, e2eeKeyInput].forEach((input) => {
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleLoginSubmit();
    });
});

const messageList = document.getElementById('messageList');

function decodeMessage(rawMessage) {
    if (rawMessage && rawMessage.encrypted && rawMessage.payload) {
        try {
            return { ...TextItE2EE.decryptJSON(e2eeKey, rawMessage.payload), isEncrypted: true };
        } catch (err) {
            return { decryptionFailed: true };
        }
    }
    return { ...rawMessage, isEncrypted: false };
}

async function fetchDecryptedFileUrl(url, mimeType, isEncrypted) {
    if (!isEncrypted) return url;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch encrypted file');
    const encryptedBytes = new Uint8Array(await res.arrayBuffer());
    const plainBytes = TextItE2EE.decryptBytes(e2eeKey, encryptedBytes);
    const blob = new Blob([plainBytes], { type: mimeType || 'application/octet-stream' });
    return URL.createObjectURL(blob);
}

// History handling
function createMessageElement(rawMessage) {
    const message = decodeMessage(rawMessage);
    const div = document.createElement('div');
    div.className = 'message-item phone-message-item';

    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';

    if (message.decryptionFailed) {
        contentDiv.className = 'message-content decrypt-error';
        contentDiv.textContent = 'Unable to decrypt message (wrong encryption key)';
        div.appendChild(contentDiv);
        return div;
    }

    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'message-actions';

    if (message.type === 'file') {
        let resolvedUrlPromise = null;
        const getFileUrl = () => {
            if (!resolvedUrlPromise) {
                resolvedUrlPromise = fetchDecryptedFileUrl(message.url, message.mimeType, message.isEncrypted);
            }
            return resolvedUrlPromise;
        };

        if (message.mimeType && message.mimeType.startsWith('image/')) {
            const img = document.createElement('img');
            img.className = 'message-image';
            img.alt = message.name;
            contentDiv.appendChild(img);
            getFileUrl()
                .then((objUrl) => { img.src = objUrl; })
                .catch(() => {
                    contentDiv.innerHTML = '';
                    contentDiv.className = 'message-content decrypt-error';
                    contentDiv.textContent = 'Unable to decrypt image';
                });
        } else {
            const fileLink = document.createElement('a');
            fileLink.target = '_blank';
            fileLink.download = message.name;
            fileLink.className = 'message-file';
            fileLink.innerHTML = '<svg class="message-file-icon" viewBox="0 0 24 24"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg>';
            const nameSpan = document.createElement('span');
            nameSpan.textContent = message.name;
            fileLink.appendChild(nameSpan);
            contentDiv.appendChild(fileLink);

            getFileUrl()
                .then((objUrl) => { fileLink.href = objUrl; })
                .catch(() => {
                    contentDiv.innerHTML = '';
                    contentDiv.className = 'message-content decrypt-error';
                    contentDiv.textContent = 'Unable to decrypt file';
                });
        }

        const downloadBtn = document.createElement('button');
        downloadBtn.className = 'primary';
        downloadBtn.innerHTML = '<svg class="icon" viewBox="0 0 24 24"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg> Download File';
        downloadBtn.addEventListener('click', async () => {
            try {
                const objUrl = await getFileUrl();
                const a = document.createElement('a');
                a.href = objUrl;
                a.download = message.name;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            } catch (err) {
                alert('Unable to decrypt file');
            }
        });
        actionsDiv.appendChild(downloadBtn);
    } else {
        contentDiv.textContent = message.text;

        const copyBtn = document.createElement('button');
        copyBtn.className = 'primary';
        copyBtn.innerHTML = '<svg class="icon" viewBox="0 0 24 24"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/></svg> Copy to Clipboard';

        copyBtn.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(message.text);
                const originalText = copyBtn.innerHTML;
                copyBtn.innerHTML = '<svg class="icon" viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg> Copied!';
                copyBtn.style.backgroundColor = 'var(--success-color)';
                copyBtn.style.color = '#fff';
                setTimeout(() => {
                    copyBtn.innerHTML = originalText;
                    copyBtn.style.backgroundColor = '';
                    copyBtn.style.color = '';
                }, 2000);
            } catch (err) {
                console.error('Failed to copy text: ', err);
                const textArea = document.createElement('textarea');
                textArea.value = message.text;
                document.body.appendChild(textArea);
                textArea.focus();
                textArea.select();
                try {
                    document.execCommand('copy');
                    const originalText = copyBtn.innerHTML;
                    copyBtn.innerHTML = '<svg class="icon" viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg> Copied!';
                    copyBtn.style.backgroundColor = 'var(--success-color)';
                    copyBtn.style.color = '#fff';
                    setTimeout(() => {
                        copyBtn.innerHTML = originalText;
                        copyBtn.style.backgroundColor = '';
                        copyBtn.style.color = '';
                    }, 2000);
                } catch (err) {
                    console.error('Fallback: Oops, unable to copy', err);
                }
                document.body.removeChild(textArea);
            }
        });

        actionsDiv.appendChild(copyBtn);
    }

    div.appendChild(contentDiv);
    div.appendChild(actionsDiv);

    return div;
}

// Receive history on connect
socket.on('history', (messages) => {
    messageList.innerHTML = '';
    const reversed = [...messages].reverse();
    reversed.forEach((msg) => {
        messageList.appendChild(createMessageElement(msg));
    });
});

// Receive a single message
socket.on('receive_message', (message) => {
    messageList.insertBefore(createMessageElement(message), messageList.firstChild);
});

// Clear messages
socket.on('messages_cleared', () => {
    messageList.innerHTML = '';
});

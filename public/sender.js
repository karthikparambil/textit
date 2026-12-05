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
    if (typeof messageInput !== 'undefined') messageInput.focus();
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

const messageInput = document.getElementById('messageInput');
const pasteBtn = document.getElementById('pasteBtn');
const attachBtn = document.getElementById('attachBtn');
const fileInput = document.getElementById('fileInput');
const clearBtn = document.getElementById('clearBtn');
const sendBtn = document.getElementById('sendBtn');
const messageList = document.getElementById('messageList');

const uploadProgressContainer = document.getElementById('uploadProgressContainer');
const uploadFileName = document.getElementById('uploadFileName');
const uploadPercent = document.getElementById('uploadPercent');
const uploadProgressBar = document.getElementById('uploadProgressBar');

// Quick Paste feature
pasteBtn.addEventListener('click', async () => {
    try {
        const text = await navigator.clipboard.readText();
        messageInput.value = text;
        messageInput.focus();
    } catch (err) {
        console.error('Failed to read clipboard contents: ', err);
        alert('Could not paste. Please check clipboard permissions.');
    }
});

// File Attachment feature
attachBtn.addEventListener('click', () => {
    fileInput.click();
});

async function uploadFiles(files) {
    if (!files || files.length === 0 || !e2eeKey) return;
    const authToken = localStorage.getItem('textit_passcode');

    uploadProgressContainer.style.display = 'block';

    for (const file of files) {
        uploadFileName.textContent = `Encrypting & uploading ${file.name}...`;
        uploadPercent.textContent = '0%';
        uploadProgressBar.style.width = '0%';

        try {
            const plainBytes = new Uint8Array(await file.arrayBuffer());
            const encryptedBytes = TextItE2EE.encryptBytes(e2eeKey, plainBytes);
            const encryptedBlob = new Blob([encryptedBytes], { type: 'application/octet-stream' });

            await new Promise((resolve, reject) => {
                const formData = new FormData();
                formData.append('file', encryptedBlob, 'encrypted.bin');

                const xhr = new XMLHttpRequest();
                xhr.open('POST', '/upload');
                xhr.setRequestHeader('Authorization', authToken);

                xhr.upload.onprogress = (event) => {
                    if (event.lengthComputable) {
                        const percentComplete = Math.round((event.loaded / event.total) * 100);
                        uploadPercent.textContent = `${percentComplete}%`;
                        uploadProgressBar.style.width = `${percentComplete}%`;
                    }
                };

                xhr.onload = () => {
                    if (xhr.status >= 200 && xhr.status < 300) {
                        try {
                            const data = JSON.parse(xhr.responseText);
                            const payload = TextItE2EE.encryptJSON(e2eeKey, {
                                type: 'file',
                                text: '',
                                url: data.url + '?token=' + encodeURIComponent(authToken),
                                name: file.name,
                                mimeType: file.type || 'application/octet-stream'
                            });
                            socket.emit('send_message', { encrypted: true, payload });
                            resolve();
                        } catch (err) {
                            console.error('Invalid JSON response:', err);
                            reject(err);
                        }
                    } else {
                        console.error('Upload failed', xhr.responseText);
                        alert('Upload failed: ' + xhr.statusText);
                        reject(new Error(xhr.statusText));
                    }
                };

                xhr.onerror = () => {
                    console.error('Error uploading file');
                    alert('Error uploading file. Check connection.');
                    reject(new Error('Network error'));
                };

                xhr.send(formData);
            });
        } catch (err) {
            console.error(err);
        }
    }

    // Hide progress when done
    setTimeout(() => {
        uploadProgressContainer.style.display = 'none';
        uploadProgressBar.style.width = '0%';
    }, 1000);
}

fileInput.addEventListener('change', (e) => {
    uploadFiles(e.target.files);
    fileInput.value = ''; // reset
});

// Handle paste for files/images
window.addEventListener('paste', (e) => {
    const items = (e.clipboardData || e.originalEvent.clipboardData).items;
    const files = [];
    for (let index in items) {
        const item = items[index];
        if (item.kind === 'file') {
            const file = item.getAsFile();
            files.push(file);
        }
    }
    if (files.length > 0) {
        e.preventDefault();
        uploadFiles(files);
    }
});

// Send message feature
function sendMessage() {
    const text = messageInput.value.trim();
    if (text && e2eeKey) {
        const payload = TextItE2EE.encryptJSON(e2eeKey, { type: 'text', text });
        socket.emit('send_message', { encrypted: true, payload });
        messageInput.value = '';
        messageInput.focus();
    }
}

sendBtn.addEventListener('click', sendMessage);

// Clear messages feature
clearBtn.addEventListener('click', () => {
    if (confirm('Are you sure you want to clear all messages everywhere?')) {
        socket.emit('clear_messages');
    }
});

// Allow Enter to send (Shift+Enter for newline)
messageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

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
    div.className = 'message-item';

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
        downloadBtn.innerHTML = '<svg class="icon" viewBox="0 0 24 24"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg> Download';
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
        copyBtn.innerHTML = '<svg class="icon" viewBox="0 0 24 24"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/></svg> Copy';

        copyBtn.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(message.text);
                const originalText = copyBtn.innerHTML;
                copyBtn.innerHTML = '<svg class="icon" viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg> Copied!';
                copyBtn.style.color = 'var(--success-color)';
                setTimeout(() => {
                    copyBtn.innerHTML = originalText;
                    copyBtn.style.color = '';
                }, 2000);
            } catch (err) {
                console.error('Failed to copy: ', err);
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
    messages.forEach((msg) => {
        messageList.appendChild(createMessageElement(msg));
    });
    const historySection = document.querySelector('.history-section');
    historySection.scrollTop = historySection.scrollHeight;
});

// Receive a single message
socket.on('receive_message', (message) => {
    messageList.appendChild(createMessageElement(message));
    const historySection = document.querySelector('.history-section');
    historySection.scrollTop = historySection.scrollHeight;
});

// Clear messages
socket.on('messages_cleared', () => {
    messageList.innerHTML = '';
});

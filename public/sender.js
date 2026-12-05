const loginOverlay = document.getElementById('loginOverlay');
const mainApp = document.getElementById('mainApp');
const passcodeInput = document.getElementById('passcodeInput');
const loginBtn = document.getElementById('loginBtn');
const loginError = document.getElementById('loginError');

let token = localStorage.getItem('textit_passcode');
const socket = io({ 
    transports: ['websocket'],
    autoConnect: false
});

function attemptLogin(passcode) {
    socket.auth = { token: passcode };
    socket.connect();
}

socket.on('connect', () => {
    loginOverlay.style.display = 'none';
    mainApp.style.display = 'flex';
    loginError.style.display = 'none';
    localStorage.setItem('textit_passcode', socket.auth.token);
    if (typeof messageInput !== 'undefined') messageInput.focus();
});

// Handle authentication errors
socket.on("connect_error", (err) => {
    if (err.message === "invalid_passcode") {
        loginOverlay.style.display = 'flex';
        mainApp.style.display = 'none';
        loginError.style.display = 'block';
        localStorage.removeItem('textit_passcode');
        socket.disconnect();
    }
});

if (token) {
    attemptLogin(token);
} else {
    loginOverlay.style.display = 'flex';
}

loginBtn.addEventListener('click', () => {
    const val = passcodeInput.value.trim();
    if (val) attemptLogin(val);
});

passcodeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        const val = passcodeInput.value.trim();
        if (val) attemptLogin(val);
    }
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

// Focus input on load
messageInput.focus();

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
    if (!files || files.length === 0) return;
    const token = localStorage.getItem('textit_passcode');
    
    uploadProgressContainer.style.display = 'block';
    
    for (const file of files) {
        uploadFileName.textContent = `Uploading ${file.name}...`;
        uploadPercent.textContent = '0%';
        uploadProgressBar.style.width = '0%';
        
        await new Promise((resolve, reject) => {
            const formData = new FormData();
            formData.append('file', file);
            
            const xhr = new XMLHttpRequest();
            xhr.open('POST', '/upload');
            xhr.setRequestHeader('Authorization', token);
            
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
                        socket.emit('send_message', { 
                            type: 'file',
                            text: '', // optional text
                            url: data.url + '?token=' + encodeURIComponent(token),
                            name: data.name,
                            mimeType: data.mimeType
                        });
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
        }).catch(err => console.error(err));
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

// Handle drag-and-drop file uploads
const dropOverlay = document.getElementById('dropOverlay');
let dragCounter = 0;

function hasDraggedFiles(e) {
    return e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
}

window.addEventListener('dragenter', (e) => {
    if (mainApp.style.display === 'none' || !hasDraggedFiles(e)) return;
    e.preventDefault();
    dragCounter += 1;
    if (dropOverlay) dropOverlay.style.display = 'flex';
});

window.addEventListener('dragover', (e) => {
    if (mainApp.style.display === 'none' || !hasDraggedFiles(e)) return;
    e.preventDefault();
});

window.addEventListener('dragleave', (e) => {
    if (mainApp.style.display === 'none' || !hasDraggedFiles(e)) return;
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0 && dropOverlay) {
        dropOverlay.style.display = 'none';
    }
});

window.addEventListener('drop', (e) => {
    if (mainApp.style.display === 'none') return;
    e.preventDefault();
    dragCounter = 0;
    if (dropOverlay) dropOverlay.style.display = 'none';
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        uploadFiles(e.dataTransfer.files);
    }
});

// Send message feature
function sendMessage() {
    const text = messageInput.value.trim();
    if (text) {
        socket.emit('send_message', { type: 'text', text });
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

// History handling
function createMessageElement(message) {
    const div = document.createElement('div');
    div.className = 'message-item';
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    
    if (message.type === 'file') {
        if (message.mimeType && message.mimeType.startsWith('image/')) {
            const img = document.createElement('img');
            img.src = message.url;
            img.className = 'message-image';
            img.alt = message.name;
            contentDiv.appendChild(img);
        } else {
            const fileLink = document.createElement('a');
            fileLink.href = message.url;
            fileLink.target = '_blank';
            fileLink.download = message.name;
            fileLink.className = 'message-file';
            fileLink.innerHTML = `
                <svg class="message-file-icon" viewBox="0 0 24 24"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg>
                <span>${message.name}</span>
            `;
            contentDiv.appendChild(fileLink);
        }
    } else {
        TextItUtils.renderTextContent(contentDiv, message.text);
    }
    
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'message-actions';
    
    if (message.type === 'file') {
        const downloadBtn = document.createElement('button');
        downloadBtn.innerHTML = '<svg class="icon" viewBox="0 0 24 24"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg> Download';
        downloadBtn.addEventListener('click', () => {
            const a = document.createElement('a');
            a.href = message.url;
            a.download = message.name;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
        });
        actionsDiv.appendChild(downloadBtn);
    } else {
        TextItUtils.setupCopyControls(div, actionsDiv, message, 'Copy', '');
    }
    
    div.appendChild(contentDiv);
    div.appendChild(actionsDiv);
    
    return div;
}

// Receive history on connect
socket.on('history', (messages) => {
    const listToRender = (messages && messages.length > 0)
        ? messages
        : TextItUtils.getCachedHistory();

    if (messages && messages.length > 0) {
        TextItUtils.saveCachedHistory(messages);
    }

    messageList.innerHTML = '';
    // Append in normal order so newest is at the bottom
    listToRender.forEach(msg => {
        messageList.appendChild(createMessageElement(msg));
    });
    // Scroll to bottom
    const historySection = document.querySelector('.history-section');
    historySection.scrollTop = historySection.scrollHeight;
});

// Receive a single message
socket.on('receive_message', (message) => {
    TextItUtils.appendCachedHistory(message);
    messageList.appendChild(createMessageElement(message));
    // Scroll to bottom
    const historySection = document.querySelector('.history-section');
    historySection.scrollTop = historySection.scrollHeight;
});

// Clear messages
socket.on('messages_cleared', () => {
    messageList.innerHTML = '';
    TextItUtils.clearCopiedIds();
    TextItUtils.clearCachedHistory();
});

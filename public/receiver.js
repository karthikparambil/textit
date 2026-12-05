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
const messageList = document.getElementById('messageList');

// History handling
function createMessageElement(message) {
    const div = document.createElement('div');
    div.className = 'message-item phone-message-item';
    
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
        downloadBtn.className = 'primary';
        downloadBtn.innerHTML = '<svg class="icon" viewBox="0 0 24 24"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg> Download File';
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
        TextItUtils.setupCopyControls(div, actionsDiv, message, 'Copy to Clipboard', 'primary');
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
    // Reverse so newest is at the top
    const reversed = [...listToRender].reverse();
    reversed.forEach(msg => {
        messageList.appendChild(createMessageElement(msg));
    });
});

// Receive a single message
socket.on('receive_message', (message) => {
    TextItUtils.appendCachedHistory(message);
    messageList.insertBefore(createMessageElement(message), messageList.firstChild);
});

// Clear messages
socket.on('messages_cleared', () => {
    messageList.innerHTML = '';
    TextItUtils.clearCopiedIds();
    TextItUtils.clearCachedHistory();
});

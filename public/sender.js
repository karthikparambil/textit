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
const clearBtn = document.getElementById('clearBtn');
const sendBtn = document.getElementById('sendBtn');
const messageList = document.getElementById('messageList');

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

// Send message feature
function sendMessage() {
    const text = messageInput.value.trim();
    if (text) {
        socket.emit('send_message', { text });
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
    contentDiv.textContent = message.text;
    
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'message-actions';
    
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
            console.error('Failed to copy text: ', err);
        }
    });
    
    actionsDiv.appendChild(copyBtn);
    div.appendChild(contentDiv);
    div.appendChild(actionsDiv);
    
    return div;
}

// Receive history on connect
socket.on('history', (messages) => {
    messageList.innerHTML = '';
    // Append in normal order so newest is at the bottom
    messages.forEach(msg => {
        messageList.appendChild(createMessageElement(msg));
    });
    // Scroll to bottom
    const historySection = document.querySelector('.history-section');
    historySection.scrollTop = historySection.scrollHeight;
});

// Receive a single message
socket.on('receive_message', (message) => {
    messageList.appendChild(createMessageElement(message));
    // Scroll to bottom
    const historySection = document.querySelector('.history-section');
    historySection.scrollTop = historySection.scrollHeight;
});

// Clear messages
socket.on('messages_cleared', () => {
    messageList.innerHTML = '';
});

const socket = io({ transports: ['websocket'] });

const lobbyView = document.getElementById('lobbyView');
const chatView = document.getElementById('chatView');
const pinDisplay = document.getElementById('pinDisplay');
const qrcodeDiv = document.getElementById('qrcode');

const messageInput = document.getElementById('messageInput');
const pasteBtn = document.getElementById('pasteBtn');
const sendBtn = document.getElementById('sendBtn');
const messageList = document.getElementById('messageList');

let currentRoomCode = '';

// Generate a 4-digit PIN
function generatePIN() {
    return Math.floor(1000 + Math.random() * 9000).toString();
}

function initLobby() {
    currentRoomCode = generatePIN();
    pinDisplay.textContent = currentRoomCode;
    
    // Generate QR Code containing the URL with the room code
    const phoneUrl = `${window.location.origin}/phone.html?room=${currentRoomCode}`;
    QRCode.toCanvas(phoneUrl, {
        width: 200,
        margin: 1,
        color: {
            dark: '#000000',
            light: '#ffffff'
        }
    }, function (err, canvas) {
        if (err) console.error(err);
        qrcodeDiv.innerHTML = '';
        qrcodeDiv.appendChild(canvas);
    });

    // Register room with server
    socket.emit('desktop_create_room', currentRoomCode);
}

socket.on('connect', () => {
    initLobby();
});

socket.on('phone_connected', () => {
    lobbyView.style.display = 'none';
    chatView.style.display = 'flex';
    messageInput.focus();
});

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
    if (text && currentRoomCode) {
        socket.emit('send_message', { roomCode: currentRoomCode, text });
        messageInput.value = '';
        messageInput.focus();
    }
}

sendBtn.addEventListener('click', sendMessage);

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
    messages.forEach(msg => {
        messageList.appendChild(createMessageElement(msg));
    });
    const historySection = document.querySelector('.history-section');
    if (historySection) historySection.scrollTop = historySection.scrollHeight;
});

// Receive a single message
socket.on('receive_message', (message) => {
    messageList.appendChild(createMessageElement(message));
    const historySection = document.querySelector('.history-section');
    if (historySection) historySection.scrollTop = historySection.scrollHeight;
});

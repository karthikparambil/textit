const socket = io({ transports: ['websocket'] });

const lobbyView = document.getElementById('lobbyView');
const chatView = document.getElementById('chatView');
const messageList = document.getElementById('messageList');
const pinInput = document.getElementById('pinInput');
const joinBtn = document.getElementById('joinBtn');
const errorMsg = document.getElementById('errorMsg');

// Check if room is in URL
const urlParams = new URLSearchParams(window.location.search);
const urlRoom = urlParams.get('room');

function connectToRoom(roomCode) {
    if (!roomCode || roomCode.length !== 4) {
        errorMsg.textContent = 'Please enter a valid 4-digit code.';
        errorMsg.style.display = 'block';
        return;
    }
    
    // Join room
    socket.emit('phone_join_room', roomCode);
    
    // Show chat view
    lobbyView.style.display = 'none';
    chatView.style.display = 'flex';
}

if (urlRoom) {
    // If opened via QR Code, connect automatically
    connectToRoom(urlRoom);
}

joinBtn.addEventListener('click', () => {
    connectToRoom(pinInput.value.trim());
});

pinInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        connectToRoom(pinInput.value.trim());
    }
});

// History handling
function createMessageElement(message) {
    const div = document.createElement('div');
    div.className = 'message-item phone-message-item';
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    contentDiv.textContent = message.text;
    
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'message-actions';
    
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
            // Fallback for older browsers
            const textArea = document.createElement("textarea");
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
});

// Receive a single message
socket.on('receive_message', (message) => {
    messageList.appendChild(createMessageElement(message));
    // Scroll down when new message arrives
    const historySection = document.getElementById('chatView');
    if(historySection) historySection.scrollTop = historySection.scrollHeight;
});

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Store the last 50 messages in memory for new connections
const messageHistory = [];
const HISTORY_LIMIT = 50;

// Authentication Middleware
io.use((socket, next) => {
    // Uses the Render environment variable if set, otherwise defaults to "testcode" for local testing
    const secretPasscode = process.env.SECRET_PASSCODE || "testcode";

    const clientToken = socket.handshake.auth.token;
    if (clientToken === secretPasscode) {
        return next();
    }
    
    return next(new Error("invalid_passcode"));
});

io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);

    // Send history to newly connected clients
    socket.emit('history', messageHistory);

    // Listen for new messages from the sender
    socket.on('send_message', (data) => {
        const messageObj = {
            id: Date.now().toString(),
            text: data.text,
            timestamp: new Date().toISOString()
        };

        // Add to history
        messageHistory.push(messageObj);
        if (messageHistory.length > HISTORY_LIMIT) {
            messageHistory.shift();
        }

        // Broadcast to all connected clients (including the sender for acknowledgment)
        io.emit('receive_message', messageObj);
    });

    socket.on('clear_messages', () => {
        messageHistory.length = 0; // Clear history array
        io.emit('messages_cleared'); // Notify all clients
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running on port ${PORT}`);
    console.log(`Access on desktop: http://localhost:${PORT}`);
    console.log(`Access on phone: http://<your-local-ip>:${PORT}/phone.html`);
});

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

// Store messages per room in memory
const roomHistories = new Map();
const HISTORY_LIMIT = 50;

io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);

    // Desktop requests to create a room
    socket.on('desktop_create_room', (roomCode) => {
        socket.join(roomCode);
        if (!roomHistories.has(roomCode)) {
            roomHistories.set(roomCode, []);
        }
        console.log(`Desktop ${socket.id} created/joined room ${roomCode}`);
    });

    // Phone requests to join a room
    socket.on('phone_join_room', (roomCode) => {
        socket.join(roomCode);
        
        // Notify desktop that a phone connected
        io.to(roomCode).emit('phone_connected');
        
        // Send existing history to the newly connected phone
        const history = roomHistories.get(roomCode) || [];
        socket.emit('history', history);
        
        console.log(`Phone ${socket.id} joined room ${roomCode}`);
    });

    // Listen for new messages
    socket.on('send_message', (data) => {
        const { roomCode, text } = data;
        const messageObj = {
            id: Date.now().toString(),
            text: text,
            timestamp: new Date().toISOString()
        };

        // Add to history
        if (!roomHistories.has(roomCode)) {
            roomHistories.set(roomCode, []);
        }
        const history = roomHistories.get(roomCode);
        history.push(messageObj);
        
        if (history.length > HISTORY_LIMIT) {
            history.shift();
        }

        // Broadcast to all connected clients in the room (including sender)
        io.to(roomCode).emit('receive_message', messageObj);
    });

    socket.on('disconnecting', () => {
        // When a user disconnects, if the room becomes empty, we could clear it.
        // For simplicity, we let the Map grow or we can clean up empty rooms.
        for (const room of socket.rooms) {
            if (room !== socket.id) {
                const clients = io.sockets.adapter.rooms.get(room);
                if (clients && clients.size <= 1) { // 1 because this socket hasn't left yet
                    // Room is now empty, delete history to save memory
                    roomHistories.delete(room);
                    console.log(`Room ${room} empty, history deleted.`);
                }
            }
        }
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running on port ${PORT}`);
});

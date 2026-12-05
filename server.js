const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir);
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        // Replace spaces with underscores and remove problematic characters
        const safeName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
        cb(null, uniqueSuffix + '-' + safeName);
    }
});
const upload = multer({ storage: storage });

const app = express();
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
});

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const getSecretPasscode = () => process.env.SECRET_PASSCODE || "testcode";

// Express Authentication Middleware
const expressAuth = (req, res, next) => {
    const token = req.headers.authorization || req.query.token;
    if (token === getSecretPasscode()) {
        return next();
    }
    return res.status(401).json({ error: "Unauthorized" });
};

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// File upload endpoint
app.post('/upload', expressAuth, upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
    }
    res.json({ 
        url: `/uploads/${req.file.filename}`, 
        name: req.file.originalname,
        mimeType: req.file.mimetype 
    });
});

// Serve uploaded files securely
app.use('/uploads', expressAuth, express.static(uploadsDir));

// Store the last 50 messages in memory for new connections
const messageHistory = [];
const HISTORY_LIMIT = 50;

// Authentication Middleware
io.use((socket, next) => {
    const secretPasscode = getSecretPasscode();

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
        const messageObj = data && data.encrypted
            ? {
                id: Date.now().toString(),
                encrypted: true,
                payload: data.payload,
                timestamp: new Date().toISOString()
            }
            : {
                id: Date.now().toString(),
                type: data.type || 'text',
                text: data.text,
                url: data.url,
                name: data.name,
                mimeType: data.mimeType,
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

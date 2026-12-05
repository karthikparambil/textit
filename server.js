const express = require('express');
const http = require('http');
const https = require('https');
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
app.set('trust proxy', 1);

// Enforce HTTPS when behind a TLS-terminating proxy and set HSTS on HTTPS requests
app.use((req, res, next) => {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    if (isHttps) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        return next();
    }
    if (process.env.FORCE_HTTPS === 'true' && req.path !== '/health' && req.headers.host) {
        return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
    }
    next();
});

app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
});

const keyPath = process.env.SSL_KEY_PATH || path.join(__dirname, 'certs', 'key.pem');
const certPath = process.env.SSL_CERT_PATH || path.join(__dirname, 'certs', 'cert.pem');
const hasTlsCerts = fs.existsSync(keyPath) && fs.existsSync(certPath);

const server = hasTlsCerts
    ? https.createServer({
        key: fs.readFileSync(keyPath),
        cert: fs.readFileSync(certPath)
    }, app)
    : http.createServer(app);
const protocol = hasTlsCerts ? 'https' : 'http';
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

// Persist the last 50 messages to disk so history survives server restarts
const dataDir = path.join(__dirname, 'data');
const historyFile = path.join(dataDir, 'history.json');
const HISTORY_LIMIT = 50;

function loadHistory() {
    try {
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }
        if (fs.existsSync(historyFile)) {
            const parsed = JSON.parse(fs.readFileSync(historyFile, 'utf8'));
            if (Array.isArray(parsed)) {
                return parsed.slice(-HISTORY_LIMIT);
            }
        }
    } catch (err) {
        console.error('Failed to load message history:', err.message);
    }
    return [];
}

function saveHistory(history) {
    try {
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }
        const tmpFile = `${historyFile}.tmp`;
        fs.writeFileSync(tmpFile, JSON.stringify(history));
        fs.renameSync(tmpFile, historyFile);
    } catch (err) {
        console.error('Failed to save message history:', err.message);
    }
}

const messageHistory = loadHistory();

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
        const messageObj = {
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
        saveHistory(messageHistory);

        // Broadcast to all connected clients (including the sender for acknowledgment)
        io.emit('receive_message', messageObj);
    });

    socket.on('clear_messages', () => {
        messageHistory.length = 0; // Clear history array
        saveHistory(messageHistory);
        io.emit('messages_cleared'); // Notify all clients
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running on port ${PORT} (${protocol.toUpperCase()})`);
    console.log(`Access on desktop: ${protocol}://localhost:${PORT}`);
    console.log(`Access on phone: ${protocol}://<your-local-ip>:${PORT}/phone.html`);
});

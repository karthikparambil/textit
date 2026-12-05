(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.TextItE2EE = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const textEncoder = new TextEncoder();
    const textDecoder = new TextDecoder();

    // --- Random bytes (works in both secure & non-secure HTTP contexts) ---
    function randomBytes(length) {
        const out = new Uint8Array(length);
        if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.getRandomValues) {
            globalThis.crypto.getRandomValues(out);
            return out;
        }
        // Node.js fallback for tests
        if (typeof require === 'function') {
            return new Uint8Array(require('crypto').randomBytes(length));
        }
        throw new Error('Secure random number generator unavailable');
    }

    // --- Base64 helpers (chunked to avoid call stack limits on large payloads) ---
    function bytesToBase64(bytes) {
        if (typeof Buffer !== 'undefined' && typeof window === 'undefined') {
            return Buffer.from(bytes).toString('base64');
        }
        let binary = '';
        const chunkSize = 0x8000;
        for (let i = 0; i < bytes.length; i += chunkSize) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
        }
        return btoa(binary);
    }

    function base64ToBytes(b64) {
        if (typeof Buffer !== 'undefined' && typeof window === 'undefined') {
            return new Uint8Array(Buffer.from(b64, 'base64'));
        }
        const binary = atob(b64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
    }

    // --- SHA-256 (FIPS 180-4) ---
    const SHA256_K = new Uint32Array([
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ]);

    function rotr(x, n) {
        return (x >>> n) | (x << (32 - n));
    }

    function sha256(data) {
        const msg = data instanceof Uint8Array ? data : new Uint8Array(data);
        const bitLen = msg.length * 8;
        const paddedLen = Math.ceil((msg.length + 9) / 64) * 64;
        const padded = new Uint8Array(paddedLen);
        padded.set(msg);
        padded[msg.length] = 0x80;

        const view = new DataView(padded.buffer);
        view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
        view.setUint32(paddedLen - 4, bitLen >>> 0, false);

        let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
        let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
        const w = new Uint32Array(64);

        for (let offset = 0; offset < paddedLen; offset += 64) {
            for (let i = 0; i < 16; i++) {
                w[i] = view.getUint32(offset + i * 4, false);
            }
            for (let i = 16; i < 64; i++) {
                const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
                const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
                w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
            }

            let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
            for (let i = 0; i < 64; i++) {
                const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
                const ch = (e & f) ^ ((~e) & g);
                const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
                const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
                const maj = (a & b) ^ (a & c) ^ (b & c);
                const temp2 = (S0 + maj) >>> 0;

                h = g; g = f; f = e; e = (d + temp1) >>> 0;
                d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
            }

            h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
            h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
        }

        const out = new Uint8Array(32);
        const outView = new DataView(out.buffer);
        outView.setUint32(0, h0, false); outView.setUint32(4, h1, false);
        outView.setUint32(8, h2, false); outView.setUint32(12, h3, false);
        outView.setUint32(16, h4, false); outView.setUint32(20, h5, false);
        outView.setUint32(24, h6, false); outView.setUint32(28, h7, false);
        return out;
    }

    function hmacSha256(key, message) {
        const k = key.length > 64 ? sha256(key) : key;
        const iPad = new Uint8Array(64 + message.length);
        const oPad = new Uint8Array(64 + 32);
        iPad.fill(0x36, 0, 64);
        oPad.fill(0x5c, 0, 64);
        for (let i = 0; i < k.length; i++) {
            iPad[i] ^= k[i];
            oPad[i] ^= k[i];
        }
        iPad.set(message, 64);
        oPad.set(sha256(iPad), 64);
        return sha256(oPad);
    }

    function pbkdf2Sha256(passwordBytes, saltBytes, iterations, keyLen) {
        const dk = new Uint8Array(keyLen);
        const blocks = Math.ceil(keyLen / 32);
        const saltWithIdx = new Uint8Array(saltBytes.length + 4);
        saltWithIdx.set(saltBytes);

        for (let b = 1; b <= blocks; b++) {
            saltWithIdx[saltBytes.length] = (b >>> 24) & 0xff;
            saltWithIdx[saltBytes.length + 1] = (b >>> 16) & 0xff;
            saltWithIdx[saltBytes.length + 2] = (b >>> 8) & 0xff;
            saltWithIdx[saltBytes.length + 3] = b & 0xff;

            let u = hmacSha256(passwordBytes, saltWithIdx);
            const t = new Uint8Array(u);
            for (let i = 1; i < iterations; i++) {
                u = hmacSha256(passwordBytes, u);
                for (let j = 0; j < 32; j++) {
                    t[j] ^= u[j];
                }
            }
            const offset = (b - 1) * 32;
            dk.set(t.subarray(0, Math.min(32, keyLen - offset)), offset);
        }
        return dk;
    }

    // --- ChaCha20 & HChaCha20 (RFC 8439) ---
    function rotl32(v, n) {
        return ((v << n) | (v >>> (32 - n))) >>> 0;
    }

    function quarterRound(s, a, b, c, d) {
        s[a] = (s[a] + s[b]) >>> 0; s[d] = rotl32(s[d] ^ s[a], 16);
        s[c] = (s[c] + s[d]) >>> 0; s[b] = rotl32(s[b] ^ s[c], 12);
        s[a] = (s[a] + s[b]) >>> 0; s[d] = rotl32(s[d] ^ s[a], 8);
        s[c] = (s[c] + s[d]) >>> 0; s[b] = rotl32(s[b] ^ s[c], 7);
    }

    function readU32LE(bytes, offset) {
        return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
    }

    function writeU32LE(bytes, offset, val) {
        bytes[offset] = val & 0xff;
        bytes[offset + 1] = (val >>> 8) & 0xff;
        bytes[offset + 2] = (val >>> 16) & 0xff;
        bytes[offset + 3] = (val >>> 24) & 0xff;
    }

    function chachaInitState(key, counter, nonce12) {
        const state = new Uint32Array(16);
        state[0] = 0x61707865;
        state[1] = 0x3320646e;
        state[2] = 0x79622d32;
        state[3] = 0x6b206574;
        for (let i = 0; i < 8; i++) state[4 + i] = readU32LE(key, i * 4);
        state[12] = counter >>> 0;
        for (let i = 0; i < 3; i++) state[13 + i] = readU32LE(nonce12, i * 4);
        return state;
    }

    function chacha20Block(key, counter, nonce12) {
        const init = chachaInitState(key, counter, nonce12);
        const s = new Uint32Array(init);
        for (let i = 0; i < 10; i++) {
            quarterRound(s, 0, 4, 8, 12);
            quarterRound(s, 1, 5, 9, 13);
            quarterRound(s, 2, 6, 10, 14);
            quarterRound(s, 3, 7, 11, 15);
            quarterRound(s, 0, 5, 10, 15);
            quarterRound(s, 1, 6, 11, 12);
            quarterRound(s, 2, 7, 8, 13);
            quarterRound(s, 3, 4, 9, 14);
        }
        const out = new Uint8Array(64);
        for (let i = 0; i < 16; i++) {
            writeU32LE(out, i * 4, (s[i] + init[i]) >>> 0);
        }
        return out;
    }

    function hchacha20(key, nonce16) {
        const s = new Uint32Array(16);
        s[0] = 0x61707865;
        s[1] = 0x3320646e;
        s[2] = 0x79622d32;
        s[3] = 0x6b206574;
        for (let i = 0; i < 8; i++) s[4 + i] = readU32LE(key, i * 4);
        for (let i = 0; i < 4; i++) s[12 + i] = readU32LE(nonce16, i * 4);

        for (let i = 0; i < 10; i++) {
            quarterRound(s, 0, 4, 8, 12);
            quarterRound(s, 1, 5, 9, 13);
            quarterRound(s, 2, 6, 10, 14);
            quarterRound(s, 3, 7, 11, 15);
            quarterRound(s, 0, 5, 10, 15);
            quarterRound(s, 1, 6, 11, 12);
            quarterRound(s, 2, 7, 8, 13);
            quarterRound(s, 3, 4, 9, 14);
        }

        const out = new Uint8Array(32);
        for (let i = 0; i < 4; i++) writeU32LE(out, i * 4, s[i]);
        for (let i = 0; i < 4; i++) writeU32LE(out, 16 + i * 4, s[12 + i]);
        return out;
    }

    function chacha20Xor(key, counter, nonce12, input) {
        const out = new Uint8Array(input.length);
        for (let offset = 0; offset < input.length; offset += 64) {
            const block = chacha20Block(key, counter + (offset / 64), nonce12);
            const len = Math.min(64, input.length - offset);
            for (let i = 0; i < len; i++) {
                out[offset + i] = input[offset + i] ^ block[i];
            }
        }
        return out;
    }

    // --- Poly1305 (RFC 8439 using BigInt for exact mod 2^130-5) ---
    const POLY1305_P = (1n << 130n) - 5n;
    const POLY1305_R_CLAMP = 0x0ffffffc0ffffffc0ffffffc0fffffffn;

    function leBytesToBigInt(bytes) {
        let res = 0n;
        for (let i = bytes.length - 1; i >= 0; i--) {
            res = (res << 8n) | BigInt(bytes[i]);
        }
        return res;
    }

    function poly1305Tag(oneTimeKey32, data) {
        const r = leBytesToBigInt(oneTimeKey32.subarray(0, 16)) & POLY1305_R_CLAMP;
        const s = leBytesToBigInt(oneTimeKey32.subarray(16, 32));
        let acc = 0n;

        for (let offset = 0; offset < data.length; offset += 16) {
            const chunk = data.subarray(offset, Math.min(offset + 16, data.length));
            const n = leBytesToBigInt(chunk) | (1n << BigInt(chunk.length * 8));
            acc = ((acc + n) * r) % POLY1305_P;
        }

        const tagInt = (acc + s) & ((1n << 128n) - 1n);
        const tag = new Uint8Array(16);
        let tmp = tagInt;
        for (let i = 0; i < 16; i++) {
            tag[i] = Number(tmp & 0xffn);
            tmp >>= 8n;
        }
        return tag;
    }

    function pad16Len(len) {
        const rem = len % 16;
        return rem === 0 ? 0 : 16 - rem;
    }

    function poly1305AeadMacData(aad, ciphertext) {
        const aadPad = pad16Len(aad.length);
        const ctPad = pad16Len(ciphertext.length);
        const macData = new Uint8Array(aad.length + aadPad + ciphertext.length + ctPad + 16);
        let pos = 0;
        macData.set(aad, pos);
        pos += aad.length + aadPad;
        macData.set(ciphertext, pos);
        pos += ciphertext.length + ctPad;
        const view = new DataView(macData.buffer);
        view.setUint32(pos, aad.length >>> 0, true);
        view.setUint32(pos + 4, Math.floor(aad.length / 0x100000000), true);
        view.setUint32(pos + 8, ciphertext.length >>> 0, true);
        view.setUint32(pos + 12, Math.floor(ciphertext.length / 0x100000000), true);
        return macData;
    }

    function constantTimeEqual(a, b) {
        if (a.length !== b.length) return false;
        let diff = 0;
        for (let i = 0; i < a.length; i++) {
            diff |= a[i] ^ b[i];
        }
        return diff === 0;
    }

    // --- XChaCha20-Poly1305 ---
    const NONCE_LEN = 24;
    const TAG_LEN = 16;
    const EMPTY_AAD = new Uint8Array(0);

    function deriveSubkeyAndNonce(key, nonce24) {
        const subkey = hchacha20(key, nonce24.subarray(0, 16));
        const subnonce = new Uint8Array(12);
        subnonce.set(nonce24.subarray(16, 24), 4);
        return { subkey, subnonce };
    }

    function encryptBytes(key, plaintext) {
        if (!(key instanceof Uint8Array) || key.length !== 32) {
            throw new Error('Encryption key must be a 32-byte Uint8Array');
        }
        const pt = plaintext instanceof Uint8Array ? plaintext : new Uint8Array(plaintext);
        const nonce = randomBytes(NONCE_LEN);
        const { subkey, subnonce } = deriveSubkeyAndNonce(key, nonce);

        const polyKey = chacha20Block(subkey, 0, subnonce).subarray(0, 32);
        const ciphertext = chacha20Xor(subkey, 1, subnonce, pt);
        const tag = poly1305Tag(polyKey, poly1305AeadMacData(EMPTY_AAD, ciphertext));

        const sealed = new Uint8Array(NONCE_LEN + ciphertext.length + TAG_LEN);
        sealed.set(nonce, 0);
        sealed.set(ciphertext, NONCE_LEN);
        sealed.set(tag, NONCE_LEN + ciphertext.length);
        return sealed;
    }

    function decryptBytes(key, sealed) {
        if (!(key instanceof Uint8Array) || key.length !== 32) {
            throw new Error('Encryption key must be a 32-byte Uint8Array');
        }
        const data = sealed instanceof Uint8Array ? sealed : new Uint8Array(sealed);
        if (data.length < NONCE_LEN + TAG_LEN) {
            throw new Error('Invalid encrypted payload');
        }

        const nonce = data.subarray(0, NONCE_LEN);
        const ciphertext = data.subarray(NONCE_LEN, data.length - TAG_LEN);
        const tag = data.subarray(data.length - TAG_LEN);

        const { subkey, subnonce } = deriveSubkeyAndNonce(key, nonce);
        const polyKey = chacha20Block(subkey, 0, subnonce).subarray(0, 32);
        const expectedTag = poly1305Tag(polyKey, poly1305AeadMacData(EMPTY_AAD, ciphertext));

        if (!constantTimeEqual(tag, expectedTag)) {
            throw new Error('Decryption failed: invalid key or corrupted data');
        }
        return chacha20Xor(subkey, 1, subnonce, ciphertext);
    }

    // --- Public API ---
    const KDF_SALT = textEncoder.encode('textit-e2ee-v1');
    const KDF_ITERATIONS = 10000;

    function deriveKey(passphrase) {
        if (!passphrase || typeof passphrase !== 'string') {
            throw new Error('Encryption key is required');
        }
        return pbkdf2Sha256(textEncoder.encode(passphrase), KDF_SALT, KDF_ITERATIONS, 32);
    }

    function encryptJSON(key, obj) {
        const pt = textEncoder.encode(JSON.stringify(obj));
        return bytesToBase64(encryptBytes(key, pt));
    }

    function decryptJSON(key, base64Str) {
        const sealed = base64ToBytes(base64Str);
        const pt = decryptBytes(key, sealed);
        return JSON.parse(textDecoder.decode(pt));
    }

    return {
        deriveKey,
        encryptBytes,
        decryptBytes,
        encryptJSON,
        decryptJSON
    };
}));

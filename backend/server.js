console.log("🚀 SERVER STARTING FROM:", __dirname);
/**
* WebSocket Server for Voice Chatbot with Gemini Live API
* Enhanced with Session Memory and Continuous Vision
*/

const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const { config, validateConfig, checkWakeWord } = require('./config');
const { GeminiLiveSession } = require('./gemini-live-handler');
const espHandler = require("./esp8266-handler");
const { analyzeImageForClassification, analyzeImageForDescription } = require('./vision-handler');
const { textToSpeechBase64 } = require('./tts-edge-handler');
const { sessionManager, SessionMemory } = require('./session-memory');

const { validateAuthConfig } = require('./auth');

try {
    validateConfig();
} catch (error) {
    console.error('✗ Configuration error:', error.message);
    process.exit(1);
}

const app = express();
const server = http.createServer(app);

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, '../frontend')));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        model: config.geminiLive.model,
        api: 'gemini-live-api'
    });
});

app.post('/api/tts', async (req, res) => {
    try {
        const { text } = req.body;
        if (!text) {
            return res.status(400).json({ error: 'النص مطلوب' });
        }

        const audioBase64 = await textToSpeechBase64(text, 'ar-EG-SalmaNeural');
        res.json({ audio: audioBase64 });
    } catch (error) {
        console.error('TTS error:', error);
        res.status(500).json({ error: 'فشل في توليد الصوت' });
    }
});

app.post('/api/vision/analyze', async (req, res) => {
    try {
        const { image } = req.body;
        if (!image) {
            return res.status(400).json({ error: 'الصورة مطلوبة' });
        }

        const result = await analyzeImageForClassification(image);
        res.json(result);
    } catch (error) {
        console.error('Vision error:', error);
        res.status(500).json({ error: 'فشل في تحليل الصورة' });
    }
});

app.post('/api/vision/describe', async (req, res) => {
    try {
        const { image } = req.body;
        if (!image) {
            return res.status(400).json({ error: 'الصورة مطلوبة' });
        }

        const result = await analyzeImageForDescription(image);
        res.json(result);
    } catch (error) {
        console.error('Vision description error:', error);
        res.status(500).json({ error: 'فشل في وصف الصورة' });
    }
});

app.get('/api/session/:sessionId', (req, res) => {
    const session = sessionManager.getSession(req.params.sessionId);
    if (session) {
        res.json(session.exportState());
    } else {
        res.status(404).json({ error: 'Session not found' });
    }
});

app.post('/api/reload-prompt', (req, res) => {
    sessionManager.reloadSystemPrompt();
    res.json({ success: true, message: 'System prompt reloaded' });
});

async function initGeminiSession(session) {
    if (session.gemini) {
        if (session.gemini.disconnect) session.gemini.disconnect();
    }

    const modelResource = `projects/${config.googleCloudProjectId}/locations/${config.googleCloudRegion}/publishers/google/models/${config.geminiLive.model}`;

    const memory = sessionManager.getOrCreateSession(session.id);
    const fullPrompt = sessionManager.buildFullPrompt(session.id);

    console.log(`📝 [SERVER] Using full prompt with context for session ${session.id}`);

    const geminiSession = new GeminiLiveSession({
        model: modelResource,
        voiceName: config.geminiLive.voiceName,
        languageCode: config.geminiLive.languageCode,
        systemPrompt: fullPrompt,
        region: config.googleCloud?.region || 'us-central1'
    });

    geminiSession.onSetupComplete = () => {
        const msg = `✓ [SERVER] Gemini Live session ready for ${session.id}`;
        console.log(msg);
        sendMessage(session.ws, 'status', {
            status: 'ready',
            message: 'تم الاتصال بـ Gemini Live بنجاح'
        });
        
        sendMessage(session.ws, 'session_ready', {
            sessionId: session.id
        });
    };

    geminiSession.onAudioResponse = (audioData) => {
        if (session.ws && session.ws.readyState === WebSocket.OPEN) {
            session.ws.send(audioData);
        }
    };

    geminiSession.onTranscript = (text) => {
        console.log(`📝 [SERVER] Gemini Transcript: "${text}"`);
        
        const memory = sessionManager.getSession(session.id);
        if (memory) {
            memory.addMessage('assistant', text);
            memory.incrementQuestionCount();
            
            const nameMatch = text.match(/اسمك?\s*(\S+)/i) || text.match(/اسمي?\s*(\S+)/i);
            if (nameMatch && !memory.getUserName()) {
                memory.setUserName(nameMatch[1]);
                memory.setHasAskedForName(true);
            }
        }

        if (text && espHandler.detectGreeting(text)) {
            console.log('🎉 [ESP8266] تم اكتشاف كلمة تحية من Gemini Transcript!');
            espHandler.sendHelloToESP();
        }
    };

    geminiSession.onError = (error) => {
        const errorMsg = `❌ [SERVER] Gemini Live error for ${session.id}: ${error.message}`;
        console.error(errorMsg);
        sendMessage(session.ws, 'error', {
            message: 'خطأ في Gemini Live API: ' + error.message
        });
    };

    geminiSession.onClose = (code, reason) => {
        const msg = `✗ [SERVER] Gemini Live session closed for ${session.id}. Code: ${code}`;
        console.log(msg);
        sendMessage(session.ws, 'status', {
            status: 'disconnected',
            message: 'انقطع الاتصال بـ Gemini Live'
        });
    };

    await geminiSession.connect();

    session.gemini = geminiSession;
}

const sessions = new Map();

function createSession(ws) {
    const sessionId = Date.now().toString(36) + Math.random().toString(36).substr(2);

    const session = {
        id: sessionId,
        ws,
        status: 'ready',
        geminiSession: null,
        transcriptBuffer: '',
        isListening: false,
        persona: 'adult'
    };

    sessions.set(sessionId, session);
    console.log(`✓ Session created: ${sessionId}`);

    return session;
}

function removeSession(sessionId) {
    const session = sessions.get(sessionId);
    if (session) {
        if (session.geminiSession) {
            session.geminiSession.disconnect();
        }
        sessions.delete(sessionId);
        sessionManager.removeSession(sessionId);
        console.log(`✓ Session removed: ${sessionId}`);
    }
}

function sendMessage(ws, type, data = {}) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type, ...data }));
    }
}

async function processVisionAndContext(session, imageData) {
    try {
        console.log(`🔍 [VISION] Processing image for session ${session.id}`);
        
        const classificationResult = await analyzeImageForClassification(imageData);
        const descriptionResult = await analyzeImageForDescription(imageData);
        
        const memory = sessionManager.getSession(session.id);
        if (memory) {
            memory.setUserAgeGroup(classificationResult.persona || 'adult');
            memory.setVisionDescription(descriptionResult.description || 'شخص');
            
            const contextMessage = `[الوضع البصري الآن: ${descriptionResult.description}]`;
            
            if (session.gemini && session.gemini.sendText) {
                session.gemini.sendText(contextMessage);
            }
            
            console.log(`✓ [VISION] Context sent: ${descriptionResult.description}`);
        }
        
        return {
            persona: classificationResult.persona,
            description: descriptionResult.description
        };
    } catch (error) {
        console.error('[VISION] Error processing image:', error);
        return null;
    }
}

// ESP8266 Test Endpoints
app.post('/api/test-esp', async (req, res) => {
    try {
        const isConnected = await espHandler.pingESP();
        res.json({
            success: isConnected,
            message: isConnected ? 'ESP8266 متصل وجاهز' : 'ESP8266 غير متاح',
            ip: espHandler.ESP8266_IP,
            port: espHandler.ESP8266_PORT
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'خطأ في اختبار الاتصال',
            error: error.message
        });
    }
});

app.get('/api/esp-info', (req, res) => {
    res.json({
        ip: espHandler.ESP8266_IP,
        port: espHandler.ESP8266_PORT,
        hello_url: `http://${espHandler.ESP8266_IP}:${espHandler.ESP8266_PORT}/hello`,
        ping_url: `http://${espHandler.ESP8266_IP}:${espHandler.ESP8266_PORT}/ping`
    });
});

// Server Startup
const DEFAULT_PORT = config.port;
let currentPort = DEFAULT_PORT;
let wssInstance = null;
let activeServerInstance = null;

function startServer(port) {
    if (activeServerInstance) {
        activeServerInstance.close();
    }

    const serverInstance = server.listen(port);
    activeServerInstance = serverInstance;

    serverInstance.on('listening', () => {
        currentPort = port;

        if (wssInstance) {
            wssInstance.close();
        }

        wssInstance = new WebSocket.Server({ server: serverInstance });

        wssInstance.on('connection', async (ws) => {
            console.log('✓ New client connected');

            const session = createSession(ws);

            session.ws.on('message', async (message, isBinary) => {
                try {
                    if (isBinary) {
                        if (session.gemini && session.gemini.sendAudio) {
                            session.gemini.sendAudio(message);
                        }
                    } else {
                        const msgStr = message.toString();
                        try {
                            const msg = JSON.parse(msgStr);

                            if (msg.realtime_input && msg.realtime_input.media_chunks) {
                                for (const chunk of msg.realtime_input.media_chunks) {
                                    if (chunk.data && session.gemini && session.gemini.sendAudio) {
                                        const audioBuffer = Buffer.from(chunk.data, 'base64');
                                        session.gemini.sendAudio(audioBuffer);
                                    }
                                }
                            } else if (msg.client_content && msg.client_content.turns) {
                                const text = msg.client_content.turns[0].parts[0].text;

                                if (text && session.gemini && session.gemini.sendText) {
                                    console.log(`🚀 [GEMINI] Sending text: "${text}"`);
                                    session.gemini.sendText(text);
                                    
                                    const memory = sessionManager.getSession(session.id);
                                    if (memory) {
                                        memory.addMessage('user', text);
                                    }
                                }
                            } else if (msg.type === 'vision_update') {
                                console.log('📷 [VISION] Received vision update from client');
                                
                                if (msg.image) {
                                    const result = await processVisionAndContext(session, msg.image);
                                    
                                    if (result) {
                                        sendMessage(ws, 'vision_processed', {
                                            persona: result.persona,
                                            description: result.description
                                        });
                                    }
                                }
                            } else if (msg.type === 'stop_listening') {
                                console.log("🛑 [SERVER] Stop listening received.");
                                if (session.gemini && session.gemini.sendEndTurn) {
                                    session.gemini.sendEndTurn();
                                }
                            } else if (msg.type === 'transcript') {
                                const transcript = msg.text;
                                const isFinal = msg.isFinal;

                                if (isFinal && transcript) {
                                    if (espHandler.detectGreeting(transcript)) {
                                        espHandler.sendHelloToESP();
                                    }

                                    if (session.gemini && session.gemini.sendText) {
                                        session.gemini.sendText(transcript);
                                        
                                        const memory = sessionManager.getSession(session.id);
                                        if (memory) {
                                            memory.addMessage('user', transcript);
                                        }
                                    }
                                }
                            } else if (msg.type === 'start_listening') {
                                console.log("▶️ [SERVER] Start listening received.");
                            } else if (msg.type === 'set_persona') {
                                console.log(`👤 [SERVER] Setting persona to: ${msg.persona}`);
                                session.persona = msg.persona || 'adult';
                                
                                const memory = sessionManager.getSession(session.id);
                                if (memory) {
                                    memory.setUserAgeGroup(session.persona);
                                }

                                if (session.gemini) {
                                    session.gemini.disconnect();
                                }

                                initGeminiSession(session).catch(err => {
                                    console.error('Failed to reinit session with new persona:', err);
                                });
                            } else if (msg.type === 'greeting_trigger') {
                                if (msg.action === 'hello') {
                                    espHandler.sendHelloToESP();
                                }
                            } else {
                                console.log("⚠️ [SERVER] Unknown message format:", msg);
                            }
                        } catch (e) {
                            console.log(`📩 [SERVER] Received non-JSON message: "${msgStr}"`);
                        }
                    }
                } catch (error) {
                    console.error('❌ [SERVER] Error handling message:', error);
                }
            });

            sendMessage(ws, 'status', {
                status: 'connecting',
                message: 'جاري الاتصال بـ Gemini Live API...'
            });

            try {
                await initGeminiSession(session);
            } catch (error) {
                const errorMsg = `✗ [SERVER] Failed to initialize session: ${error.message}`;
                console.error(errorMsg);
                sendMessage(ws, 'error', {
                    message: 'فشل الاتصال: ' + error.message
                });
                return;
            }

            ws.on('close', () => {
                console.log('✗ Client disconnected');
                removeSession(session.id);
            });

            ws.on('error', (error) => {
                console.error('❌ [SERVER] WebSocket error:', error);
            });
        });

        console.log('='.repeat(60));
        console.log('🤖 Voice Chatbot Server Started (Gemini Live API)');
        console.log('='.repeat(60));
        console.log(`📡 Server running at: http://localhost:${port}`);
        console.log(`🔌 WebSocket endpoint: ws://localhost:${port}`);
        console.log(`🧠 Model: ${config.geminiLive.model}`);
        console.log(`🎤 Voice: ${config.geminiLive.voiceName}`);
        console.log(`📝 System Prompt: Loaded from system_prompt.md`);
        console.log(`💾 Session Memory: Enabled`);
        console.log('='.repeat(60));
    });

    serverInstance.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
            const nextPort = parseInt(port) + 1;
            console.log(`⚠️ المنفذ ${port} مستخدم، جاري المحاولة على المنفذ ${nextPort}...`);
            currentPort = nextPort;

            if (currentPort > DEFAULT_PORT + 10) {
                console.error('❌ فشل العثور على منفذ متاح!');
                process.exit(1);
            }

            startServer(currentPort);
        } else {
            console.error('❌ خطأ في الخادم:', err);
            process.exit(1);
        }
    });

    return serverInstance;
}

startServer(DEFAULT_PORT);

process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down server...');

    for (const [sessionId, session] of sessions.entries()) {
        if (session.geminiSession) {
            session.geminiSession.disconnect();
        }
    }

    server.close(() => {
        console.log('✓ Server closed');
        process.exit(0);
    });
});

module.exports = { app, server };

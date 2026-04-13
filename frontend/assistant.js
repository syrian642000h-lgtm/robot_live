let ws = null;
let audioStreamer = null;
let audioPlayer = null;
let isConnected = false;
let isListening = false;
let userPersona = null;
let assistantTextBuffer = '';
let cameraStream = null;
let sessionId = null;
let isWaitingForBot = false;
let lastVisionTime = 0;
const VISION_INTERVAL = 3000;

const WS_URL = `ws://${window.location.host}`;

const loadingScreen = document.getElementById('loading-screen');
const loadingTitle = document.getElementById('loading-title');
const loadingMessage = document.getElementById('loading-message');
const chatSection = document.getElementById('chat-section');
const cameraLive = document.getElementById('camera-live');
const cameraStatus = document.getElementById('camera-status');

const recordButton = document.getElementById('recordButton');
const statusIndicator = document.getElementById('statusIndicator');
const statusText = document.getElementById('statusText');
const statusMessage = document.getElementById('statusMessage');
const transcript = document.getElementById('transcript');
const connectionStatus = document.getElementById('connectionStatus');
const assistantTextDisplay = document.getElementById('assistantTextDisplay');
const voiceIndicator = document.getElementById('voice-indicator');

function updateLoadingUI(title, message) {
    if (loadingTitle) loadingTitle.textContent = title;
    if (loadingMessage) loadingMessage.textContent = message;
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast ${type}`;
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 3000);
}

async function startCamera() {
    try {
        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: 640, height: 480 },
            audio: false
        });
        
        cameraLive.srcObject = cameraStream;
        cameraLive.style.transform = 'scaleX(-1)';
        
        console.log('✓ Camera started for live preview');
        return true;
    } catch (error) {
        console.error('Camera error:', error);
        showToast('⚠️ فشل تشغيل الكاميرا', 'error');
        return false;
    }
}

function captureFrame() {
    if (!cameraLive || !cameraLive.videoWidth) {
        return null;
    }
    
    const canvas = document.createElement('canvas');
    canvas.width = cameraLive.videoWidth;
    canvas.height = cameraLive.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(cameraLive, 0, 0);
    
    return canvas.toDataURL('image/jpeg', 0.7);
}

async function sendVisionUpdate() {
    const now = Date.now();
    if (now - lastVisionTime < VISION_INTERVAL) {
        return;
    }
    
    if (!ws || ws.readyState !== WebSocket.OPEN) {
        return;
    }
    
    const imageData = captureFrame();
    if (!imageData) {
        return;
    }
    
    lastVisionTime = now;
    
    ws.send(JSON.stringify({
        type: 'vision_update',
        image: imageData
    }));
    
    console.log('📷 [VISION] Sent vision update');
}

async function autoStartFlow() {
    try {
        updateLoadingUI('جاري تهيئة الكاميرا...', 'يرجى السماح بالوصول');
        
        const cameraReady = await startCamera();
        if (!cameraReady) {
            userPersona = 'adult';
        }
        
        updateLoadingUI('جاري الاتصال بالمساعد...', 'لحظات فقط');
        
        await initWebSocket();
        
    } catch (error) {
        console.error('[AUTO] Flow error:', error);
        userPersona = 'adult';
        
        try {
            await initWebSocket();
        } catch (wsError) {
            showToast('❌ فشل الاتصال. يرجى تحديث الصفحة.', 'error');
            updateLoadingUI('فشل الاتصال', 'يرجى تحديث الصفحة');
        }
    }
}

function initWebSocket() {
    return new Promise((resolve, reject) => {
        ws = new WebSocket(WS_URL);
        ws.binaryType = 'arraybuffer';
        
        const timeout = setTimeout(() => {
            reject(new Error('Connection timeout'));
        }, 15000);
        
        ws.onopen = async () => {
            clearTimeout(timeout);
            console.log('✓ WebSocket connected');
            isConnected = true;
            updateConnectionStatus('connected');
            
            try {
                if (!audioStreamer || !audioPlayer) {
                    await initAudio();
                }
            } catch (error) {
                console.error('Audio init error:', error);
            }
            
            loadingScreen.classList.add('hidden');
            chatSection.classList.remove('hidden');
            
            showToast('✅ جاهز للمحادثة!', 'success');
            
            setTimeout(async () => {
                await sendVisionUpdate();
            }, 1000);
            
            resolve();
        };
        
        ws.onmessage = (event) => handleWebSocketMessage(event);
        
        ws.onerror = (error) => {
            clearTimeout(timeout);
            console.error('WebSocket error:', error);
            reject(error);
        };
        
        ws.onclose = () => {
            isConnected = false;
            updateConnectionStatus('disconnected');
        };
    });
}

function handleWebSocketMessage(event) {
    if (event.data instanceof ArrayBuffer) {
        if (audioPlayer && audioPlayer.isInitialized) {
            audioPlayer.addToQueue(event.data);
            isWaitingForBot = false;
            cameraStatus.textContent = '📷 كاميرا نشطة';
        }
        return;
    }
    
    const data = JSON.parse(event.data);
    
    switch (data.type) {
        case 'status':
            updateStatus(data.status, data.message);
            break;
        case 'session_ready':
            sessionId = data.sessionId;
            console.log(`✓ Session ID: ${sessionId}`);
            break;
        case 'vision_processed':
            console.log('✓ Vision processed:', data.description);
            if (cameraStatus) {
                cameraStatus.textContent = `✅ ${data.description}`;
            }
            break;
        case 'transcript':
        case 'text_result':
            handleTranscript(data);
            break;
        case 'error':
            showToast(data.message, 'error');
            break;
    }
}

function handleTranscript(data) {
    const { text } = data;
    assistantTextBuffer += text;
    if (assistantTextDisplay) {
        assistantTextDisplay.textContent = assistantTextBuffer;
    }
}

function updateStatus(status, message) {
    if (statusIndicator) statusIndicator.className = `status-indicator ${status}`;
    if (statusText) statusText.textContent = status;
    if (statusMessage) statusMessage.textContent = message;
    
    if (status === 'listening') {
        isWaitingForBot = true;
        cameraStatus.textContent = '🎤 جاري الاستماع...';
    }
}

function updateConnectionStatus(status) {
    if (connectionStatus) {
        connectionStatus.className = `connection-status ${status}`;
        connectionStatus.querySelector('.connection-text').textContent =
            status === 'connected' ? 'متصل' : 'غير متصل';
    }
}

async function initAudio() {
    try {
        audioPlayer = new AudioPlayer();
        await audioPlayer.initialize();
        
        audioStreamer = new AudioStreamer(ws);
        
        audioStreamer.onVolume = (volume) => {
            if (volume > 0.1 && audioPlayer && audioPlayer.isPlaying) {
                audioPlayer.flush();
                assistantTextBuffer = '';
            }
        };
        
        await audioStreamer.initialize();
        
        if (typeof SpeechTranscript !== 'undefined') {
            window.speechTranscript = new SpeechTranscript(ws);
        }
    } catch (error) {
        console.error('Audio init failed:', error);
        throw error;
    }
}

async function toggleRecording() {
    if (!isConnected) {
        showToast('⚠️ غير متصل بالسيرفر', 'error');
        return;
    }
    
    try {
        if (!audioStreamer || !audioPlayer) {
            await initAudio();
        }
        
        if (isListening) {
            audioStreamer.stop();
            isListening = false;
            
            if (window.speechTranscript) {
                window.speechTranscript.stop();
            }
            
            if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'stop_listening' }));
            }
            
            updateStatus('ready', 'جاهز للاستماع');
            recordButton.classList.remove('recording');
            recordButton.querySelector('.text').textContent = 'اضغط للتحدث';
            
            setTimeout(async () => {
                await sendVisionUpdate();
            }, 1500);
        } else {
            await sendVisionUpdate();
            
            await audioStreamer.start();
            isListening = true;
            
            if (window.speechTranscript) {
                window.speechTranscript.start();
            }
            
            if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'start_listening' }));
            }
            
            updateStatus('listening', 'جاري الاستماع...');
            recordButton.classList.add('recording');
            recordButton.querySelector('.text').textContent = 'جاري الاستماع...';
        }
    } catch (error) {
        console.error('Toggle recording error:', error);
        showToast('❌ فشل بدء التسجيل', 'error');
    }
}

function checkBrowserSupport() {
    const unsupported = [];
    if (!window.WebSocket) unsupported.push('WebSocket');
    if (!window.AudioContext && !window.webkitAudioContext) unsupported.push('Web Audio API');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) unsupported.push('MediaDevices API');
    
    if (unsupported.length > 0) {
        showToast(`المتصفح لا يدعم: ${unsupported.join(', ')}`, 'error');
        return false;
    }
    return true;
}

recordButton.addEventListener('click', toggleRecording);

document.addEventListener('DOMContentLoaded', () => {
    if (!checkBrowserSupport()) return;
    
    autoStartFlow();
});

window.addEventListener('beforeunload', () => {
    if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
    }
});

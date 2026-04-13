/**
 * Speech Transcript Helper
 * Uses Web Speech API to capture user's spoken text
 * Sends transcript to backend for greeting detection
 */

class SpeechTranscript {
    constructor(websocket) {
        this.ws = websocket;
        this.recognition = null;
        this.isListening = false;
        this.onResult = null;
        this.onInterim = null;
        
        this.initialize();
    }
    
    /**
     * Initialize Web Speech API
     */
    initialize() {
        // Check browser support
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        
        if (!SpeechRecognition) {
            console.error('❌ [TRANSCRIPT] Web Speech API not supported');
            return;
        }
        
        // Create recognition instance
        this.recognition = new SpeechRecognition();
        this.recognition.continuous = true;
        this.recognition.interimResults = true;
        this.recognition.lang = 'ar-SA'; // Arabic
        
        // Set up event handlers
        this.recognition.onresult = (event) => this.handleResult(event);
        this.recognition.onerror = (event) => this.handleError(event);
        this.recognition.onend = () => this.handleEnd();
        
        console.log('✓ [TRANSCRIPT] Web Speech API initialized');
    }
    
    /**
     * Start listening
     */
    start() {
        if (!this.recognition) {
            console.error('❌ [TRANSCRIPT] Recognition not initialized');
            return;
        }
        
        if (this.isListening) {
            console.warn('⚠️ [TRANSCRIPT] Already listening');
            return;
        }
        
        try {
            this.recognition.start();
            this.isListening = true;
            console.log('🎤 [TRANSCRIPT] Started listening for speech');
        } catch (error) {
            console.error('❌ [TRANSCRIPT] Failed to start:', error);
        }
    }
    
    /**
     * Stop listening
     */
    stop() {
        if (!this.recognition || !this.isListening) {
            return;
        }
        
        try {
            this.recognition.stop();
            this.isListening = false;
            console.log('🔇 [TRANSCRIPT] Stopped listening');
        } catch (error) {
            console.error('❌ [TRANSCRIPT] Failed to stop:', error);
        }
    }
    
    /**
     * Handle speech recognition results
     * @param {SpeechRecognitionEvent} event
     */
    handleResult(event) {
        console.log('🎤 [SPEECH] onresult fired');
        
        let interimTranscript = '';
        let finalTranscript = '';
        
        for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            const isFinal = event.results[i].isFinal;
            
            console.log(`📝 [SPEECH] Result ${i} - isFinal: ${isFinal}, text: "${transcript}"`);
            
            if (isFinal) {
                finalTranscript += transcript;
            } else {
                interimTranscript += transcript;
            }
        }
        
        // Send final transcript to backend
        if (finalTranscript) {
            console.log(`📝 [SPEECH] Final transcript detected: "${finalTranscript}"`);
            this.sendTranscript(finalTranscript, true);
            
            if (this.onResult) {
                this.onResult(finalTranscript);
            }
        }
        
        // Send interim transcript for display
        if (interimTranscript) {
            console.log(`📝 [SPEECH] Interim transcript detected: "${interimTranscript}"`);
            this.sendTranscript(interimTranscript, false);
            
            if (this.onInterim) {
                this.onInterim(interimTranscript);
            }
        }
    }
    
    /**
     * Send transcript to backend via WebSocket
     * @param {string} transcript - The transcribed text
     * @param {boolean} isFinal - Whether this is final or interim
     */
    sendTranscript(transcript, isFinal) {
        const wsState = this.ws ? WebSocket[this.ws.readyState] : 'null';
        console.log(`📨 [TRANSCRIPT] WebSocket state: ${wsState}`);
        
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            console.error('❌ [TRANSCRIPT] WebSocket not ready, cannot send transcript');
            return;
        }
        
        const message = {
            type: 'transcript',
            text: transcript,
            isFinal: isFinal,
            timestamp: Date.now()
        };
        
        console.log(`📨 [TRANSCRIPT] Sending to backend: ${JSON.stringify(message)}`);
        
        this.ws.send(JSON.stringify(message));
        
        console.log('✅ [TRANSCRIPT] Sent successfully');
    }
    
    /**
     * Handle recognition error
     * @param {SpeechRecognitionErrorEvent} event
     */
    handleError(event) {
        console.error(`❌ [TRANSCRIPT] Recognition error: ${event.error}`);
        
        // Auto-restart on certain errors
        if (event.error === 'no-speech' || event.error === 'audio-capture') {
            if (this.isListening) {
                setTimeout(() => {
                    try {
                        this.recognition.start();
                    } catch (e) {
                        // Ignore
                    }
                }, 100);
            }
        }
    }
    
    /**
     * Handle recognition end
     */
    handleEnd() {
        if (this.isListening) {
            // Auto-restart if still supposed to be listening
            try {
                this.recognition.start();
            } catch (e) {
                this.isListening = false;
            }
        }
    }
    
    /**
     * Set language
     * @param {string} lang - Language code (e.g., 'ar-SA', 'en-US')
     */
    setLanguage(lang) {
        if (this.recognition) {
            this.recognition.lang = lang;
            console.log(`🌐 [TRANSCRIPT] Language set to: ${lang}`);
        }
    }
}

// Export for use in app.js
if (typeof module !== 'undefined' && module.exports) {
    module.exports = SpeechTranscript;
}

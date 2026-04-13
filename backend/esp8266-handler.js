/**
 * ESP8266 Handler
 * 
 * هذا الملف يحتوي على الدوال للتواصل مع ESP8266 عبر HTTP
 * 
 * الميزات:
 * - إرسال أمر تشغيل LED (/hello)
 * - اختبار الاتصال (ping)
 * - Fire-and-forget pattern لتجنب تأخير الرد الصوتي
 */

const http = require('http');

/**
 * ESP8266 Configuration
 * 
 * Environment Variables:
 * - ESP8266_IP: ESP8266 IP address (default: '10.230.137.179')
 * - ESP8266_PORT: HTTP port (default: 80)
 * - ESP8266_TIMEOUT_MS: Request timeout in ms (default: 3000)
 * - ESP8266_RETRY_COUNT: Retry attempts (default: 3)
 * - ESP8266_RETRY_DELAY_MS: Delay between retries in ms (default: 1000)
 * - ESP8266_GREETING_COOLDOWN_MS: Cooldown between triggers in ms (default: 2000)
 */

// ========== إعدادات ESP8266 ==========
// يمكن تعديل هذه القيم من خلال متغيرات البيئة في .env
const ESP8266_IP = process.env.ESP8266_IP || '10.230.137.179';
const ESP8266_PORT = process.env.ESP8266_PORT || 80;
const REQUEST_TIMEOUT = parseInt(process.env.ESP8266_TIMEOUT_MS || '3000', 10);
const RETRY_COUNT = parseInt(process.env.ESP8266_RETRY_COUNT || '3', 10);
const RETRY_DELAY_MS = parseInt(process.env.ESP8266_RETRY_DELAY_MS || '1000', 10);
const GREETING_COOLDOWN_MS = parseInt(process.env.ESP8266_GREETING_COOLDOWN_MS || '2000', 10);

// Legacy compatibility
const ESP8266_TIMEOUT_MS = REQUEST_TIMEOUT;
const ESP8266_RETRY_COUNT = RETRY_COUNT;
const ESP8266_RETRY_DELAY_MS = RETRY_DELAY_MS;
const ESP8266_GREETING_COOLDOWN_MS = GREETING_COOLDOWN_MS;

// ========== قائمة كلمات التحية ==========
const GREETING_PATTERNS = [
    'مرحبا', 'مرحباً', 'مرحب',
    'hello', 'hi', 'hey',
    'salut', 'bonjour',
    'hola', 'ciao',
    'أهلا', 'أهلاً', 'أهل',
    'السلام عليكم', 'سلام',
    'صباح الخير', 'مساء الخير',
    'هلا', 'صباح الفل'
];

// ========== إحصائيات ==========
let stats = {
    totalGreetings: 0,
    successfulTriggers: 0,
    failedTriggers: 0,
    lastPing: null,
    lastHello: null,
    lastError: null
};

let lastTriggerTime = 0;

// ========== دوال مساعدة ==========

/**
 * تسوية النص العربي
 * يزيل التشكيل، يحول الحروف المتشابهة، وينظف الفراغات
 * @param {string} text - النص المُراد تسويته
 * @returns {string} - النص بعد التسوية
 */
function normalizeArabic(text) {
    if (!text || typeof text !== 'string') return '';
    
    return text
        // Remove diacritics (تشكيل)
        .replace(/[\u064B-\u065F\u0670]/g, '')
        // Normalize alef variants (أ إ آ -> ا)
        .replace(/[أإآ]/g, 'ا')
        // Normalize yeh variants (ي ى -> ي)
        .replace(/[ى]/g, 'ي')
        // Normalize teh marbuta (ة -> ه)
        .replace(/[ة]/g, 'ه')
        // Remove extra whitespace
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

/**
 * إرسال طلب HTTP إلى ESP8266
 * @param {string} path - المسار (مثلاً '/hello' أو '/ping')
 * @param {number} timeout - Timeout بالمللي ثانية
 * @returns {Promise<{success: boolean, data?: any, error?: string}>}
 */
function sendRequest(path, timeout = REQUEST_TIMEOUT) {
    return new Promise((resolve) => {
        const options = {
            hostname: ESP8266_IP,
            port: ESP8266_PORT,
            path: path,
            method: 'GET',
            timeout: timeout,
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const req = http.request(options, (res) => {
            let data = '';

            res.on('data', (chunk) => {
                data += chunk;
            });

            res.on('end', () => {
                try {
                    const jsonData = JSON.parse(data);
                    if (res.statusCode === 200) {
                        resolve({ success: true, data: jsonData });
                    } else {
                        resolve({ success: false, error: `HTTP ${res.statusCode}` });
                    }
                } catch (e) {
                    resolve({ success: false, error: 'Invalid JSON response' });
                }
            });
        });

        req.on('error', (error) => {
            resolve({ success: false, error: error.message });
        });

        req.on('timeout', () => {
            req.destroy();
            resolve({ success: false, error: 'Request timeout' });
        });

        req.end();
    });
}

// ========== دوال عامة ==========

/**
 * إرسال أمر hello إلى ESP8266 لتشغيل LED مع إعادة المحاولة
 * هذه الدالة تستخدم Fire-and-forget pattern
 * 
 * Fire-and-forget: لا ننتظر الرد لتجنب تأخير الرد الصوتي
 */
async function sendHelloToESP() {
    const url = `http://${ESP8266_IP}:${ESP8266_PORT}/hello`;
    console.log(`📤 [ESP8266] جاري إرسال أمر hello إلى: ${url}`);
    console.log(`⚙️ [ESP8266] إعدادات: Max Retries=${ESP8266_RETRY_COUNT}, Timeout=${ESP8266_TIMEOUT_MS}ms`);
    
    // استخدام try-catch بدون await (fire-and-forget)
    (async () => {
        stats.totalGreetings++;
        let lastError = null;
        
        for (let attempt = 1; attempt <= ESP8266_RETRY_COUNT; attempt++) {
            console.log(`🔄 [ESP8266] Attempt ${attempt}/${ESP8266_RETRY_COUNT} - Sending HTTP GET /hello`);
            
            const result = await sendRequest('/hello');
            
            if (result.success) {
                stats.successfulTriggers++;
                stats.lastHello = new Date().toISOString();
                lastTriggerTime = Date.now();
                console.log(`✅ [ESP8266] SUCCESS on attempt ${attempt}: LED turned on successfully`, result.data);
                return;
            } else {
                lastError = result.error;
                console.error(`❌ [ESP8266] Attempt ${attempt}/${ESP8266_RETRY_COUNT} FAILED:`, result.error);
                
                if (attempt < ESP8266_RETRY_COUNT) {
                    const delay = ESP8266_RETRY_DELAY_MS * Math.pow(2, attempt - 1);
                    console.log(`⏳ [ESP8266] Waiting ${delay}ms before retry (exponential backoff)...`);
                    await new Promise(resolve => setTimeout(resolve, delay));
                }
            }
        }
        
        console.error(`❌ [ESP8266] ALL ATTEMPTS FAILED (${ESP8266_RETRY_COUNT}/${ESP8266_RETRY_COUNT}):`, lastError);
    })().catch(error => {
        console.error('❌ [ESP8266] UNEXPECTED ERROR:', error.message);
    });
}

/**
 * اختبار الاتصال مع ESP8266
 * @returns {Promise<boolean>} - true إذا كان ESP8266 متصل، false خلاف ذلك
 */
async function pingESP() {
    console.log('📡 [ESP8266] جاري اختبار الاتصال...');
    
    const result = await sendRequest('/ping');
    
    if (result.success) {
        console.log('✅ [ESP8266] الاتصال ناجح:', result.data);
        return true;
    } else {
        console.error('❌ [ESP8266] فشل الاتصال:', result.error);
        return false;
    }
}

/**
 * كشف كلمات التحية في النص
 * @param {string} text - النص المُراد فحصه
 * @returns {boolean} - true إذا كان النص يحتوي على كلمة تحية
 */
function detectGreeting(text) {
    if (!text || typeof text !== 'string') {
        console.warn('⚠️ [ESP8266] detectGreeting: نص غير صالح:', text);
        return false;
    }
    
    const originalText = text;
    const normalizedText = normalizeArabic(text);
    
    console.log(`🔍 [ESP8266] Original text: "${originalText}"`);
    console.log(`🔍 [ESP8266] Normalized text: "${normalizedText}"`);
    
    // Check for negation before greeting (لا للتحية, لا مرحبا, etc.)
    const negationRegex = /\b(?:لا|للأسف|لا لل)\b[\s\u2000-\u200F]*?(?:ال)?[\s\u2000-\u200F]*?(?:مرحبا|هلا|أهلا|صباح|مساء|سلام|hello|hi|hey)/i;
    if (negationRegex.test(normalizedText)) {
        console.log('❌ [ESP8266] Negation detected before greeting - ignoring');
        return false;
    }
    
    // Enhanced greeting patterns with flexible matching
    const greetingPatterns = [
        // Arabic greetings - use start/end anchors instead of \b
        /^مرحبا[i]?t?$/i,
        /^مرحبا[i]?t?\s/i,
        /\sمرحبا[i]?t?$/i,
        /\sمرحبا[i]?t?\s/i,
        /^مرحبا$/i,
        /^مرحبا\s/i,
        /\sمرحبا$/i,
        /\sمرحبا\s/i,
        /^هلا$/i,
        /^هلا\s/i,
        /\sهلا$/i,
        /\sهلا\s/i,
        /^أهلا[i]?$/i,
        /^أهلا[i]?\s/i,
        /\sأهلا[i]?$/i,
        /\sأهلا[i]?\s/i,
        // Morning/evening greetings
        /^(?:صباح|morning)\s+(?:ال)?(?:خير|فل)/i,
        /\s(?:صباح|morning)\s+(?:ال)?(?:خير|فل)/i,
        /^(?:مساء|evening)\s+(?:ال)?(?:خير)/i,
        /\s(?:مساء|evening)\s+(?:ال)?(?:خير)/i,
        // Salam
        /^(?:السلام\s+)?عليكم$/i,
        /^(?:السلام\s+)?عليكم\s/i,
        /\s(?:السلام\s+)?عليكم$/i,
        /\s(?:السلام\s+)?عليكم\s/i,
        /^سلام$/i,
        /^سلام\s/i,
        /\sسلام$/i,
        /\sسلام\s/i,
        // English greetings - \b works fine here
        /\bhello\b/i,
        /\bhi\b/i,
        /\bhey\b/i,
        /\bsalut\b/i,
        /\bbonjour\b/i,
        /\bhola\b/i,
        /\bciao\b/i
    ];
    
    console.log(`🔍 [ESP8266] Testing ${greetingPatterns.length} patterns...`);
    let patternIndex = 0;
    
    // Test each pattern
    for (const pattern of greetingPatterns) {
        patternIndex++;
        if (pattern.test(normalizedText)) {
            const matched = normalizedText.match(pattern);
            console.log(`✅ [ESP8266] PATTERN #${patternIndex} MATCHED!`);
            console.log(`✅ [ESP8266] Pattern: "${pattern.source}"`);
            console.log(`✅ [ESP8266] Matched text: "${matched ? matched[0] : 'N/A'}"`);
            return true;
        }
    }
    
    console.log(`❌ [ESP8266] Tested all ${greetingPatterns.length} patterns - NO MATCH`);
    console.log(`❌ [ESP8266] Text was: "${normalizedText}" (normalized)`);
    return false;
}

/**
 * كشف كلمات التحية مع معلومات تفصيلية (للتصحيح)
 * @param {string} text - النص المُراد فحصه
 * @returns {{originalText: string, normalizedText: string, matched: boolean, matchedWord: string|null, allGreetingPatterns: string[], hasNegation: boolean}}
 */
function debugGreeting(text) {
    if (!text || typeof text !== 'string') {
        return {
            originalText: text || '',
            normalizedText: '',
            matched: false,
            matchedWord: null,
            allGreetingPatterns: GREETING_PATTERNS,
            hasNegation: false
        };
    }
    
    const normalizedText = normalizeArabic(text);
    const lowerText = text.toLowerCase().trim();
    
    const negationPatterns = ['لا', 'لازم', 'بدون', 'بدون ما', 'غير', 'not', 'no', 'don\'t', 'doesn\'t'];
    let hasNegation = false;
    for (const neg of negationPatterns) {
        if (lowerText.includes(neg)) {
            hasNegation = true;
            break;
        }
    }
    
    let matchedWord = null;
    for (const word of GREETING_PATTERNS) {
        if (lowerText.includes(word)) {
            matchedWord = word;
            break;
        }
    }
    
    return {
        originalText: text,
        normalizedText: normalizedText,
        matched: matchedWord !== null,
        matchedWord: matchedWord,
        allGreetingPatterns: GREETING_PATTERNS,
        hasNegation: hasNegation
    };
}

/**
 * إرسال أمر hello مع انتظار النتيجة
 * @returns {Promise<{success: boolean, data?: any, error?: string}>}
 */
async function sendHelloToESPAwait() {
    const now = Date.now();
    const timeSinceLastTrigger = now - lastTriggerTime;
    
    if (timeSinceLastTrigger < GREETING_COOLDOWN_MS) {
        const remainingTime = GREETING_COOLDOWN_MS - timeSinceLastTrigger;
        return {
            success: false,
            error: `Cooldown active. Please wait ${Math.ceil(remainingTime / 1000)}s`
        };
    }
    
    stats.totalGreetings++;
    const url = `http://${ESP8266_IP}:${ESP8266_PORT}/hello`;
    console.log(`📤 [ESP8266] جاري إرسال أمر hello إلى: ${url}`);
    
    let lastError = null;
    
    for (let attempt = 1; attempt <= RETRY_COUNT; attempt++) {
        const result = await sendRequest('/hello');
        
        if (result.success) {
            stats.successfulTriggers++;
            stats.lastHello = new Date().toISOString();
            lastTriggerTime = now;
            console.log('✅ [ESP8266] تم تشغيل LED بنجاح:', result.data);
            return result;
        } else {
            lastError = result.error;
            if (attempt < RETRY_COUNT) {
                const delay = RETRY_DELAY_MS * Math.pow(2, attempt - 1);
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
    }
    
    stats.failedTriggers++;
    stats.lastError = lastError;
    console.error('❌ [ESP8266] فشل إرسال أمر hello:', lastError);
    return { success: false, error: lastError };
}

/**
 * الحصول على حالة وإحصائيات ESP8266
 * @returns {object}
 */
function getStats() {
    return {
        ...stats,
        endpoints: {
            hello: `http://${ESP8266_IP}:${ESP8266_PORT}/hello`,
            ping: `http://${ESP8266_IP}:${ESP8266_PORT}/ping`
        }
    };
}

/**
 * تحديث حالة الاتصال
 */
async function updateConnectionStatus() {
    const pingResult = await sendRequest('/ping');
    stats.lastPing = pingResult.success ? 'success' : 'failed';
    if (!pingResult.success) {
        stats.lastError = pingResult.error;
    }
    return pingResult.success;
}

// ========== تصدير الدوال ==========

module.exports = {
    sendHelloToESP,
    pingESP,
    detectGreeting,
    sendRequest,
    debugGreeting,
    sendHelloToESPAwait,
    getConfig: () => ({
        ip: ESP8266_IP,
        port: ESP8266_PORT,
        timeout: REQUEST_TIMEOUT,
        retryCount: RETRY_COUNT,
        retryDelay: RETRY_DELAY_MS,
        cooldown: GREETING_COOLDOWN_MS
    }),
    getStats,
    updateConnectionStatus,
    ESP8266_IP,
    ESP8266_PORT
};

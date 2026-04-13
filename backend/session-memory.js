const fs = require('fs');
const path = require('path');

class SessionMemory {
    constructor(sessionId) {
        this.sessionId = sessionId;
        this.userName = null;
        this.userAgeGroup = null;
        this.chatHistory = [];
        this.lastVisionDescription = null;
        this.questionCount = 0;
        this.hasAskedForName = false;
        this.createdAt = new Date();
    }

    setUserName(name) {
        this.userName = name;
    }

    getUserName() {
        return this.userName;
    }

    setUserAgeGroup(ageGroup) {
        this.userAgeGroup = ageGroup;
    }

    getUserAgeGroup() {
        return this.userAgeGroup;
    }

    addMessage(role, content) {
        this.chatHistory.push({
            role: role,
            content: content,
            timestamp: new Date().toISOString()
        });
        
        if (this.chatHistory.length > 20) {
            this.chatHistory = this.chatHistory.slice(-20);
        }
    }

    getChatHistory() {
        return this.chatHistory;
    }

    getLastMessages(count = 5) {
        return this.chatHistory.slice(-count);
    }

    setVisionDescription(description) {
        this.lastVisionDescription = description;
    }

    getVisionDescription() {
        return this.lastVisionDescription;
    }

    incrementQuestionCount() {
        this.questionCount++;
    }

    getQuestionCount() {
        return this.questionCount;
    }

    setHasAskedForName(value) {
        this.hasAskedForName = value;
    }

    getHasAskedForName() {
        return this.hasAskedForName;
    }

    buildContextPrompt() {
        let context = '';
        
        if (this.userName) {
            context += `\n[ذاكرة: اسم المستخدم هو "${this.userName}"]\n`;
        }
        
        if (this.userAgeGroup) {
            const ageGroupNames = {
                'child': 'طفل (أقل من 13 سنة)',
                'teen': 'مراهق (13-17 سنة)',
                'adult': 'بالغ (18 سنة فأكثر)'
            };
            context += `[الفئة العمرية: ${ageGroupNames[this.userAgeGroup] || this.userAgeGroup}]\n`;
        }
        
        if (this.lastVisionDescription) {
            context += `[الوصف البصري الحالي: ${this.lastVisionDescription}]\n`;
        }
        
        context += `[عدد الأسئلة المطرحة: ${this.questionCount}]\n`;
        
        if (!this.hasAskedForName) {
            context += `[ملاحظة: لم تسأل عن اسم المستخدم بعد، اسأله عن اسمه أولاً]\n`;
        }
        
        const recentHistory = this.getLastMessages(4);
        if (recentHistory.length > 0) {
            context += `\n[آخر المحادثة:\n`;
            recentHistory.forEach(msg => {
                const role = msg.role === 'user' ? 'المستخدم' : 'الروبوت';
                context += `${role}: ${msg.content}\n`;
            });
            context += `]\n`;
        }
        
        return context;
    }

    clear() {
        this.userName = null;
        this.userAgeGroup = null;
        this.chatHistory = [];
        this.lastVisionDescription = null;
        this.questionCount = 0;
        this.hasAskedForName = false;
    }

    exportState() {
        return {
            sessionId: this.sessionId,
            userName: this.userName,
            userAgeGroup: this.userAgeGroup,
            chatHistory: this.chatHistory,
            lastVisionDescription: this.lastVisionDescription,
            questionCount: this.questionCount,
            hasAskedForName: this.hasAskedForName
        };
    }
}

class SessionManager {
    constructor() {
        this.sessions = new Map();
        this.systemPrompt = null;
        this.loadSystemPrompt();
    }

    loadSystemPrompt() {
        try {
            const promptPath = path.join(__dirname, '..', 'system_prompt.md');
            if (fs.existsSync(promptPath)) {
                this.systemPrompt = fs.readFileSync(promptPath, 'utf-8');
                console.log('✓ [SESSION] System prompt loaded from file');
            } else {
                console.warn('⚠️ [SESSION] system_prompt.md not found, using default');
                this.systemPrompt = this.getDefaultPrompt();
            }
        } catch (error) {
            console.error('✗ [SESSION] Error loading system prompt:', error.message);
            this.systemPrompt = this.getDefaultPrompt();
        }
    }

    getDefaultPrompt() {
        return `أنت روبوت تعليمي ودود. اسأل المستخدم عن اسمه أولاً ثم تفاعل معه.
كن لطيفاً ومشجعاً. استمع للإجابة ثم اسأل سؤالاً جديداً.`;
    }

    getSystemPrompt() {
        return this.systemPrompt;
    }

    createSession(sessionId) {
        const memory = new SessionMemory(sessionId);
        this.sessions.set(sessionId, memory);
        console.log(`✓ [SESSION] Created new session: ${sessionId}`);
        return memory;
    }

    getSession(sessionId) {
        return this.sessions.get(sessionId);
    }

    getOrCreateSession(sessionId) {
        if (this.sessions.has(sessionId)) {
            return this.sessions.get(sessionId);
        }
        return this.createSession(sessionId);
    }

    removeSession(sessionId) {
        if (this.sessions.has(sessionId)) {
            this.sessions.delete(sessionId);
            console.log(`✓ [SESSION] Removed session: ${sessionId}`);
        }
    }

    buildFullPrompt(sessionId) {
        const memory = this.getSession(sessionId);
        if (!memory) {
            return this.systemPrompt;
        }
        
        const contextPrompt = memory.buildContextPrompt();
        return `${this.systemPrompt}\n\n---\n## 🎭 السياق الحالي:${contextPrompt}`;
    }

    reloadSystemPrompt() {
        this.loadSystemPrompt();
        console.log('✓ [SESSION] System prompt reloaded');
    }
}

const sessionManager = new SessionManager();

module.exports = {
    SessionMemory,
    SessionManager,
    sessionManager
};

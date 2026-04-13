let currentLevel = null;
let score = 0;
let questionCount = 0;
let correctCount = 0;
let wrongCount = 0;
let currentAnswer = null;
let currentQuestionText = null;

const MAX_QUESTIONS = 10;

const difficultySelect = document.getElementById('difficulty-select');
const gameArea = document.getElementById('game-area');
const gameOver = document.getElementById('game-over');
const questionEl = document.getElementById('question');
const answerInput = document.getElementById('answer-input');
const submitBtn = document.getElementById('submit-answer');
const feedback = document.getElementById('feedback');
const feedbackIcon = document.getElementById('feedback-icon');
const feedbackText = document.getElementById('feedback-text');
const correctAnswerEl = document.getElementById('correct-answer');
const nextBtn = document.getElementById('next-question');
const scoreEl = document.getElementById('score');

function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateQuestion(level) {
    let num1, num2, operation, question, answer;
    
    switch(level) {
        case 'easy':
            operation = Math.random() < 0.5 ? '+' : '-';
            num1 = randomInt(1, 9);
            num2 = randomInt(1, 9);
            
            if (operation === '-' && num1 < num2) {
                [num1, num2] = [num2, num1];
            }
            
            question = `${num1} ${operation} ${num2} = ?`;
            answer = operation === '+' ? num1 + num2 : num1 - num2;
            break;
            
        case 'medium':
            const mediumOps = ['+', '-', '×', '÷'];
            const opIndex = randomInt(0, 3);
            operation = mediumOps[opIndex];
            
            if (operation === '+' || operation === '-') {
                num1 = randomInt(10, 99);
                num2 = randomInt(10, 99);
                
                if (operation === '-' && num1 < num2) {
                    [num1, num2] = [num2, num1];
                }
                
                answer = operation === '+' ? num1 + num2 : num1 - num2;
            } else if (operation === '×') {
                num1 = randomInt(2, 9);
                num2 = randomInt(2, 9);
                answer = num1 * num2;
            } else {
                num2 = randomInt(2, 9);
                answer = randomInt(2, 10);
                num1 = num2 * answer;
            }
            
            question = `${num1} ${operation} ${num2} = ?`;
            break;
            
        case 'hard':
            const hardOps = ['+', '-', '×', '÷'];
            const hardOpIndex = randomInt(0, 3);
            operation = hardOps[hardOpIndex];
            
            if (operation === '+' || operation === '-') {
                num1 = randomInt(100, 999);
                num2 = randomInt(100, 999);
                
                if (operation === '-' && num1 < num2) {
                    [num1, num2] = [num2, num1];
                }
                
                answer = operation === '+' ? num1 + num2 : num1 - num2;
            } else if (operation === '×') {
                num1 = randomInt(10, 99);
                num2 = randomInt(2, 9);
                answer = num1 * num2;
            } else {
                num2 = randomInt(2, 9);
                answer = randomInt(10, 50);
                num1 = num2 * answer;
            }
            
            question = `${num1} ${operation} ${num2} = ?`;
            break;
    }
    
    return { question, answer };
}

function startGame(level) {
    currentLevel = level;
    score = 0;
    questionCount = 0;
    correctCount = 0;
    wrongCount = 0;
    
    scoreEl.textContent = score;
    
    difficultySelect.classList.add('hidden');
    gameArea.classList.remove('hidden');
    gameOver.classList.add('hidden');
    
    nextQuestion();
}

function nextQuestion() {
    questionCount++;
    
    if (questionCount > MAX_QUESTIONS) {
        endGame();
        return;
    }
    
    feedback.classList.add('hidden');
    nextBtn.classList.add('hidden');
    
    const q = generateQuestion(currentLevel);
    currentQuestionText = q.question;
    currentAnswer = q.answer;
    
    questionEl.textContent = q.question;
    answerInput.value = '';
    answerInput.focus();
    
    submitBtn.disabled = false;
}

function checkAnswer() {
    const userAnswer = parseInt(answerInput.value);
    
    if (isNaN(userAnswer)) {
        showToast('⚠️ الرجاء إدخال رقم', 'error');
        return;
    }
    
    submitBtn.disabled = true;
    
    if (userAnswer === currentAnswer) {
        correctCount++;
        score += currentLevel === 'easy' ? 10 : currentLevel === 'medium' ? 20 : 30;
        scoreEl.textContent = score;
        
        feedback.className = 'feedback correct';
        feedbackIcon.textContent = '🎉';
        feedbackText.textContent = 'أحسنت! إجابة صحيحة';
        correctAnswerEl.classList.add('hidden');
        
        playAudioFeedback(true);
    } else {
        wrongCount++;
        
        feedback.className = 'feedback wrong';
        feedbackIcon.textContent = '❌';
        feedbackText.textContent = 'للأسف، إجابة خاطئة';
        correctAnswerEl.textContent = `الإجابة الصحيحة: ${currentAnswer}`;
        correctAnswerEl.classList.remove('hidden');
        
        playAudioFeedback(false);
    }
    
    feedback.classList.remove('hidden');
    
    if (questionCount < MAX_QUESTIONS) {
        nextBtn.classList.remove('hidden');
        nextBtn.textContent = 'السؤال التالي →';
    } else {
        nextBtn.classList.remove('hidden');
        nextBtn.textContent = 'عرض النتيجة';
    }
}

function endGame() {
    gameArea.classList.add('hidden');
    gameOver.classList.remove('hidden');
    
    document.getElementById('final-score-value').textContent = score;
    document.getElementById('correct-count').textContent = correctCount;
    document.getElementById('wrong-count').textContent = wrongCount;
    
    playGameOverSound();
}

async function playAudioFeedback(isCorrect) {
    try {
        const text = isCorrect ? 'أحسنت، إجابة صحيحة!' : 'للأسف، حاول مرة أخرى';
        await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text })
        });
    } catch (error) {
        console.log('Audio feedback skipped');
    }
}

async function playGameOverSound() {
    try {
        const text = `انتهت اللعبة! نتجيتك ${score} نقطة`;
        await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text })
        });
    } catch (error) {
        console.log('Game over sound skipped');
    }
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast ${type}`;
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 3000);
}

document.querySelectorAll('.difficulty-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        startGame(btn.dataset.level);
    });
});

document.getElementById('change-difficulty').addEventListener('click', () => {
    gameArea.classList.add('hidden');
    difficultySelect.classList.remove('hidden');
});

submitBtn.addEventListener('click', checkAnswer);

answerInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        checkAnswer();
    }
});

nextBtn.addEventListener('click', nextQuestion);

document.getElementById('play-again').addEventListener('click', () => {
    gameOver.classList.add('hidden');
    difficultySelect.classList.remove('hidden');
});

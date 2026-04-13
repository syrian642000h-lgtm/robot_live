const { GoogleGenerativeAI } = require('@google/generative-ai');

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY);

async function analyzeImageForClassification(imageBase64) {
    try {
        const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

        const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');

        const prompt = `Analyze this image and determine the age category of the person visible.

Respond with ONLY ONE of these three words:
- "child" if the person appears to be under 13 years old
- "teen" if the person appears to be between 13-17 years old  
- "adult" if the person appears to be 18 years or older

If you cannot see a person clearly, respond with "adult" as default.

Important: Respond with ONLY ONE WORD, no explanation.`;

        const result = await model.generateContent([
            { text: prompt },
            {
                inlineData: {
                    mimeType: 'image/jpeg',
                    data: base64Data
                }
            }
        ]);

        const response = await result.response;
        const text = response.text().toLowerCase().trim();

        console.log('[VISION] Classification response:', text);

        if (text.includes('child')) {
            return { success: true, persona: 'child' };
        } else if (text.includes('teen')) {
            return { success: true, persona: 'teen' };
        } else {
            return { success: true, persona: 'adult' };
        }
    } catch (error) {
        console.error('[VISION] Classification error:', error.message);
        return { success: false, error: error.message, persona: 'adult' };
    }
}

async function analyzeImageForDescription(imageBase64) {
    try {
        const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

        const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');

        const prompt = `Analyze this image and provide a brief, friendly description in Arabic about the person visible.

Focus on:
1. Approximate age category (child/teen/adult)
2. Clothing colors and style
3. Facial expression (smiling, neutral, etc.)
4. Any notable features (glasses, accessories, etc.)

Provide a natural, conversational description in Arabic (1-2 sentences) that would help start a friendly conversation.

Example responses:
- "طفل عمره حوالي 7 سنوات يرتدي كنزة حمراء ويبتسم"
- "مراهق يرتدي قميص أزرق وبنظارات شمسية"
- "شاب يبتسم ويرتدي ثوب أبيض"

If you cannot see a person clearly, respond with: "شخص بالغ"`;

        const result = await model.generateContent([
            { text: prompt },
            {
                inlineData: {
                    mimeType: 'image/jpeg',
                    data: base64Data
                }
            }
        ]);

        const response = await result.response;
        const description = response.text().trim();

        console.log('[VISION] Description response:', description);

        return { success: true, description: description };
    } catch (error) {
        console.error('[VISION] Description error:', error.message);
        return { success: false, error: error.message, description: 'شخص بالغ' };
    }
}

async function analyzeImage(imageBase64) {
    return analyzeImageForClassification(imageBase64);
}

async function analyzeImageDetailed(imageBase64) {
    return analyzeImageForDescription(imageBase64);
}

module.exports = { 
    analyzeImage, 
    analyzeImageForClassification,
    analyzeImageForDescription,
    analyzeImageDetailed
};

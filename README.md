# 🤖 الروبوت التعليمي للأطفال

مشروع روبوت تعليمي تفاعلي للأطفال يستخدم Gemini Live API للمحادثة الصوتية والبصرية.

## ✨ المميزات

- 🎙️ **محادثة صوتية تفاعلية** - يتحدث مع الأطفال بشكل طبيعي
- 📷 **تحليل بصري مستمر** - يلتقط صور ويتعرف على المستخدم
- 🧠 **ذاكرة الجلسة** - يتذكر الاسم والمعلومات الشخصية
- 👶 **تكيف مع العمر** - أسلوب مختلف للأطفال والمراهقين والبالغين
- 🍓 **متوافق مع Raspberry Pi 5** - يعمل كروبوت مستقل

## 📁 هيكل المشروع

```
robot_live/
├── backend/
│   ├── server.js           # الخادم الرئيسي
│   ├── config.js           # إعدادات المشروع
│   ├── session-memory.js   # نظام الذاكرة
│   ├── vision-handler.js   # تحليل الصور
│   └── gemini-live-handler.js
├── frontend/
│   ├── assistant.html      # صفحة المحادثة
│   ├── assistant.js        # منطق المحادثة
│   └── styles.css
├── system_prompt.md        # توجيهات الروبوت
├── start_robot.sh          # سكريبت التشغيل (Linux)
├── robot.service           # خدمة التشغيل التلقائي
└── package.json
```

## 🚀 التثبيت

### على اللابتوب (Windows):

```bash
# 1. استنساخ المشروع
git clone https://github.com/syrian642000h-lgtm/robot_live.git
cd robot_live

# 2. تثبيت المكتبات
npm install

# 3. إنشاء ملف .env
copy .env.example .env

# 4. تشغيل السيرفر
npm start
```

### على Raspberry Pi 5:

```bash
# 1. تثبيت المكتبات
sudo apt update
sudo apt install -y chromium-browser nodejs npm

# 2. استنساخ المشروع
git clone https://github.com/syrian642000h-lgtm/robot_live.git
cd robot_live

# 3. تثبيت المكتبات
npm install

# 4. إعداد ملف .env
cp .env.example .env
nano .env

# 5. منح صلاحيات التنفيذ
chmod +x start_robot.sh

# 6. تشغيل يدوي
./start_robot.sh
```

## ⚙️ التشغيل التلقائي على Raspberry Pi

```bash
# 1. نسخ ملف الخدمة
sudo cp robot.service /etc/systemd/system/

# 2. إعادة تحميل الخدمات
sudo systemctl daemon-reload

# 3. تفعيل التشغيل التلقائي
sudo systemctl enable robot.service

# 4. تشغيل الخدمة
sudo systemctl start robot.service

# 5. التحقق من الحالة
sudo systemctl status robot.service
```

## 📋 المتغيرات البيئية المطلوبة

أنشئ ملف `.env` في المجلد الرئيسي:

```env
GOOGLE_API_KEY=your_google_api_key
GOOGLE_CLOUD_PROJECT_ID=your_project_id
GOOGLE_CLOUD_REGION=us-central1
```

## 🎯 طريقة الاستخدام

1. افتح المتصفح على `http://localhost:3000`
2. اختر "المساعد الذكي" من القائمة
3. اضغط على زر "اضغط للتحدث"
4. تكلم مع الروبوت!

## 📝 تعديل أسئلة الروبوت

عدّل ملف `system_prompt.md` لتغيير بنك الأسئلة والأسلوب.

## 🔧 استكشاف الأخطاء

```bash
# عرض سجلات الخدمة
journalctl -u robot.service -f

# إيقاف الخدمة
sudo systemctl stop robot.service

# إعادة التشغيل
sudo systemctl restart robot.service
```

## 📜 الترخيص

MIT License

## 👨‍💻 المطور

مشروع تخرج - روبوت تعليمي للأطفال
"# robot_live" 
# robot_live

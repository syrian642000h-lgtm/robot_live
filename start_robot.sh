#!/bin/bash

# ========================================
# Educational Robot Startup Script
# For Raspberry Pi 5 - Kiosk Mode
# ========================================

echo "========================================"
echo "🤖 تشغيل الروبوت التعليمي"
echo "Educational Robot - Starting..."
echo "========================================"

# Project directory (edit this to match your setup)
PROJECT_DIR="/home/pi/روبوت-تعليمي-الاطفال"
BACKEND_DIR="$PROJECT_DIR/backend"
FRONTEND_PORT=3000

# Check if project directory exists
if [ ! -d "$PROJECT_DIR" ]; then
    echo "❌ Error: Project directory not found: $PROJECT_DIR"
    echo "Please edit this script and set the correct PROJECT_DIR"
    exit 1
fi

# Change to project directory
cd "$PROJECT_DIR" || exit 1
echo "📁 Working directory: $PROJECT_DIR"

# Kill any existing Node.js processes on the port
echo "🧹 Cleaning up old processes..."
fuser -k $FRONTEND_PORT/tcp 2>/dev/null || true
pkill -f "node.*server.js" 2>/dev/null || true
sleep 2

# Kill any existing Chromium instances
pkill -f chromium 2>/dev/null || true
sleep 1

# Start the Node.js backend server
echo "🚀 Starting Node.js backend server..."
cd "$BACKEND_DIR" || exit 1

# Start server in background and redirect output to log file
node server.js > "$PROJECT_DIR/logs/robot-$(date +%Y%m%d-%H%M%S).log" 2>&1 &
SERVER_PID=$!
echo "✅ Server started (PID: $SERVER_PID)"

# Wait for server to be ready
echo "⏳ Waiting for server to initialize..."
MAX_WAIT=30
WAIT_COUNT=0

while [ $WAIT_COUNT -lt $MAX_WAIT ]; do
    if curl -s "http://localhost:$FRONTEND_PORT/health" > /dev/null 2>&1; then
        echo "✅ Server is ready!"
        break
    fi
    sleep 1
    WAIT_COUNT=$((WAIT_COUNT + 1))
    echo "   Waiting... ($WAIT_COUNT/$MAX_WAIT)"
done

if [ $WAIT_COUNT -ge $MAX_WAIT ]; then
    echo "❌ Server failed to start within $MAX_WAIT seconds"
    echo "Check the log files for errors"
    exit 1
fi

# Additional delay to ensure everything is stable
sleep 2

# Start Chromium in Kiosk Mode
echo "🖥️ Starting Chromium in Kiosk Mode..."
echo "   - Auto-granting camera and microphone permissions"
echo "   - Full screen mode enabled"

# Chromium flags explanation:
# --kiosk                    : Full screen, no UI elements
# --use-fake-ui-for-media-stream : Auto-accept camera/mic permissions
# --disable-infobars         : Remove info bars
# --no-first-run            : Skip first-run wizard
# --disable-extensions      : Disable extensions for stability
# --disable-popup-blocking  : Allow popups if needed
# --autoplay-policy=no-user-gesture-required : Allow autoplay audio
# --disable-web-security    : (Optional) Disable CORS if needed
# --start-fullscreen        : Start in fullscreen

chromium-browser \
    --kiosk \
    --use-fake-ui-for-media-stream \
    --disable-infobars \
    --no-first-run \
    --disable-extensions \
    --disable-popup-blocking \
    --autoplay-policy=no-user-gesture-required \
    --start-fullscreen \
    --incognito \
    "http://localhost:$FRONTEND_PORT/assistant.html" &

CHROMIUM_PID=$!
echo "✅ Chromium started (PID: $CHROMIUM_PID)"

echo ""
echo "========================================"
echo "✅ الروبوت يعمل الآن!"
echo "✅ Robot is now running!"
echo "========================================"
echo ""
echo "📍 URL: http://localhost:$FRONTEND_PORT/assistant.html"
echo "📊 Server PID: $SERVER_PID"
echo "🖥️ Chromium PID: $CHROMIUM_PID"
echo ""
echo "Press Ctrl+C to stop..."
echo ""

# Wait for Ctrl+C
trap "echo ''; echo '🛑 Shutting down...'; kill $SERVER_PID 2>/dev/null; kill $CHROMIUM_PID 2>/dev/null; echo '✅ Stopped.'; exit 0" SIGINT SIGTERM

# Keep script running
wait $SERVER_PID

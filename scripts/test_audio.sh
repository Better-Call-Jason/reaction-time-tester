#!/bin/bash
echo "Testing system audio..."
echo "You should hear a beep from the speakers."
speaker-test -t sine -f 800 -l 1 -p 1 2>/dev/null &
sleep 0.3
kill $! 2>/dev/null
echo "If you heard nothing, check: pactl list short sinks"
echo ""
echo "Web Audio will work in Chromium regardless — this tests system audio."

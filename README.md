# ⚡ Reaction Time Tester

**"How Does the Type of Signal Affect Your Reaction Time?"**

A science fair experiment powered by a Raspberry Pi, a big red button, and real science. Built for a 3rd-grade science fair — engineered like a real product.

![Python](https://img.shields.io/badge/Python-3.10+-blue?logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-Backend-green?logo=flask)
![SQLite](https://img.shields.io/badge/SQLite-Database-blue?logo=sqlite)
![Raspberry Pi](https://img.shields.io/badge/Raspberry%20Pi-4B%208GB-c51a4a?logo=raspberrypi)
![Ubuntu](https://img.shields.io/badge/Ubuntu-22.04-E95420?logo=ubuntu&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-yellow)

<p align="center">
  <img src="docs/screenshots/hardware-setup.png" alt="Hardware Setup" width="600"/>
</p>

---

## The Science

Do humans react faster to what they **see**, what they **hear**, or **both at the same time**?

Each participant completes **9 randomized trials** — 3 visual-only (screen flash), 3 audible-only (880Hz beep), and 3 combined (flash + beep simultaneously). The app measures reaction time with sub-millisecond precision using the browser's `performance.now()` API.

**Expected finding:** Auditory processing reaches the brain in ~8–10ms vs ~20–40ms for visual stimuli. The data should show audible-only reactions are fastest, combined a close second, and visual-only slowest.

Demographics (age, gender, handedness, glasses, eye color) are collected for secondary analysis — layering nuance onto the primary signal-type finding.

---

## Features

- **Three signal modes** — visual flash, audible beep, and combined
- **Two operating modes** — Data Collection (pre-fair) and Fair Day (live dashboard + testing)
- **Live dashboard** — rotating carousel of charts that update in real time as new data comes in
- **Sub-ms timing** — all measurement happens client-side via `performance.now()`, no network latency in the loop
- **Big red button input** — USB HID device sends Enter keypress, browser captures `keydown` events
- **Anti-cheat** — early presses during the wait phase trigger a "Too early!" warning and restart the trial
- **Abandonment detection** — incomplete test sessions are handled gracefully
- **Data integrity** — validated inputs, proper trial ordering, SQLite with WAL mode
- **CSV export** — one-click full data export for offline analysis and science fair board charts
- **Kiosk mode** — fullscreen Chromium, no URL bar, auto-start on boot
- **Dark theme** — Bootstrap 5 dark with purple accents, kid-friendly and visually polished

---

## Hardware

<p align="center">
  <img src="docs/screenshots/hardware-diagram.png" alt="Hardware Diagram" width="500"/>
</p>

| Component | Details |
|-----------|---------|
| **Computer** | Raspberry Pi 4B — 8GB RAM |
| **OS** | Ubuntu 22.04 LTS (64-bit) |
| **Display** | HDMI monitor with built-in speakers |
| **Input** | [Yoqanr USB Enter Button](https://www.amazon.com/dp/B0DMQK8GMZ) — 3.5" diameter, sends Enter keypress, 39.4" USB cable |
| **Keyboard** | Standard USB keyboard + mouse (for demographics form) |
| **Mount** | Bamboo tray (flipped — battery packs underneath, clean top surface) |

**No GPIO. No breadboard. No wiring.** Three cables total: power, HDMI, and the button's USB.

---

## Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                    Chromium (Kiosk Mode)                      │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐    │
│  │              Frontend (HTML/CSS/JS)                   │    │
│  │                                                      │    │
│  │  • performance.now() timing engine                   │    │
│  │  • Web Audio API for beep generation                 │    │
│  │  • Enter key listener for USB button                 │    │
│  │  • Chart.js / canvas dashboard visualizations        │    │
│  └──────────────┬───────────────────────────────────────┘    │
│                 │ fetch() API calls                           │
│  ┌──────────────┴───────────────────────────────────────┐    │
│  │              Flask API (localhost:5000)                │    │
│  │                                                      │    │
│  │  POST /api/participant      → create participant     │    │
│  │  POST /api/trial            → save trial result      │    │
│  │  GET  /api/stats            → aggregate data         │    │
│  │  GET  /api/leaderboard      → fastest times          │    │
│  │  GET  /api/demographics     → breakdown stats        │    │
│  │  GET  /api/export/csv       → full data export       │    │
│  │  GET  /api/participant_count → total tested          │    │
│  └──────────────┬───────────────────────────────────────┘    │
│                 │                                             │
│  ┌──────────────┴───────────────────────────────────────┐    │
│  │              SQLite (data/reactions.db)                │    │
│  │                                                      │    │
│  │  participants: age, gender, handedness, glasses,      │    │
│  │                eye_color, created_at                  │    │
│  │  trials: participant_id, signal_type, reaction_ms,    │    │
│  │          trial_order, created_at                      │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
```

### Input Flow (Why It's Fast)

```
USB Button pressed
    → OS receives HID Enter keypress
    → Chromium receives keydown event
    → JS captures event.key === "Enter" + performance.now() timestamp
    → Reaction time = button_timestamp − signal_timestamp
    → Result sent to Flask via fetch() → SQLite
```

All timing is **client-side** — zero network latency in the measurement path.

---

## Operating Modes

### Data Collection Mode (Default)

Used in the weeks before the fair to test ~100 participants. Clean, fast, optimized for throughput.

```
IDLE → Demographics Form → Instructions → 9 Trials → Results (8s) → IDLE
```

Toggle with: `Ctrl+Shift+M`

### Fair Day Mode

The screen becomes a **living data dashboard** when nobody is testing. Charts rotate in a carousel showing findings so far. A "Try It!" button invites fairgoers to test themselves. After testing, their results appear for 5–10 seconds, then the dashboard resumes — now updated with their data.

<p align="center">
  <img src="docs/screenshots/dashboard-fair-day.png" alt="Fair Day Dashboard" width="600"/>
</p>

---

## Quick Start

### Prerequisites

- Python 3.10+
- pip
- A modern browser (Chromium recommended)

### Install & Run

```bash
# Clone the repo
git clone https://github.com/YOUR_USERNAME/reaction-time-tester.git
cd reaction-time-tester

# Create virtual environment
python3 -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Initialize the database
python3 scripts/init_db.py

# Run the app
python3 run.py
```

Open [http://localhost:5000](http://localhost:5000) in your browser. Press **Enter** on your keyboard to simulate the big red button.

### Requirements

```
flask
flask-cors
pandas
matplotlib
numpy
scipy
```

---

## Raspberry Pi Deployment

For full RPi setup instructions (Ubuntu 22.04 install, HDMI audio, kiosk mode, auto-start), see the **[RPi Bootstrap Guide](docs/rpi-bootstrap-guide.md)**.

Quick version:

```bash
# On the Pi, after Ubuntu 22.04 is installed:
git clone https://github.com/YOUR_USERNAME/reaction-time-tester.git ~/reaction-time-tester
cd ~/reaction-time-tester
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python3 scripts/init_db.py

# Launch in kiosk mode
bash scripts/kiosk.sh
```

---

## Project Structure

```
reaction-time-tester/
├── app/
│   ├── __init__.py              # Flask app factory
│   ├── routes.py                # API endpoints & page routes
│   ├── models.py                # SQLite schema & queries
│   ├── audio.py                 # Beep/tone generation utilities
│   ├── static/
│   │   ├── css/style.css        # Dark theme styling
│   │   ├── js/main.js           # Frontend: timing engine, signals, UI
│   │   └── sounds/
│   │       ├── beep.wav         # 880Hz reaction signal
│   │       └── click.wav        # UI feedback sound
│   └── templates/
│       ├── index.html           # Main test interface
│       └── admin.html           # Data view / export page
├── data/                        # SQLite database (gitignored)
├── docs/
│   ├── screenshots/             # App screenshots for README
│   │   └── .gitkeep
│   └── rpi-bootstrap-guide.md   # Full Raspberry Pi setup guide
├── scripts/
│   ├── init_db.py               # Database initialization
│   └── kiosk.sh                 # Fair-day kiosk launcher
├── tests/
├── config.py                    # App configuration
├── run.py                       # Entry point
├── requirements.txt
├── .gitignore
└── README.md
```

---

## Test Flow

Each participant goes through this sequence:

1. **Demographics Form** — age (exact number), gender, handedness, glasses, eye color
2. **Instructions Screen** — explains the three signal types and what to do
3. **9 Trials** (randomized order):
   - 3x **Visual Only** — screen flashes bright color, no sound
   - 3x **Audible Only** — 880Hz beep plays, screen stays dark with "LISTEN!"
   - 3x **Combined** — screen flash + beep simultaneously
4. **Results Screen** — personal averages by signal type, fastest time, fun rating
5. **Return to idle** — (Fair Day mode: results feed into the live dashboard)

Each trial: random 2–5 second wait → signal fires → `performance.now()` starts → button press stops it → result saved.

**Early press?** "Too early! Don't jump the gun!" — trial restarts with a new random delay.

---

## Screenshots

> **Note:** Screenshots will be added as the UI is finalized. Placeholder locations are marked below.

| Screen | Description |
|--------|-------------|
| `docs/screenshots/welcome-screen.png` | Welcome / splash screen |
| `docs/screenshots/demographics-form.png` | Demographics input form |
| `docs/screenshots/trial-waiting.png` | "Get ready..." waiting phase |
| `docs/screenshots/trial-visual-signal.png` | Visual-only signal flash |
| `docs/screenshots/trial-audible-signal.png` | Audible-only "LISTEN!" screen |
| `docs/screenshots/trial-combined-signal.png` | Combined flash + beep |
| `docs/screenshots/results-personal.png` | Personal results breakdown |
| `docs/screenshots/dashboard-fair-day.png` | Fair day live dashboard |
| `docs/screenshots/hardware-setup.png` | Physical hardware setup |
| `docs/screenshots/hardware-diagram.png` | Hardware wiring diagram |

---

## Science Fair Variables

| Variable Type | Variable | Details |
|---------------|----------|---------|
| **Independent** | Signal type | Visual only, audible only, combined |
| **Dependent** | Reaction time | Measured in milliseconds |
| **Controlled** | Device, test conditions, # of trials | Same for every participant |
| **Secondary** | Age, gender, handedness, glasses, eye color | Demographic analysis layer |

---

## The Hypothesis

*"If a person receives both a visual and audible signal at the same time, then their reaction time will be faster than receiving either signal alone, because the brain is processing information from two senses simultaneously."*

---

## Data & Privacy

- No names or personally identifiable information are stored — only age, gender, handedness, glasses, eye color
- All data stays local in SQLite on the device
- Database file (`data/reactions.db`) is gitignored
- CSV export available for offline analysis

---

## Built With

- **Python 3** + **Flask** — lightweight backend
- **SQLite** — zero-config embedded database
- **Bootstrap 5 Dark** — responsive UI with purple accent palette
- **Web Audio API** — low-latency browser-based audio
- **performance.now()** — sub-millisecond timing precision
- **Chart.js** — real-time dashboard visualizations
- **Raspberry Pi 4B** — portable, affordable, powerful enough

---

## License

MIT — use it, fork it, build your own science fair project with it.

---
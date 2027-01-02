# JobPulse AI Chrome Companion Extension (Local-Only)

A lightweight Manifest V3 Chrome extension that shows live Browser Agent progress, recent actions, and quick Pause / Resume / Stop controls directly from your Chrome toolbar.

## Security
- Connects **only** to `http://127.0.0.1:5000/*`.
- Uses minimal `activeTab` permission (only reads the current tab URL when you click **Analyze Current Job Tab**).
- Stores zero passwords, cookies, or tokens, and sends zero data outside your machine.

## How to Install in Chrome
1. Open Chrome and go to `chrome://extensions/`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this `chrome_extension` folder.
4. Pin **JobPulse AI Companion** to your toolbar to see live applying progress anytime.

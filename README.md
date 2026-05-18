# Grand Canyon Permit Cancellation Alert System

Free, real-time alerts when cancelled backcountry permits become available on Recreation.gov. Choose your notification method: ntfy.sh or email (including SMS via email-to-text).

---

## How It Works

1. Polls the Recreation.gov permit API every ~3 minutes
2. Compares availability to the last snapshot (stored in `state.json`)
3. When a new spot opens for your watched date, sends instant alerts
4. Supports multiple notification channels simultaneously

---

## Quick Start (5 minutes)

### 1. Install dependencies

```bash
npm install
```

### 2. Find Division IDs

Division IDs specify *exactly which* permit (campground + group size) to watch.

```bash
# List all 179+ Grand Canyon divisions
node lookup-divisions.js

# Search by keyword
node lookup-divisions.js bright      # finds Bright Angel options
node lookup-divisions.js cbg         # same as above
node lookup-divisions.js cottonwood
```

Example output:
```
4675337032 - Bright Angel Campground / CBG (Small Group, 1-6)
4675337033 - Bright Angel Campground / CBG (Large Group, 7-11)
4675337039 - Cottonwood Campground / CCG (Small Group, 1-6)
...
```

### 3. Configure your watcher in `index.js`

Edit the `CONFIG` object:

```js
const CONFIG = {
  // Copy division IDs from node lookup-divisions.js output
  divisionIds: [
    "4675337032",  // Bright Angel Small Group
    "4675337039",  // Cottonwood Small Group
  ],

  // Months to watch (use { month, year } format)
  monthsToWatch: [
    { month: 5, year: 2026 },
    { month: 10, year: 2026 },
  ],

  // Lock to specific date(s) or leave null for any date in the month
  dateRange: {
    start: "2026-05-23",
    end:   "2026-05-23",
  },

  pollIntervalMinutes: 3,  // Safe and polite. Don't go below 1 minute.
};
```

### 4. Configure notifications in `.env`

Copy `.env.example` to `.env` and edit the values. Add **at least one** of these notification channels:

#### Option A: ntfy.sh (simplest)
```env
# Install the ntfy app on iOS/Android, then subscribe to a unique topic
NTFY_TOPIC=grandcanyon-alerts-abc123
```
#### Option B: Email (Gmail SMTP)
```env
# 1. Enable 2FA on your Google account
# 2. myaccount.google.com → Security → App Passwords → create one
GMAIL_USER=yourname@gmail.com
GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx

# Where to send alerts (can be same Gmail or carrier SMS gateway):
#   Verizon:  2125551234@vtext.com
#   AT&T:     2125551234@txt.att.net
#   T-Mobile: 2125551234@tmomail.net
#   Sprint:   2125551234@messaging.sprintpcs.com
ALERT_EMAIL= 
```

### 5. Run

```bash
# Start polling (runs forever, checks every 3 minutes)
npm start

# Test a single check and exit
npm run check-once
```

---

## Notification Channels

All channels are **optional and independent** — add as many as you want. The system tries each one; if credentials are missing, that channel is skipped.

| Channel | Setup Time | Cost | Best For |
|---------|------------|------|----------|
| **ntfy.sh** | 2 min | Free | Phone notifications, no account |
| **Email/SMS** | 5 min | Free | Carrier SMS gateways or inbox |

---

## Monitoring

```bash
# Each poll shows:
# - Current availability for your target date(s)
# - Whether new spots were detected
# - Which channels successfully sent alerts

# Logs are in the terminal. No external log file needed.
```

### What Gets Saved

- **state.json** — tracks last-seen availability snapshot so we only alert on *new* openings

---

## Running 24/7

### On Your Computer
Just leave the terminal running. For long-term stability on Linux/Mac, wrap in a process manager:
```bash
npm install -g pm2
pm2 start index.js --name "permit-checker"
pm2 save
```

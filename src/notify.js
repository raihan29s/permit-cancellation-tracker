const fetch = require("node-fetch");
const nodemailer = require("nodemailer");

const PERMIT_URL = "https://www.recreation.gov/permits/4675337";

// ─── Formatters ──────────────────────────────────────────────────────────────

function formatDate(dateStr) {
  return new Date(dateStr + "T12:00:00Z").toLocaleDateString("en-US", {
    weekday: "short",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatMessage(opening) {
  const spots =
    opening.spotsAvailable === 1 ? "1 spot" : `${opening.spotsAvailable} spots`;
  return (
    ` Grand Canyon Permit Available!\n` +
    ` ${opening.divisionName}\n` +
    ` ${formatDate(opening.date)}\n` +
    ` ${spots} open\n` +
    ` Book now: ${PERMIT_URL}`
  );
}

// ─── Channel: ntfy.sh ────────────────────────────────────────────────────────
// Free push notifications. No account needed.
// 1. Install the ntfy app on your phone (iOS/Android)
// 2. Set NTFY_TOPIC to any unique string (e.g. "grandcanyon-alerts-abc123")
// 3. Subscribe to that topic in the app — done.

async function sendNtfy(opening) {
  const topic = process.env.NTFY_TOPIC;
  if (!topic) return false;

  const spots =
    opening.spotsAvailable === 1 ? "1 spot" : `${opening.spotsAvailable} spots`;

  const res = await fetch(`https://ntfy.sh/${topic}`, {
    method: "POST",
    headers: {
      Title: "Grand Canyon Permit Available!",
      Priority: "urgent",
      Tags: "national_park,tada",
      Click: PERMIT_URL,
      "Content-Type": "text/plain",
    },
    body:
      ` ${opening.divisionName}\n` +
      ` ${formatDate(opening.date)}\n` +
      ` ${spots} open — book now!`,
  });

  if (!res.ok) throw new Error(`ntfy.sh returned ${res.status}`);
  return true;
}


// ─── Channel: Email (Gmail SMTP) ─────────────────────────────────────────────
// Free. Uses your Gmail account.
// 1. Enable 2FA on your Google account
// 2. Go to myaccount.google.com → Security → App Passwords → create one
// 3. Set GMAIL_USER=you@gmail.com and GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx
// 4. Set ALERT_EMAIL to where you want alerts sent (can be the same Gmail,
//    or your carrier's SMS gateway, e.g. 2125551234@vtext.com for Verizon)
//
// Carrier SMS gateways (email-to-text):
//   Verizon:  @vtext.com
//   AT&T:     @txt.att.net
//   T-Mobile: @tmomail.net
//   Sprint:   @messaging.sprintpcs.com

let mailerTransport = null;

async function sendEmail(opening) {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  const to = process.env.ALERT_EMAIL;
  if (!user || !pass || !to) return false;

  if (!mailerTransport) {
    mailerTransport = nodemailer.createTransport({
      service: "gmail",
      auth: { user, pass },
    });
  }

  const spots =
    opening.spotsAvailable === 1 ? "1 spot" : `${opening.spotsAvailable} spots`;

  await mailerTransport.sendMail({
    from: user,
    to,
    subject: `Grand Canyon Permit — ${opening.divisionName} on ${formatDate(opening.date)}`,
    text: formatMessage(opening),
    html:
      `<h2> Grand Canyon Permit Available!</h2>` +
      `<p><strong> Campground:</strong> ${opening.divisionName}</p>` +
      `<p><strong> Date:</strong> ${formatDate(opening.date)}</p>` +
      `<p><strong> Spots:</strong> ${spots}</p>` +
      `<p><a href="${PERMIT_URL}" style="font-size:18px;font-weight:bold;">👉 Book on Recreation.gov</a></p>` +
      `<p><em>Act fast — these get claimed within minutes!</em></p>`,
  });
  return true;
}

// ─── Main dispatcher ─────────────────────────────────────────────────────────

const CHANNELS = [
  { name: "ntfy.sh", fn: sendNtfy },
  { name: "Email",   fn: sendEmail },
];

async function sendAlerts(openings) {
  if (openings.length === 0) return;

  for (const opening of openings) {
    console.log("\n" + "═".repeat(50));
    console.log(" OPENING DETECTED");
    console.log(formatMessage(opening));
    console.log("═".repeat(50) + "\n");

    let sent = false;
    for (const { name, fn } of CHANNELS) {
      try {
        const used = await fn(opening);
        if (used) {
          console.log(` Notified via ${name}`);
          sent = true;
        }
      } catch (err) {
        console.error(` ${name} failed:`, err.message);
      }
    }

    if (!sent) {
      console.log(
        " No notification channels configured. See .env.example to set one up."
      );
    }
  }
}

async function sendStartupMessage() {
  const testOpening = null; // Don't send a real test on startup
  let anyConfigured = false;

  if (process.env.NTFY_TOPIC) {
    console.log(` ntfy.sh configured — topic: ${process.env.NTFY_TOPIC}`);
    anyConfigured = true;
  }
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD && process.env.ALERT_EMAIL) {
    console.log(` Email configured — alerts → ${process.env.ALERT_EMAIL}`);
    anyConfigured = true;
  }

  if (!anyConfigured) {
    console.warn(
      " No notification channels configured! Check .env.example — alerts will only print to console."
    );
  }
}

module.exports = { sendAlerts, sendStartupMessage };

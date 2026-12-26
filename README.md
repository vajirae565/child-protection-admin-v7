# Child Protection v7.2 — Admin Pro Web Panel

Zero-build, dark-blue glossy 3D Admin Control Center synced 100% with **Child Protection v7.2** (`com.familyguard.child`) and **Child Protection Parent v7.2** (`com.familyguard.parent`) over Firebase `/fg_v7`.

## Features
- **Strict Admin Login**: Email/Password login verified against `/fg_v7/admins/<uid> === true` (API Key stored only in your browser's `localStorage` — zero secrets committed to Git).
- **Ultra-Low Data Mode**: Uses `?shallow=true` parent ID fetching + on-demand child GPS/chat loading + live **Session Quota Bar** (benchmark 360 MB/day).
- **Live Sri Lanka Clock (`Asia/Colombo`)** + KPI cards (`Total`, `Pending`, `Active`, `Expired/Paused`).
- **Parent Approvals, Limits & Lifecycle**:
  - Approve / Renew (`+7d`, `+30d`, `+90d`, `+365d`, or custom days — safely extends from `max(now, expiresAt)`).
  - Set `maxChildren` limit (`0` = Unlimited).
  - Add Parent manually with generated non-expiring Family Code.
  - Pause / Block / Activate / Cascade Delete Parent & all paired children.
- **Per-Parent Feature Kill-Switches**: Toggle all 8 features (`liveGps`, `trips7d`, `safeZones`, `calls`, `sms`, `whatsapp`, `contacts`, `nightWatch`) with `All ON`, `GPS Only`, and `All OFF` presets + instant `REFRESH_CONFIG` command to children.
- **Paired Children & Removal Requests Inbox**: Pause/Resume, Sync, View Live GPS (Google Maps link), Clear Sync Queue, Delete Child cascade, and one-click scan of `REMOVE_CHILD_REQUEST` messages.
- **Live Bank Details & Global Notice Editor**: Updates `/fg_v7/config` with real-time Parent App preview.
- **Direct Admin ↔ Parent Chat** with quick reply templates + **Call / WhatsApp** links.
- **CSV Backup Export** + Admin Password Change / Reset.

## How to Host (Free)
- **Option A — GitHub Pages**: Repo Settings → Pages → Source: `Deploy from a branch` (`main` / root).
- **Option B — Local**: Simply open `index.html` in any modern browser.
- **Option C — Firebase Hosting**: Deploy this folder as the `public` directory.

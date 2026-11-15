# JAAGO — Final Architecture (v4)

> **SOA JAAGO** | People · Planet · Community
> `soajaago.com` | Cloudflare Pages + Supabase Pro + Hostinger

---

# PART 1 — MASTER END-TO-END PIPELINE

## 1.1 User Journey Pipeline

```
                        soajaago.com
                             │
                      ┌──────┴──────┐
                      │             │
                LANDING PAGE    LOGIN PAGE
                (Public, no     Google OAuth
                 login needed)  + reCAPTCHA
                      │             │
                      │        ┌────┼────────┐
                      │        │    │        │
                      │     MEMBER  ADMIN   TEACHER
                      │        │    │       /ORG
                      │        ▼    ▼        ▼
                      │      ┌──────────────────┐
                      │      │  ROLE ROUTER     │
                      │      │  (checks role    │
                      │      │   from DB)       │
                      │      └──────────────────┘
                      │        │    │        │
                      ▼        ▼    ▼        ▼
               ┌─────────┐ ┌─────┐ ┌─────┐ ┌──────┐
               │LANDING  │ │MEMBER│ │ADMIN│ │TEACH/│
               │  PAGE   │ │DASH  │ │DASH │ │ ORG  │
               └─────────┘ └─────┘ └─────┘ └──────┘
```

## 1.2 Data Pipeline

```
MEMBER ACTIONS                    ADMIN ACTIONS                 OUTPUT
─────────────                    ─────────────                 ──────
Join Mission ──┐                 Create Mission ──┐
Log Hours ─────┤                 Create Event ────┤
Submit Report ─┤   ┌──────────┐  Upload Poster ───┤   ┌───────────────┐
Post on Voices ┤──▶│ SUPABASE │◀─Verify Hours ────┤──▶│ LANDING PAGE  │
Take Quiz ─────┤   │   PRO    │  Trigger SOS ─────┤   │ Live Counters │
Math Duel ─────┤   │          │  Generate Certs ──┤   │ Impact Map    │
Solve Riddle ──┤   │ Database │  Manage Members ──┘   │ Hall of Fame  │
Donate Items ──┤   │ Storage  │                       │ Gallery       │
Scan QR ───────┘   │ Auth     │──────────────────────▶│ Voices Preview│
                   │ Realtime │                       └───────────────┘
                   │ Edge Fn  │                       ┌───────────────┐
                   └──────────┘──────────────────────▶│ TEACHER DASH  │
                                                      │ Analytics     │
                                                      │ Reports/NAAC  │
                                                      │ SDG Alignment │
                                                      └───────────────┘
```

## 1.3 Security Pipeline

```
USER REQUEST
     │
     ▼
┌──────────────┐    Blocks DDoS, bots, malicious traffic
│  CLOUDFLARE  │    Free tier — unlimited bandwidth
│  (CDN + WAF) │    Turnstile reCAPTCHA on all forms
└──────┬───────┘
       │
       ▼
┌──────────────┐    Serves frontend (Next.js)
│  CLOUDFLARE  │    Static pages + Edge Functions
│    PAGES     │    Free — unlimited bandwidth
└──────┬───────┘
       │
       ▼
┌──────────────┐    Google OAuth verifies real email
│  SUPABASE    │    RLS enforces per-user data access
│  AUTH + RLS  │    Rate limit: 30 logins/min
└──────┬───────┘
       │
       ▼
┌──────────────┐    Main Admin: OAuth + Pass + Face
│  ROLE-BASED  │    Local Admin: OAuth + limited access
│   ACCESS     │    Member: OAuth + profile
└──────────────┘    Teacher/Org: OAuth + verified invite
```

## 1.4 Budget Pipeline

```
REQUEST ──▶ Cloudflare (FREE) ──▶ Supabase Pro (₹2,100/mo) ──▶ RESPONSE

Domain: Hostinger soajaago.com ₹900/year
Emails: Resend free tier ₹0
Security: Cloudflare free tier ₹0
──────────────────────────────────
TOTAL: ₹26,100/year (~₹2,175/mo)
```

---

# PART 2 — LOGIN & AUTHENTICATION SYSTEM

## 2.1 Login Interface

When user clicks "Login" on the navbar, they see:

```
┌─────────────────────────────────────────┐
│           Welcome to SOA JAAGO          │
│     People · Planet · Community         │
│                                         │
│   I am a:                               │
│                                         │
│   ┌─────────────────────────────────┐   │
│   │  👤  Member                      │   │
│   │  Students, locals, volunteers    │   │
│   └─────────────────────────────────┘   │
│                                         │
│   ┌─────────────────────────────────┐   │
│   │  🏫  Teacher / Organization      │   │
│   │  Faculty, partner NGOs, corps    │   │
│   └─────────────────────────────────┘   │
│                                         │
│   ┌─────────────────────────────────┐   │
│   │  🔐  Admin                       │   │
│   │  Core committee only             │   │
│   └─────────────────────────────────┘   │
│                                         │
│   🔒 Protected by reCAPTCHA            │
│   Rate limit: 30 accounts/minute       │
└─────────────────────────────────────────┘
```

## 2.2 Member Sign-Up Flow

```
Step 1: Click "Member" → Google OAuth sign-in
        (Captures: real email, name, profile pic automatically)

Step 2: Onboarding Form (40-50% essential data, REQUIRED)
┌───────────────────────────────────────────┐
│  Complete Your Profile                    │
│                                           │
│  Full Name:     [auto-filled from Google] │
│  Mobile No:     [+91 __________]          │
│  Profession:    [ Student ▼ ]             │
│                                           │
│  ── If "Student" selected: ──             │
│  College:       [ SOA ITER ▼ / Other ]    │
│  Degree/Branch: [ B.Tech CSE ▼ ]         │
│  Year:          [ 2nd Year ▼ ]            │
│  Regd No:       [ ___________ ]           │
│                                           │
│  ── If "Working Professional": ──         │
│  Organization:  [ ___________ ]           │
│                                           │
│  ── If "Local Community": ──              │
│  Area/Village:  [ ___________ ]           │
│                                           │
│  [ Complete Sign-Up → ]                   │
└───────────────────────────────────────────┘

Step 3: Account created → Redirected to Member Dashboard
        (They can complete remaining profile details later)
```

## 2.3 Teacher / Organization Sign-Up Flow

```
Step 1: Click "Teacher / Organization" → Google OAuth
Step 2: Form asks:
        - Full Name
        - Designation (Faculty Advisor / HOD / NGO / Corporate)
        - Organization/University
        - Mobile No
        - Purpose of visit (View analytics / Partner with JAAGO / Other)
Step 3: Account marked as "Pending Verification"
Step 4: Main Admin approves from Admin Dashboard
Step 5: Once approved → full access to Teacher/Org Dashboard
```

**SOA faculty** get a shortlisted view in the admin's member management
(auto-detected when they select "SOA ITER" as their organization).

## 2.4 Admin Security — Tiered Access

| Role | Auth Method | Access Level |
|------|------------|-------------|
| **Main Admin** (1-2 people) | Google OAuth + Password + Face Verification | Full control — all features, user management, platform settings, SOS, certifications |
| **Local Admin** (Media team, event heads, 5-8 people) | Google OAuth + Password | Limited — can submit upload requests (posters/media), view verification queue, manage assigned events. **Cannot** change platform settings, trigger SOS, or manage users. |

```
LOCAL ADMIN ACTION                    MAIN ADMIN
──────────────────                    ──────────
Submit poster upload request ──────▶  1-click Approve ✅ / Reject ❌
Submit event creation request ─────▶  1-click Approve ✅ / Reject ❌
Submit certificate batch ──────────▶  1-click Approve ✅ / Reject ❌
```

---

# PART 3 — LANDING PAGE (Public)

**Purpose:** For everyone — students, teachers, companies, locals, parents. No login required.

## 3.1 Navbar

```
┌──────────────────────────────────────────────────────────┐
│ SOA JAAGO     Home   Community   Know Us   Why JAAGO?    │
│               🔍     [ Events ▼ ]    🌐 EN ▼   [ Login ] │
└──────────────────────────────────────────────────────────┘
```

| Item | Behavior |
|------|----------|
| **Events ▼** | **Highlighted/prominent button.** Dropdown: Upcoming Events, Current Events, Past Events. Includes all activities (quizzes, competitions, drives). |
| Home | Scrolls to top |
| Community | Goes to Jaago Voices + Pledge Wall + Gallery page |
| Know Us | About JAAGO, team, contact, history |
| Why JAAGO? | Dedicated page with animated video about principles |
| 🌐 EN ▼ | Language: English / हिंदी / ଓଡ଼ିଆ |
| Login | Opens login interface (Member / Teacher / Admin) |

## 3.2 Sections (Top to Bottom)

### A. JAAGO SOS Banner (Conditional)
- Only visible when Main Admin activates an emergency
- Red/orange strip: `🚨 JAAGO SOS | Urgent blood O- at SUM Hospital | [View Details →]`
- Powered by Supabase Realtime — appears instantly across all pages

### B. Hero Poster Carousel (Full Width)
- Full-width image carousel with ← → arrows
- **RULE: If a current/live event is active, its poster is ALWAYS first.** Admin marks events as "Live" from the dashboard. A green "🟢 LIVE" badge appears on the poster.
- **Slide 1 (if live event):** Current event poster with event title, venue, date, "Join Now →" button
- **Slide 2:** 8 Pillars of JAAGO graphic (Self-Refinement, Village Dev, Education, Environment, Health, Deliverance from Addiction, Eradication of Evil Customs, Women Empowerment)
- **Slide 3+:** Other event posters, mission posters, about JAAGO slides
- **Click on ANY poster → opens event detail page** showing: full description, venue (live-updatable by admin), date/time, whom to contact for help (live-updatable), registration button, submission gallery if applicable.
- Auto-play (5s), pauses on hover

### C. Our Impact (Live Data Counters)
- 5 animated count-up cards: People Reached, Trees Planted, Active Volunteers, Missions Completed, Donors
- Action button below each counter: "See Impact Map →", "Become a Volunteer →", "Explore Missions →", "Donate Now →"
- "Become a Volunteer" and "Donate Now" → goes to Login page

### D. JAAGO IN ACTION (Live Impact Dashboard)
- Tabs: **Impact Map** | **Our Growth** | **Impact Overview**
- Impact Map: Leaflet.js map of Bhubaneswar with colored pins by category
- Our Growth: Gradient area chart of volunteer/mission growth
- Impact Overview: KPI cards with trend percentages

### E. Community Spotlight (Trending Jaago Voices — Weekly)
- "🔥 Top Discussions This Week" badge
- 3 trending discussion posts (auto-picked by upvote count from last 7 days via cron)
- Each card: avatar, name, organization/college, upvotes, threaded reply count, pillar tag, flair
- Shows both idea pitches AND active discussions
- "View All Discussions →" link → opens full Jaago Voices (Reddit-style) page

### F. Active Missions
- 3 mission cards with pillar tag, title, location, dates, volunteer progress bar, "Join Mission →"
- "View All Missions →" link

### G. Hall of Fame — JAAGO Legends
- "Legends of the Year 2026-27" — Top 4-5 by yearly score (resets every August)
- Each: photo, name, branch, score, hours, missions, personal quote, "JAAGO Legend" badge

### H. Submission Gallery & Real Stories
- 2×3 image grid from recent event submissions (lightbox on click)
- 3 impact story cards: "From Classrooms to Confidence", etc. with "Read Full Story →"

### I. Pledge Wall & Donate Section
- **Left:** Pledge cards with horizontal scroll + "Take a Pledge →" button
- **Right (orange bg):** "HELP WITH WHAT YOU HAVE" — Books, Clothes, Stationery, Saplings. QR code, phone number, "Become a Donor →". Total donors counter.

### J. CTA Banner & Footer
- "Join 800+ JAAGO volunteers" CTA with "Join JAAGO Now →"
- Footer: Quick links, 8 pillars, contact, social icons, WhatsApp group link, language toggle

---

# PART 4 — MEMBER DASHBOARD (After Login)

**Renamed from "Student" to "Member"** — because locals, professionals, and anyone can join JAAGO.

## 4.1 Sidebar Navigation

| Icon | Label | Notes |
|------|-------|-------|
| 🏠 | **Dashboard** | Home — score, record, upcoming |
| 🚀 | **Missions** | Browse, join, track missions |
| 🎯 | **Events & Activities** | Register for competitions, quizzes, drives |
| 🧠 | **Brain Arena** | Math Sprint Duels, Riddle of the Day, Solo Sprints |
| 💬 | **Jaago Voices** | Reddit-style discussion forum (red notification dot) |
| 🚨 | **JAAGO SOS** | Respond to emergencies (red badge if active) |
| 📜 | **My Certificates** | Download earned certificates |
| 🏆 | **Leaderboard** | Monthly / Yearly / By-Pillar rankings |
| 🎁 | **Donate Items** | Log donated items, earn points |
| 🗺️ | **Impact Map** | Personal contribution pins |
| ⚙️ | **Settings** | Profile, password, language, notifications |

**Below sidebar:** Certificate previews (last 2-3) + rotating motivational quote

**Badges:** Shown as a **button** ("🏅 View All Badges →") — not a prominent section. Clicking opens a modal/page with earned + locked badges.

## 4.2 Main Dashboard Content

### Welcome Banner
```
Welcome back, [Name]! 👋
You've made a difference [X] times. Keep going.

[ Show My ID QR ] [ Log Offline Hours ]
```

### Exam Freeze Banner (Conditional — admin sets dates)
```
📚 Exam Season Active — Activities paused. Streak frozen. 🔥 Resume: [date]
```

### Row 1: Three Main Cards

| Card | Contents |
|------|----------|
| **JAAGO Score** | Circular ring (420/500), Badge tier, Rank (#12), Streak (🔥 6 weeks), +40 pts this week, Progress to next badge. **"View Breakdown →"** opens category-wise score page. |
| **Mission Record** | 14 Missions, 38 Verified Hours, breakdown by pillar (6 Education, 5 Environment, 2 Relief, 1 Awareness). "📥 Download JAAGO Record" button. |
| **Impact Contribution** | 31 Children Reached, 42 Trees Planted, 18 Teaching Sessions, 2 Blood Donations. Mini Leaflet map with personal pins. |

### Row 2: Badges Button + Instagram Share
- "🏅 View All Badges →" button that opens full badge page (earned colored, locked greyed)
- "Share to Instagram Story →" card

### Row 3: Three Columns

| Column | Contents |
|--------|----------|
| **Recent Missions** | 3 completed missions with score earned. "View Full History →" |
| **Upcoming For You** | 2-3 recommended events/missions with action buttons |
| **8-Pillar Radar Chart** | Spider chart showing balance across 8 pillars |

## 4.3 Profile Completion (Settings Page)

On first login, member provides 40-50% data. In Settings, they can complete their full profile over time:

| Field | Required at Signup | Complete Later |
|-------|:-:|:-:|
| Name | ✅ | — |
| Google Email | ✅ | — |
| Profile Pic | ✅ (from Google) | Can change |
| Mobile No | ✅ | — |
| Profession | ✅ | — |
| College (if student) | ✅ | — |
| Branch/Degree (if student) | ✅ | — |
| Regd No (if student) | ✅ | — |
| Bio | ❌ | ✅ |
| Blood Group | ❌ | ✅ (for SOS) |
| Skills/Interests | ❌ | ✅ |
| Address/Area | ❌ | ✅ |
| LinkedIn/Social | ❌ | ✅ |

---

# PART 5 — ADMIN DASHBOARD

## 5.1 Two Admin Tiers

| Tier | Who | Security | Access |
|------|-----|----------|--------|
| **Main Admin** | President / Core Lead (1-2 people) | Google OAuth + Password + Face Verification | FULL control over entire platform |
| **Local Admin** | Media team (Uploads) & Event Managers (Attendance) (5-8 people) | Google OAuth + Password | Can VIEW data + SUBMIT requests + SCAN QRs. Cannot change core settings. |

**Local Admin workflow:** 
1. **Media Team:** Submits a request ("Upload this poster") → appears in Main Admin's approval queue → Main Admin clicks ✅ Approve.
2. **Event Managers:** Open "QR Scanner" tab on mobile → scan volunteer phones → attendance & points auto-assigned instantly.

## 5.2 Sidebar Navigation

| Icon | Label | Main Admin | Local Admin |
|------|-------|:---:|:---:|
| 📊 | **Overview** | ✅ | ✅ (read-only KPIs) |
| 🚀 | **Manage Missions** | ✅ Full CRUD | ✅ Create (pending approval) |
| 🎯 | **Manage Events** | ✅ Full CRUD | ✅ Create (pending approval) |
| 👥 | **Members & Volunteers** | ✅ Full access | ✅ View only |
| ✅ | **Verification Queue** | ✅ Approve/Reject | ✅ View + flag |
| 🚨 | **JAAGO SOS Control** | ✅ Trigger/Resolve | ❌ No access |
| 🎁 | **Donations Management** | ✅ Full | ✅ View |
| 📝 | **AI-Flagged Content** | ✅ Review AI-flagged + community-reported posts | ✅ Flag only |
| 📜 | **Certificates Generator** | ✅ Generate + Send | ✅ Submit batch (approval needed) |
| 🏆 | **Hall of Fame Settings** | ✅ Configure + Reset | ❌ |
| 📈 | **Analytics** | ✅ Full | ✅ View only |
| 🖼️ | **Hero & Poster Manager** | ✅ Full CRUD | ✅ Submit (approval needed) |
| ⚙️ | **Platform Settings** | ✅ Full | ❌ |
| 📋 | **Local Admin Requests** | ✅ Approve/Reject queue | N/A (they see their own request status) |

## 5.3 Overview Page

### Row 1: 5 KPI Cards
812 Total Members | 42 Active Missions | 156 Events Conducted | 38,400 Volunteer Hours | 1,200+ Items Donated (all with trend badges)

### Row 2: Verification Queue + SOS Control Panel
- **Verification Queue (red badge with count):** Pending hours verification, photo proofs, donation approvals, AI-flagged posts (only the ~1% that failed AI check or got 3+ community reports)
- **SOS Control:** Toggle ON/OFF, select type, write message, activate

### Row 3: Activity Engagement Treemap + Page & Feature Analytics
- **Treemap:** Rectangle sizes = participant count per category (Education, Environment, Health, Competitions, Quiz, Arts, Relief, Awareness)
- **Page Analytics (horizontal bars):** Most visited pages sorted descending (Events Page 2,340 → Donate Page 480)

### Row 4: Engagement Heatmap + Activity Feed
- **Day × Hour Heatmap:** When members are most active (helps schedule announcements)
- **Recent Activity Feed:** Timeline of all platform actions

### Row 5: Quick Actions
[ Create Mission ] [ Create Event ] [ Upload Poster ] [ Generate Certificates ] [ Export NAAC Report ]

## 5.4 Calendar Month Filter
- Available in Overview, Analytics, and all data views
- Dropdown: "📅 Oct 2026 ▼" — selecting a month filters ALL data on the page to that month only
- Can also select "This Semester" or "This Year"

## 5.5 Hero & Poster Manager (Admin-Exclusive Page)

| Feature | How It Works |
|---------|-------------|
| **Upload poster** | Upload image + set title, description, event link |
| **Set order** | Drag-and-drop to reorder carousel slides |
| **Mark as LIVE** | Toggle "🟢 LIVE" badge on a poster — it automatically moves to position 1 |
| **Update event details** | Each poster links to an event detail page. Admin can update venue, contact person, timings IN REAL-TIME without redeploying |
| **Archive** | Move old posters to "Past" — they disappear from carousel |

## 5.6 Jaago Voices — Reddit-Style Discussion Platform

Jaago Voices is not a simple comment box. It is a **full Reddit-style discussion platform** where members, organizations, NGOs, colleges, and welfare communities can pitch ideas, debate solutions, vote, and hold threaded discussions — making the website interactive and collaborative, not just one-way information display.

### 5.6.1 Core Features (Everything Reddit Has)

| Feature | How It Works in JAAGO |
|---------|----------------------|
| **Idea Posts** | Any member can pitch an idea (text + optional image). Example: "Let's organize a blood donation camp at SUM Hospital next month." |
| **Threaded Discussions** | NOT flat comments — each reply can be replied to, creating **nested threads** like Reddit. Discussions branch out into sub-topics naturally. |
| **Upvote / Downvote** | Every post and reply can be upvoted (▲) or downvoted (▼). Net score determines visibility and ranking. 1 vote per user per post (DB constraint). |
| **Flairs / Tags** | Posts are tagged with pillar-based flairs: 🌱 Environment, 📚 Education, 🩺 Health, 🏘️ Village Dev, 💡 Idea Pitch, 🗳️ Poll, 📢 Announcement, 🤝 Collaboration |
| **Sort Options** | Sort feed by: 🔥 Hot (upvotes × recency), 🆕 New, 🏆 Top (all time / this week / this month), 💬 Most Discussed |
| **User Identity** | Each post shows: avatar, name, **organization/college tag** (e.g., "SOA ITER", "Red Cross Odisha", "Sundarpada Community"), and member badge tier |
| **Organization Discussions** | Different orgs/colleges can comment on the SAME idea thread — creating cross-org collaboration. Example: "Red Cross Odisha" replies to an ITER student's blood camp idea with logistics suggestions. |
| **Polls** | Members can create polls within posts (e.g., "Should the next event be a Plantation Drive or a Health Camp?"). Votes are live, results shown as bar chart. |
| **Bookmarks / Save** | Members can bookmark interesting discussions to revisit later |
| **Share** | Share post link externally (WhatsApp, Instagram story) |
| **Award / Highlight** | Admin can pin "🏅 Best Idea of the Week" — pinned at top of feed |

### 5.6.2 Post Structure

```
┌────────────────────────────────────────────────────────┐
│  ▲ 124  💡 Idea Pitch                    🏷️ Education  │
│  ▼                                                     │
│  Ananya Patnaik · SOA ITER, CSE 3rd Year · 🎯 Contributor │
│  Posted 6 hours ago                                    │
│                                                        │
│  "Free Coding Bootcamp for Slum Children"              │
│                                                        │
│  I've been teaching Python to kids at Sundarpada for   │
│  3 months. What if JAAGO organizes a proper 2-week     │
│  coding bootcamp with laptops? We could partner with   │
│  local tech companies for sponsorship...               │
│                                                        │
│  [📷 Image attached]                                   │
│                                                        │
│  💬 32 replies  |  👁️ 890 views  |  🔖 Save  |  📤 Share │
│                                                        │
│  ├─ Rohan Mishra · Red Cross Odisha · 🔥 Active        │
│  │  "Great idea! We can provide the venue at our..."   │
│  │  ▲ 45  ▼    💬 Reply                               │
│  │                                                     │
│  │  ├─ Srishti Nanda · SOA Biotech · 🌟 Awakened      │
│  │  │  "I can volunteer as a mentor for the HTML..."   │
│  │  │  ▲ 12  ▼    💬 Reply                            │
│  │                                                     │
│  ├─ Dr. Meena · SOA Faculty · 🏫 Verified Faculty     │
│  │  "I'll coordinate with the CS department for..."    │
│  │  ▲ 67  ▼    💬 Reply                               │
└────────────────────────────────────────────────────────┘
```

### 5.6.3 Zero-Admin AI Moderation System (3 Layers)

**No manual admin approval queue.** All moderation is automated.

#### Layer 1: The 5-Second AI Gatekeeper (Pre-Publish)

When a member clicks "Submit Post", the button shows a spinner: *"🤖 Checking community guidelines..."*

```
MEMBER clicks "Post" →
    ┌─────────────────────────────────────┐
    │  Supabase Edge Function             │
    │  `moderate-post`                    │
    │                                     │
    │  1. TEXT CHECK                       │
    │     Google Perspective API (FREE)    │
    │     Detects: toxicity, insults,     │
    │     profanity, threats              │
    │     Score > 0.7 = FLAGGED           │
    │                                     │
    │  2. IMAGE CHECK (if attached)       │
    │     Gemini 1.5 Flash API            │
    │     Prompt: "Does this image        │
    │     contain NSFW, violence, or      │
    │     offensive material?"            │
    │     YES = FLAGGED                   │
    │                                     │
    │  RESULT:                            │
    │  ✅ SAFE → Insert into DB → LIVE    │
    │  ❌ UNSAFE → Return error to user   │
    └─────────────────────────────────────┘
```

**If SAFE:** Post appears in the Jaago Voices feed instantly.
**If UNSAFE:** User sees: *"⚠️ Your content violates JAAGO's community guidelines. Please revise and try again."*

#### Layer 2: Community Auto-Hide (Post-Publish)

AI can miss local slang (Odia/Hindi). The community catches the rest.

- Every post and reply has a **"🚩 Report"** button
- A Supabase Database trigger: **If a post gets 3 reports from 3 different users**, its status auto-changes to `hidden = true`
- Post disappears from the live feed instantly
- ONLY THEN does it appear in the Admin's "AI-Flagged Content" dashboard (admins review ~1% of total posts instead of 100%)

#### Layer 3: Auto-Timeout Penalty System

To prevent members from repeatedly trying to bypass the AI:

| Violation | Auto-Penalty |
|-----------|-------------|
| 3 AI-rejected posts in 1 day | Account muted for 24 hours (cannot post or reply) |
| 5 community-reported posts (lifetime) | Account muted for 7 days + admin notification |
| 10 community-reported posts (lifetime) | Account permanently banned from Jaago Voices |

### 5.6.4 Rate Limits

| Action | Limit |
|--------|-------|
| New posts per member per day | 5 |
| Replies per member per hour | 10 |
| Upvotes/Downvotes | 1 per user per post (DB unique constraint) |
| Reports | 1 per user per post |
| Polls per member per week | 2 |

### 5.6.5 Admin's Role (Minimal)

Admins do NOT manually approve every post. They only:
- Review AI-flagged + community-reported posts (~1% of traffic)
- Pin "🏅 Best Idea of the Week" to the top
- Ban/unban users if needed
- Create official announcements (pinned posts with 📢 flair)

---

# PART 6 — TEACHER / ORGANIZATION DASHBOARD

Read-only analytics portal. No edit capabilities.

## 6.1 Sidebar

📊 Impact Overview | 🗺️ Live Impact Map | 📈 Analytics & Reports | 🖼️ Mission & Event Gallery | 📜 Verified Records | 🌐 SDG Alignment | 📥 Download Reports

## 6.2 Calendar Month Filter
Same as admin — dropdown "📅 2026-27 ▼" with month selector. Selecting "Aug" shows only August data across all charts and tables.

## 6.3 Key Content

| Section | What It Shows |
|---------|-------------|
| **6 KPI Cards** | People Reached, Volunteers, Trees, Hours, Health Camps, Villages (with semester trends) |
| **Live Impact Heatmap** | Leaflet map with colored cluster pins + popups |
| **Impact by Pillar** | Polar Area Chart (Nightingale Rose) — each petal = pillar hours |
| **Volunteer Growth** | Gradient area chart with milestone markers (Blood Camp, Plantation Drive) |
| **UN SDG Alignment** | SDG icons mapped to JAAGO pillars + "Download NAAC Report (PDF)" |
| **Mission & Event Gallery** | 2×2 photo grid from recent missions |
| **Verified Achievements Table** | Sortable/filterable by Branch, Year, Pillar + Export to Excel/PDF |
| **SROI** | ₹18,45,000 societal value breakdown |

## 6.4 SOA Faculty Shortlist
If a teacher logs in with an SOA-affiliated email or selects "SOA ITER" during signup, they automatically get a filtered view showing only SOA student data (not external community members). Useful for internal reporting.

---

# PART 7 — CORE SYSTEMS

## 7.1 JAAGO Score System

### Earning Table

| Action | Points | Category |
|--------|-------:|----------|
| Complete onboarding | +50 | Onboarding |
| Attend/participate in event | +30 | Events |
| Win competition (1st/2nd/3rd) | +100/+75/+50 | Events |
| Submit to competition | +15 | Events |
| Published blog post | +40 | Content |
| Community post with 10+ upvotes | +20 | Content |
| Complete weekly quiz | +15 | Events |
| Win Math Sprint Duel (1v1) | +25 | Brain Games |
| Complete Solo Math Sprint | +15 | Brain Games |
| Solve Riddle of the Day | +10 | Brain Games |
| 7-day Riddle Streak | +30 (bonus) | Brain Games |
| Win Classroom Math Battle (Top 3) | +50/+30/+20 | Brain Games |
| Take a pledge | +10 | Engagement |
| Verified volunteer hour | +5/hour | Missions |
| Refer new member | +25 | Growth |
| Complete verified mission | +25 | Missions |
| Become mission team leader | +50 | Leadership |
| Lead successful mission | +75 | Leadership |
| Submit verified impact report | +20 | Missions |
| Complete long-term project | +100 | Leadership |
| Verified item donation | +15 | Donations |

### Badge Tiers

| Badge | Points | Reward |
|-------|-------:|--------|
| 🌱 Seedling | 0 | Just joined |
| 🌟 Awakened | 50 | Digital badge |
| 🔥 Active | 150 | Profile highlight |
| 🎯 Contributor | 300 | Featured on "Top Contributors" |
| 🧑‍🏫 Mentor | 500 | Digital QR-verified certificate |
| 💎 JAAGO Gem | 750 | Branded merch (t-shirt) + certificate |
| 👑 Legend | 1000+ | Medal/Trophy + Merch + Certificate + Hall of Fame |

### "View Breakdown →" Page
Clicking opens a detailed category-wise view:
- 🌱 Environment (85 pts) — lists each action
- 📚 Education (140 pts) — lists each action
- 🩺 Health (45 pts) — etc.
- Progress bar to next badge with percentage

## 7.2 Hall of Fame — Yearly Reset

| Display | Reset Cycle | Where |
|---------|------------|-------|
| **🏆 Legends of the Year 2026-27** | Resets every August 1st | Landing page (prominent) |
| **👑 All-Time Legends** | Never resets | Separate page (permanent) |
| **🌟 Rising Star** | Resets each semester | Landing page (special card for top 1st-year) |

## 7.3 JAAGO SOS — Universal Emergency Beacon

| SOS Type | Example |
|----------|---------|
| 🩸 Blood Emergency | SUM Hospital needs O- blood |
| 🌊 Disaster Relief | Cyclone/flood volunteers needed |
| 📦 Emergency Drive | "50 blankets needed tonight" |
| 🚨 Campus Emergency | Urgent volunteer mobilization |
| 🩺 Health Shortage | "Need 10 more health camp volunteers NOW" |

Admin toggles SOS ON → red banner appears across ALL pages via Supabase Realtime → email blast to relevant members → members tap "I'm ready" → admin resolves → banner disappears.

## 7.4 QR Attendance Verification (Local Admin Flow)

To prevent fake check-ins and proxy attendance, the process is handled securely in person by the Event Managers (Local Admins):

1. **Member App:** The volunteer opens their JAAGO dashboard and taps "Show My ID QR".
2. **Local Admin App:** The Event Manager opens their Local Admin dashboard, taps "Mark Attendance", which activates their phone/tablet camera.
3. **Rapid Scan:** The Local Admin scans the volunteer's QR code at the venue. 
4. **Automation:** The system instantly verifies the member, marks them "Present" for that active event, and auto-awards the specific JAAGO Score points. 
*(This process takes less than 3 seconds per volunteer, allowing massive crowds to be checked in instantly without paperwork).*

## 7.5 Trilingual System (EN / हिंदी / ଓଡ଼ିଆ)

- Library: `next-intl`
- Translation files: `en.json`, `hi.json`, `or.json`
- Toggle in navbar: 🌐 EN ▼
- Fonts: Noto Sans Odia + Noto Sans Devanagari

## 7.6 Donation System

| Location | What Shows |
|----------|-----------|
| **Landing Page** | QR + phone + "Help with books, clothes, saplings" + total donors |
| **Member Dashboard** | Sidebar "Donate Items" → form to log items → +15 JAAGO Score per verified donation |
| **Admin Dashboard** | Verify/approve donations, track inventory |
| **Live Impact** | "Total Donors: 342+" counter with "Donate Now →" |

## 7.7 Notification / Email System

| Trigger | Email |
|---------|-------|
| Welcome | "Welcome to JAAGO! Here's how to start." |
| Event Registration | "You're registered for [Event]." |
| Mission Reminder (24h before) | "Your mission is tomorrow." |
| Competition Winner | "🏆 Congratulations! You won!" |
| Certificate Ready | "Download your certificate." |
| SOS Alert | "🚨 EMERGENCY: [type] at [location]" |
| Weekly Digest | "This week at JAAGO: [summary]" |

Provider: **Resend (free — 3,000 emails/month)**

## 7.8 Math Sprint Duels & Brain Challenges

### Mode 1: Solo Sprint
- 20 math problems in 60 seconds
- Difficulty auto-scales: 3 correct in a row → harder tier; 2 wrong → easier tier
- Categories: Arithmetic, Algebra, Geometry, Logic
- End screen: "Your speed: 14/20 in 58 sec | Campus Rank: #34"
- **+15 JAAGO Score** for completing a sprint

### Mode 2: 1v1 Duel (Real-time via Supabase Realtime)

```
┌──────────────────┬──────────────────┐
│   YOU (Aditya)   │   OPPONENT       │
│   Score: 7       │   Score: 5       │
│   ████████░░     │   █████░░░░░     │
│                  │                  │
│   Q8: 17 × 13   │   Waiting...     │
│   [___] Submit   │                  │
│                  │                  │
│   ⏱️ 0:34       │   ⏱️ 0:34       │
└──────────────────┴──────────────────┘
```

- Both players see the same question simultaneously (synced via Supabase Realtime)
- First to answer correctly gets the point
- Best of 10 questions wins
- **+25 JAAGO Score** for winning, **+10** for participating
- **Shareable result card:** "I beat @Rohan 7-4 in JAAGO Math Sprint! 🧠🔥" → drives viral sharing on WhatsApp/Instagram

### Mode 3: Classroom Battle (Teacher-initiated)
- Teacher creates a "Math Battle Room" from their dashboard with a unique room code
- Up to 50 students join with the room code
- Live leaderboard projected on classroom screen via Supabase Realtime
- Top 3 get bonus JAAGO points + digital certificate
- Questions randomized per student to prevent copying from neighbors

### Question Bank
Questions stored as a JSON/DB table with fields: `question`, `options[]`, `answer`, `difficulty (1-5)`, `category`. Admins can add new questions from the Admin dashboard.

## 7.9 Riddle of the Day

Every day at 8:00 AM IST, a new riddle auto-publishes on the Member Dashboard.

### Riddle Types

| Type | Example | Animation |
|------|---------|-----------|
| **Logic Puzzle** | "I speak without a mouth and hear without ears. What am I?" | Text appears letter-by-letter (typewriter effect) |
| **Visual Riddle** | A scrambled/blurred image that slowly reveals as user types correct hints | CSS blur filter reduces on correct guesses |
| **Math Riddle** | "What number do you get when you multiply all digits on a phone's number pad?" | Numbers float in with bounce animation |
| **Pattern Riddle** | "What comes next: 1, 1, 2, 3, 5, 8, ?" | Each number drops in with staggered Framer Motion animation |

### Gamification

| Condition | Points |
|-----------|-------:|
| Solve within 1 minute | +10 |
| Solve within 5 minutes | +5 |
| Solve anytime that day | +2 |
| 7-day solve streak | +30 bonus + "🧠 Brain Champion" badge |

### Sharing & Virality
- After solving (or failing), a **"Share this Riddle"** button generates a card for WhatsApp/Instagram: "Today's JAAGO Riddle stumped me! Can you solve it? 🤔"
- **Wrong answer:** Shake animation on the input + playful "Try again! 😅"
- **Correct answer:** Confetti explosion animation (Framer Motion) + "+10 Points!" toast

### Tech Implementation
- Riddles stored in Supabase `riddles` table with a `publish_date` column
- A Supabase scheduled function picks the next riddle at 8 AM IST daily
- All animations via **Framer Motion** (already in tech stack)

---

# PART 8 — SECURITY & RATE LIMITING

| Threat | Defense | Cost |
|--------|---------|------|
| DDoS / Bot flood | Cloudflare Free (CDN + WAF) | ₹0 |
| Bot signups | Cloudflare Turnstile (reCAPTCHA) on ALL forms | ₹0 |
| Fake email accounts | Google OAuth required (real Gmail verified) | ₹0 |
| SQL Injection | Supabase RLS — no raw SQL from frontend | ₹0 |
| Brute force login | Rate limit: 30 accounts/min | ₹0 |
| Jaago Voices spam | 3-Layer AI moderation: Perspective API + Gemini Vision + Community reports. 5 posts/day, 10 replies/hour | ₹0 |
| Upvote manipulation | 1 upvote per user per post (enforced by DB unique constraint) | ₹0 |
| NSFW/offensive images | Gemini 1.5 Flash image check on every upload | ₹0 (free tier) |
| XSS attacks | React auto-escaping + DOMPurify for rich text | ₹0 |
| Unauthorized admin access | Main Admin: Google OAuth + Password + Face verification | ₹0 |
| Local admin abuse | Submit-only access — main admin approves everything | ₹0 |
| File upload abuse | Supabase Storage policies — jpg/png/pdf only, 5MB max | ₹0 |
| API abuse | Cloudflare rate limiting + Edge middleware | ₹0 |
| **Online Competition Cheating** | **JAAGO Exam Shield** (see below) | ₹0 |

### JAAGO Exam Shield — Online Competition Anti-Cheat System

When a member enters an online competition (Math Sprint, Quiz, etc.), the system activates full-screen lockdown mode.

```
┌─────────────────────────────────────────────────┐
│  JAAGO Online Competition — Math Sprint Round 2  │
│  ⏱️ Time Remaining: 04:32                       │
│  ⚠️ FULL SCREEN MODE ACTIVE                     │
│  ⚡ Tab switches detected: 0/3                   │
│                                                   │
│  Q7. If 3x + 7 = 22, what is x?                 │
│                                                   │
│  ○ 3    ○ 5    ○ 7    ○ 15                       │
│                                                   │
│  [Submit Answer]                                  │
│                                                   │
│  🔒 Exiting full screen will FREEZE your screen  │
│     for 30 seconds while timer keeps running      │
└─────────────────────────────────────────────────┘
```

#### Violation Rules

| Violation | Penalty | Tech Implementation |
|-----------|---------|---------------------|
| Exit fullscreen (Esc / F11) | **Screen locks for 30 sec**, timer keeps running. User sees "⚠️ Please return to fullscreen. Time penalty: 30s" | `document.fullscreenElement` event listener |
| Switch tab (Alt+Tab / Cmd+Tab) | Warning 1 & 2: yellow alert. **3rd switch: 30-sec freeze** | `document.visibilitychange` event listener |
| 4th tab switch | **Auto-submit** exam with whatever answers completed | Server-side flag |
| Copy-paste attempt | **Clipboard blocked** inside exam window | `onpaste`, `oncopy` event prevention |
| Right-click | **Disabled** during exam | `oncontextmenu` event prevention |
| DevTools opened (F12) | **Warning + logged** | Detect window resize inconsistency |

#### Room-Based Proctoring (Physical Classrooms)

- Admin creates a competition → sets a unique **Room Code** (e.g., `JAAGO-MATH-2026`)
- Students in a physical classroom enter the room code → all timers start simultaneously
- Each student receives **randomized question order** (same question set, different sequence) so copying from the person sitting next to them is useless
- Timer is **server-side** (Supabase Edge Function timestamp validation), NOT browser-side — students cannot manipulate it
- Results auto-submit when server timer expires, regardless of client state

**Cost: ₹0** — Pure frontend JavaScript + Supabase Edge Functions.

**Total security cost: ₹0**

---

# PART 9 — BUDGET SUMMARY

| Item | Monthly | Yearly |
|------|--------:|-------:|
| Supabase Pro (DB, Auth, Storage, API) | ₹2,100 | ₹25,200 |
| Hostinger Domain (soajaago.com) | ₹75 | ₹900 |
| Cloudflare Pages (Frontend hosting) | ₹0 | ₹0 |
| Cloudflare Security (CDN, WAF, DDoS) | ₹0 | ₹0 |
| Google OAuth (Sign-in) | ₹0 | ₹0 |
| Resend (3,000 emails/month) | ₹0 | ₹0 |
| All libraries (Next.js, Tailwind, Recharts, Leaflet) | ₹0 | ₹0 |
| Brain Arena (Math Sprints, Riddles, Duels) | ₹0 | ₹0 |
| JAAGO Exam Shield (Anti-Cheat) | ₹0 | ₹0 |
| Claude Opus (1 month dev) | — | ₹2,000 |
| **TOTAL YEAR 1** | | **₹28,100** |
| **Run cost after Year 1** | **₹2,175/mo** | **₹26,100/yr** |

### Capacity at This Budget

| Resource | Limit | JAAGO 3K Users | Headroom |
|----------|-------|---------------|----------|
| Cloudflare Bandwidth | **Unlimited** | Any amount | ♾️ |
| Supabase Database | 8GB | ~500MB | 94% free |
| Supabase Storage | 100GB | ~5GB (1K images) | 95% free |
| Supabase MAU | 100,000 | 3,000 | 97% free |
| Resend Emails | 3,000/month | ~2,500/month | 17% free |

---

# PART 10 — FUTURE SCOPE (Not in 40-Day Build)

| Feature | Provider | Cost | When |
|---------|----------|------|------|
| WhatsApp Reminders | MSG91 | ~₹500/mo | After 2-3 months |
| SMS Alerts | MSG91 | ~₹400/mo | If WhatsApp isn't enough |
| Online Payments | Razorpay | 2% per txn | When JAAGO has formal finance |
| Mobile App | React Native | Dev time only | After web is stable |
| AI Chatbot ("Ask JAAGO") | Gemini API | ~₹500/mo | Phase 2 |

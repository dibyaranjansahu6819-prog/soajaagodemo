"""Which pages the public "track" endpoint counts. Anything else is refused, so a stranger cannot make up pages or fill the
table. The value is the name the admin "Most visited pages" chart shows (mockData.ts PAGE_ANALYTICS)."""

ROUTES = {
    "home": "Home",
    "events": "Events Page",
    "missions": "Missions Page",
    "community": "Community (Voices)",
    "leaderboard": "Leaderboard",
    "impact": "Impact Dashboard",
    "certificates": "Certificates",
    "donate": "Donate Page",
    "gallery": "Gallery",
    "videos": "Videos",
    "legends": "Legends",
    "about": "About",
    "why": "Why JAAGO",
}
WINDOW_DAYS = 30  # the chart shows the last 30 days
TOP = 10

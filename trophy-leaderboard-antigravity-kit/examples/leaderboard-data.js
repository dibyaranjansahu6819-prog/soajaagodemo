// Sample data based on Trophy's documented LeaderboardRanking shape.
// Replace these values with your own users and scores.

export const rankings = [
  {
    userId: "user-001",
    rank: 1,
    userName: "Aarav Sharma",
    byline: "Level 12 · Diamond",
    value: 2500,
    displayed: true,
  },
  {
    userId: "user-002",
    rank: 2,
    userName: "Ishita Das",
    byline: "Level 10 · Platinum",
    value: 2180,
    displayed: true,
  },
  {
    userId: "user-003",
    rank: 3,
    userName: "Rohan Patel",
    byline: "Level 9 · Gold",
    value: 1940,
    displayed: true,
  },
  {
    userId: "user-004",
    rank: 4,
    userName: "Meera Singh",
    byline: "Level 8 · Gold",
    value: 1760,
    displayed: true,
  },
  {
    userId: "user-005",
    rank: 5,
    userName: "You",
    byline: "Level 7 · Silver",
    value: 1590,
    displayed: true,
  },
  {
    userId: "user-006",
    rank: 6,
    userName: "Kabir Mohanty",
    byline: "Level 6 · Silver",
    value: 1420,
    displayed: true,
  },
  {
    userId: "user-007",
    rank: 7,
    userName: "Ananya Roy",
    byline: "Level 5 · Bronze",
    value: 1280,
    displayed: true,
  },
];

export const podiumRankings = rankings.slice(0, 3);

export const currentUserId = "user-005";

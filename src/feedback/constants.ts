// Shared form constants stay independent of server-side schema construction.
export const FEEDBACK_COMMENT_LIMIT = 2000;
export const ratingFields = [
  "navigationRating",
  "scenarioClarityRating",
  "interactionRating",
  "readabilityRating",
  "satisfactionRating",
] as const;

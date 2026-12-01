import { z } from "zod";

import { FEEDBACK_COMMENT_LIMIT } from "./constants";

export { FEEDBACK_COMMENT_LIMIT, ratingFields } from "./constants";

const rating = z.number().int().min(1).max(5);

export const feedbackInputSchema = z.strictObject({
  attemptId: z.uuid(),
  navigationRating: rating,
  scenarioClarityRating: rating,
  interactionRating: rating,
  readabilityRating: rating,
  satisfactionRating: rating,
  technicalProblem: z.boolean(),
  comments: z.string().max(FEEDBACK_COMMENT_LIMIT).trim().optional(),
  consent: z.literal(true),
  language: z.enum(["en", "ar"]),
});

export type FeedbackInput = z.infer<typeof feedbackInputSchema>;

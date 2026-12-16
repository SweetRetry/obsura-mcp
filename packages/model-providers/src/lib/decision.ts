import { z } from "zod"

export const MAX_QUESTIONS = 1000

const MAX_ANSWER_BYTES = 1_500_000

const instructions = z.string().trim().min(1)

const QUESTION_KEY = /^[A-Za-z0-9_-]{1,64}$/

const optionKeyIssue = (key: string) =>
  key.length < 1 || key.length > 128
    ? "must be 1 to 128 characters"
    : key !== key.trim()
      ? "must not start or end with a space"
      : /\p{Cc}/u.test(key)
        ? "must not hold control characters"
        : null

const keyed = <T extends z.ZodType>(
  value: T,
  [min, max]: [number, number],
  what: string,
  issueOf: (key: string) => string | null
) =>
  z.record(z.string(), value).superRefine((record, ctx) => {
    const keys = Object.keys(record)
    if (keys.length < min || keys.length > max)
      ctx.addIssue({ code: "custom", message: `takes ${min} to ${max} ${what}` })
    for (const key of keys) {
      const message = issueOf(key)
      if (message) ctx.addIssue({ code: "custom", path: [key], message: `key ${message}` })
    }
  })

const question = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("noul"),
    instructions,
    criteria: z
      .strictObject({ true_description: z.string(), false_description: z.string() })
      .partial()
      .optional(),
  }),
  z.strictObject({
    type: z.literal("choice"),
    instructions,
    criteria: keyed(z.string(), [2, 255], "options", optionKeyIssue),
  }),
  z.strictObject({
    type: z.literal("score"),
    instructions,
    criteria: z.array(z.string().trim().min(1)).min(2).max(255),
  }),
])

export const questionsSchema = keyed(question, [1, MAX_QUESTIONS], "questions", (key) =>
  QUESTION_KEY.test(key) ? null : "must be 1 to 64 of A-Z a-z 0-9 _ -"
)

export type Questions = z.infer<typeof questionsSchema>

export type QuestionType = Questions[string]["type"]

const confidence = z.number()

const answer = z.discriminatedUnion("type", [
  z.object({ type: z.literal("noul"), noul: z.number(), confidence }).catchall(z.json()),
  z
    .object({
      type: z.literal("choice"),
      choice: z.string(),
      probabilities: z.record(z.string(), z.number()),
      confidence,
    })
    .catchall(z.json()),
  z
    .object({
      type: z.literal("score"),
      score: z.number(),
      probabilities: z.record(z.string(), z.number()),
      legend: z.record(z.string(), z.string()),
      confidence,
    })
    .catchall(z.json()),
])

export const answersSchema = z.record(z.string(), answer)

export type Answers = z.infer<typeof answersSchema>

const OPTION_BYTES = 48
const QUESTION_BYTES = 160

export function answerBytesOf(questions: Questions) {
  return Object.values(questions).reduce((sum, { type, criteria }) => {
    if (type === "noul") return sum + QUESTION_BYTES
    const options = Array.isArray(criteria) ? criteria : Object.keys(criteria)
    const legend = type === "score" ? criteria.join("").length : 0
    return sum + QUESTION_BYTES + OPTION_BYTES * options.length + legend
  }, 0)
}

export const answersFit = (questions: Questions) => answerBytesOf(questions) <= MAX_ANSWER_BYTES

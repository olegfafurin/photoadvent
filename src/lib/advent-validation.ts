import { z } from "zod";

export const AdventDaySchema = z.object({
  day: z.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  photo: z.string().min(1),
  country: z.string().nullable(),
  winners: z.array(z.string().min(1)),
}).passthrough().superRefine((day, ctx) => {
  if (new Set(day.winners).size !== day.winners.length) {
    ctx.addIssue({
      code: "custom",
      message: "Duplicate winners in day " + day.day,
    });
  }
});

export const AdventQuizSchema = z.object({
  title: z.string(),
  subtitle: z.string(),
  seasonLabel: z.string(),
  hostHandle: z.string(),
  totalDays: z.number().int().positive(),
  players: z.record(z.string(), z.unknown()),
  days: z.array(AdventDaySchema),
}).passthrough().superRefine((data, ctx) => {
  const dayNumbers = data.days.map(d => d.day);

  if (new Set(dayNumbers).size !== dayNumbers.length) {
    ctx.addIssue({
      code: "custom",
      message: "Duplicate day numbers",
    });
  }

  for (const day of data.days) {
    if (day.day > data.totalDays) {
      ctx.addIssue({
        code: "custom",
        message: `Day ${day.day} exceeds totalDays`,
      });
    }
  }
});

export type ValidatedAdventData = z.infer<
  typeof AdventQuizSchema
>;

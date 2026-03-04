import z from "zod";

import { WeekDay } from "../generated/prisma/enums.js";

export const ErrorSchema = z.object({
	message: z.string(),
	code: z.enum([
		"INVALID_REQUEST",
		"INVALID_PARAMETERS",
		"INVALID_BODY",
		"INVALID_QUERY",
		"INVALID_PATH",
		"INVALID_HEADERS",
		"UNAUTHORIZED",
		"NOT_FOUND",
		"INTERNAL_SERVER_ERROR",
	]),
});

export const WorkoutPlanSchema = z.object({
	id: z.uuid(),
	name: z.string().trim().min(1),
	workoutDays: z.array(
		z.object({
			name: z.string().trim().min(1),
			weekDay: z.enum(WeekDay),
			isReset: z.boolean().default(false),
			estimatedTimeInSeconds: z.number().int().min(1),
			exercises: z.array(
				z.object({
					order: z.number().int().min(0),
					name: z.string().trim().min(1),
					sets: z.number().int().min(1),
					reps: z.number().int().min(1),
					restTimeInSeconds: z.number().int().min(1),
				}),
			),
		}),
	),
});

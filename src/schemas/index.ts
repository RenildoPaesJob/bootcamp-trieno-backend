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
		"CONFLICT",
		"WORKOUT_PLAN_NOT_ACTIVE",
		"INTERNAL_SERVER_ERROR",
	]),
});

export const StartWorkoutSessionParamsSchema = z.object({
	workoutPlanId: z.uuid(),
	workoutDayId: z.uuid(),
});

export const StartWorkoutSessionResponseSchema = z.object({
	userWorkoutSessionId: z.uuid(),
});

export const CompleteWorkoutSessionParamsSchema = z.object({
	workoutPlanId: z.uuid(),
	workoutDayId: z.uuid(),
	sessionId: z.uuid(),
});

export const CompleteWorkoutSessionBodySchema = z.object({
	completedAt: z.iso.datetime(),
});

export const CompleteWorkoutSessionResponseSchema = z.object({
	id: z.uuid(),
	completedAt: z.iso.datetime(),
	startedAt: z.iso.datetime(),
});

export const WorkoutPlanSchema = z.object({
	id: z.uuid(),
	name: z.string().trim().min(1),
	workoutDays: z.array(
		z.object({
			name: z.string().trim().min(1),
			weekDay: z.enum(WeekDay),
			isRest: z.boolean().default(false),
			estimatedDurationInSeconds: z.number().int().min(1),
			coverImageUrl: z.url().nullable().optional(),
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

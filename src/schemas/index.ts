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

export const GetHomeParamsSchema = z.object({
	date: z.iso.date(),
});

export const GetHomeTodayWorkoutDaySchema = z.object({
	workoutPlanId: z.uuid(),
	id: z.uuid(),
	name: z.string(),
	isRest: z.boolean(),
	weekDay: z.enum(WeekDay),
	estimatedDurationInSeconds: z.number().int(),
	coverImageUrl: z.string().nullable(),
	exercisesCount: z.number().int(),
});

export const GetHomeConsistencyDaySchema = z.object({
	workoutDayCompleted: z.boolean(),
	workoutDayStarted: z.boolean(),
});

export const GetHomeResponseSchema = z.object({
	activeWorkoutPlanId: z.uuid(),
	todayWorkoutDay: GetHomeTodayWorkoutDaySchema.nullable(),
	workoutStreak: z.number().int(),
	consistencyByDay: z.record(z.string(), GetHomeConsistencyDaySchema),
});

export const ListWorkoutPlansQuerySchema = z.object({
	active: z
		.enum(["true", "false"])
		.transform((val) => val === "true")
		.optional(),
});

export const ListWorkoutPlansResponseSchema = z.array(
	z.object({
		id: z.uuid(),
		name: z.string(),
		isActive: z.boolean(),
		workoutDays: z.array(
			z.object({
				id: z.uuid(),
				name: z.string(),
				weekDay: z.enum(WeekDay),
				isRest: z.boolean(),
				estimatedDurationInSeconds: z.number().int(),
				coverImageUrl: z.string().nullable(),
				exercises: z.array(
					z.object({
						id: z.uuid(),
						name: z.string(),
						order: z.number().int(),
						sets: z.number().int(),
						reps: z.number().int(),
						restTimeInSeconds: z.number().int(),
					}),
				),
			}),
		),
	}),
);

export const GetWorkoutPlanParamsSchema = z.object({
	workoutPlanId: z.uuid(),
});

export const GetWorkoutPlanResponseSchema = z.object({
	id: z.uuid(),
	name: z.string(),
	workoutDays: z.array(
		z.object({
			id: z.uuid(),
			weekDay: z.enum(WeekDay),
			name: z.string(),
			isRest: z.boolean(),
			coverImageUrl: z.string().nullable(),
			estimatedDurationInSeconds: z.number().int(),
			exercisesCount: z.number().int(),
		}),
	),
});

export const GetWorkoutDayParamsSchema = z.object({
	workoutPlanId: z.uuid(),
	workoutDayId: z.uuid(),
});

export const GetWorkoutDayResponseSchema = z.object({
	id: z.uuid(),
	name: z.string(),
	isRest: z.boolean(),
	coverImageUrl: z.string().nullable(),
	estimatedDurationInSeconds: z.number().int(),
	weekDay: z.enum(WeekDay),
	exercises: z.array(
		z.object({
			id: z.uuid(),
			name: z.string(),
			order: z.number().int(),
			workoutDayId: z.uuid(),
			sets: z.number().int(),
			reps: z.number().int(),
			restTimeInSeconds: z.number().int(),
		}),
	),
	sessions: z.array(
		z.object({
			id: z.uuid(),
			workoutDayId: z.uuid(),
			startedAt: z.iso.date(),
			completedAt: z.iso.date().nullable(),
		}),
	),
});

export const UserTrainDataSchema = z.object({
	userId: z.string(),
	userName: z.string(),
	weightInGrams: z.number().int().min(1),
	heightInCentimeters: z.number().int().min(1),
	age: z.number().int().min(1),
	bodyFatPercentage: z.number().min(0).max(100),
});

export const GetUserTrainDataResponseSchema = z.object({
	userId: z.string(),
	userName: z.string(),
	weightInGrams: z.number().int(),
	heightInCentimeters: z.number().int(),
	age: z.number().int(),
	bodyFatPercentage: z.number(),
});

export const GetStatsQuerySchema = z.object({
	from: z.iso.date(),
	to: z.iso.date(),
});

export const GetStatsConsistencyDaySchema = z.object({
	workoutDayCompleted: z.boolean(),
	workoutDayStarted: z.boolean(),
});

export const GetStatsResponseSchema = z.object({
	workoutStreak: z.number().int(),
	consistencyByDay: z.record(z.string(), GetStatsConsistencyDaySchema),
	completedWorkoutsCount: z.number().int(),
	conclusionRate: z.number(),
	totalTimeInSeconds: z.number().int(),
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

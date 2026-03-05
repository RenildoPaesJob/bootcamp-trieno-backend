import { fromNodeHeaders } from "better-auth/node";
import { FastifyInstance } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";

import {
	ConflictError,
	NotFoundError,
	WorkoutPlanNotActiveError,
} from "../errors/index.js";
import { auth } from "../lib/auth.js";
import {
	CompleteWorkoutSessionBodySchema,
	CompleteWorkoutSessionParamsSchema,
	CompleteWorkoutSessionResponseSchema,
	ErrorSchema,
	GetWorkoutDayParamsSchema,
	GetWorkoutDayResponseSchema,
	GetWorkoutPlanParamsSchema,
	GetWorkoutPlanResponseSchema,
	StartWorkoutSessionParamsSchema,
	StartWorkoutSessionResponseSchema,
	WorkoutPlanSchema,
} from "../schemas/index.js";
import { CompleteWorkoutSession } from "../useCases/CompleteWorkoutSession.js";
import { CreateWorkoutPlan } from "../useCases/CreateWorkoutPlan.js";
import { GetWorkoutDay } from "../useCases/GetWorkoutDay.js";
import { GetWorkoutPlan } from "../useCases/GetWorkoutPlan.js";
import { StartWorkoutSession } from "../useCases/StartWorkoutSession.js";

export const workoutPlanRoutes = async (app: FastifyInstance) => {
	app.withTypeProvider<ZodTypeProvider>().route({
		method: "GET",
		url: "/:workoutPlanId",
		schema: {
			tags: ["Workout Plan"],
			summary: "Get a workout plan by ID",
			params: GetWorkoutPlanParamsSchema,
			response: {
				200: GetWorkoutPlanResponseSchema,
				401: ErrorSchema,
				404: ErrorSchema,
				500: ErrorSchema,
			},
		},
		handler: async (request, reply) => {
			const session = await auth.api.getSession({
				headers: fromNodeHeaders(request.headers),
			});

			if (!session) {
				return reply.status(401).send({
					message: "Unauthorized",
					code: "UNAUTHORIZED",
				});
			}

			try {
				const result = await new GetWorkoutPlan().execute({
					userId: session.user.id,
					workoutPlanId: request.params.workoutPlanId,
				});

				return reply.status(200).send(result);
			} catch (error) {
				if (error instanceof NotFoundError) {
					return reply.status(404).send({
						message: error.message,
						code: "NOT_FOUND",
					});
				}

				app.log.error(error);
				return reply.status(500).send({
					message: "Internal server error",
					code: "INTERNAL_SERVER_ERROR",
				});
			}
		},
	});


	app.withTypeProvider<ZodTypeProvider>().route({
		method: "GET",
		url: "/:workoutPlanId/days/:workoutDayId",
		schema: {
			tags: ["Workout Day"],
			summary: "Get a workout day with exercises and sessions",
			params: GetWorkoutDayParamsSchema,
			response: {
				200: GetWorkoutDayResponseSchema,
				401: ErrorSchema,
				404: ErrorSchema,
				500: ErrorSchema,
			},
		},
		handler: async (request, reply) => {
			const session = await auth.api.getSession({
				headers: fromNodeHeaders(request.headers),
			});

			if (!session) {
				return reply.status(401).send({
					message: "Unauthorized",
					code: "UNAUTHORIZED",
				});
			}

			try {
				const result = await new GetWorkoutDay().execute({
					userId: session.user.id,
					workoutPlanId: request.params.workoutPlanId,
					workoutDayId: request.params.workoutDayId,
				});

				return reply.status(200).send(result);
			} catch (error) {
				if (error instanceof NotFoundError) {
					return reply.status(404).send({
						message: error.message,
						code: "NOT_FOUND",
					});
				}

				app.log.error(error);
				return reply.status(500).send({
					message: "Internal server error",
					code: "INTERNAL_SERVER_ERROR",
				});
			}
		},
	});

	app.withTypeProvider<ZodTypeProvider>().route({
		method: "PATCH",
		url: "/:workoutPlanId/days/:workoutDayId/sessions/:sessionId",
		schema: {
			tags: ["Workout Session"],
			summary: "Complete a workout session",
			params: CompleteWorkoutSessionParamsSchema,
			body: CompleteWorkoutSessionBodySchema,
			response: {
				200: CompleteWorkoutSessionResponseSchema,
				401: ErrorSchema,
				404: ErrorSchema,
				500: ErrorSchema,
			},
		},
		handler: async (request, reply) => {
			const session = await auth.api.getSession({
				headers: fromNodeHeaders(request.headers),
			});

			if (!session) {
				return reply.status(401).send({
					message: "Unauthorized",
					code: "UNAUTHORIZED",
				});
			}

			try {
				const result = await new CompleteWorkoutSession().execute({
					userId: session.user.id,
					workoutPlanId: request.params.workoutPlanId,
					workoutDayId: request.params.workoutDayId,
					sessionId: request.params.sessionId,
					completedAt: request.body.completedAt,
				});

				return reply.status(200).send(result);
			} catch (error) {
				if (error instanceof NotFoundError) {
					return reply.status(404).send({
						message: error.message,
						code: "NOT_FOUND",
					});
				}

				app.log.error(error);
				return reply.status(500).send({
					message: "Internal server error",
					code: "INTERNAL_SERVER_ERROR",
				});
			}
		},
	});


	app.withTypeProvider<ZodTypeProvider>().route({
		method: "POST",
		url: "/:workoutPlanId/days/:workoutDayId/sessions",
		schema: {
			tags: ["Workout Session"],
			summary: "Start a workout session",
			params: StartWorkoutSessionParamsSchema,
			response: {
				201: StartWorkoutSessionResponseSchema,
				401: ErrorSchema,
				404: ErrorSchema,
				409: ErrorSchema,
				422: ErrorSchema,
				500: ErrorSchema,
			},
		},
		handler: async (request, reply) => {
			const session = await auth.api.getSession({
				headers: fromNodeHeaders(request.headers),
			});

			if (!session) {
				return reply.status(401).send({
					message: "Unauthorized",
					code: "UNAUTHORIZED",
				});
			}

			try {
				const result = await new StartWorkoutSession().execute({
					userId: session.user.id,
					workoutPlanId: request.params.workoutPlanId,
					workoutDayId: request.params.workoutDayId,
				});

				return reply.status(201).send(result);
			} catch (error) {
				if (error instanceof NotFoundError) {
					return reply.status(404).send({
						message: error.message,
						code: "NOT_FOUND",
					});
				}

				if (error instanceof WorkoutPlanNotActiveError) {
					return reply.status(422).send({
						message: error.message,
						code: "WORKOUT_PLAN_NOT_ACTIVE",
					});
				}

				if (error instanceof ConflictError) {
					return reply.status(409).send({
						message: error.message,
						code: "CONFLICT",
					});
				}

				app.log.error(error);
				return reply.status(500).send({
					message: "Internal server error",
					code: "INTERNAL_SERVER_ERROR",
				});
			}
		},
	});

	app.withTypeProvider<ZodTypeProvider>().route({
		method: "POST",
		url: "/",
		schema: {
			body: WorkoutPlanSchema.omit({ id: true }),
			response: {
				201: WorkoutPlanSchema,
				400: ErrorSchema,
				401: ErrorSchema,
				500: ErrorSchema,
				404: ErrorSchema,
			},
		},
		handler: async (request, reply) => {
			const session = await auth.api.getSession({
				headers: fromNodeHeaders(request.headers),
			});

			if (!session) {
				return reply.status(401).send({
					message: "Unauthorized",
					code: "UNAUTHORIZED",
				});
			}

			try {
				const workoutPlan = await new CreateWorkoutPlan().execute({
					userId: session.user.id,
					name: request.body.name,
					workoutDays: request.body.workoutDays,
				});

				return reply.status(201).send(workoutPlan);
			} catch (error) {
				if (error instanceof NotFoundError) {
					return reply.status(404).send({
						message: error.message,
						code: "NOT_FOUND",
					});
				}

				app.log.error(error);
				return reply.status(400).send({
					message: "Invalid request",
					code: "INVALID_REQUEST",
				});
			}
		},
	});
};

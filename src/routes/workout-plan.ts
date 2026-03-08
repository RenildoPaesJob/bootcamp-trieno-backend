import { fromNodeHeaders } from "better-auth/node";
import { FastifyInstance } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";

import { NotFoundError } from "../errors/index.js";
import { auth } from "../lib/auth.js";
import {
	ErrorSchema,
	GetWorkoutPlanParamsSchema,
	GetWorkoutPlanResponseSchema,
	ListWorkoutPlansQuerySchema,
	ListWorkoutPlansResponseSchema,
	WorkoutPlanSchema,
} from "../schemas/index.js";
import { CreateWorkoutPlan } from "../useCases/CreateWorkoutPlan.js";
import { GetWorkoutPlan } from "../useCases/GetWorkoutPlan.js";
import { ListWorkoutPlans } from "../useCases/ListWorkoutPlans.js";

export const workoutPlanRoutes = async (app: FastifyInstance) => {
	app.withTypeProvider<ZodTypeProvider>().route({
		method: "GET",
		url: "/",
		schema: {
			operationId: "listWorkoutPlans",
			tags: ["Workout Plan"],
			summary: "List workout plans",
			querystring: ListWorkoutPlansQuerySchema,
			response: {
				200: ListWorkoutPlansResponseSchema,
				401: ErrorSchema,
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
				const result = await new ListWorkoutPlans().execute({
					userId: session.user.id,
					active: request.query.active,
				});

				return reply.status(200).send(result);
			} catch (error) {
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
		url: "/:workoutPlanId",
		schema: {
			operationId: "getWorkoutPlan",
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
		method: "POST",
		url: "/",
		schema: {
			operationId: "createWorkoutPlan",
			tags: ["Workout Plan"],
			summary: "Create a workout plan",
			body: WorkoutPlanSchema.omit({ id: true }),
			response: {
				201: WorkoutPlanSchema,
				400: ErrorSchema,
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

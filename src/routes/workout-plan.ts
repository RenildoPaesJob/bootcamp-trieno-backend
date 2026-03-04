import { fromNodeHeaders } from "better-auth/node";
import { FastifyInstance } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";

import { NotFoundError } from "../errors/index.js";
import { auth } from "../lib/auth.js";
import { ErrorSchema, WorkoutPlanSchema } from "../schemas/index.js";
import { CreateWorkoutPlan } from "../useCases/CreateWorkoutPlan.js";

export const workoutPlanRoutes = async (app: FastifyInstance) => {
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
				const { name } = request.body;

				const workoutPlan = await new CreateWorkoutPlan().execute({
					userId: session.user.id,
					name,
					workoutDays: request.body.workoutDays,
				});

				return reply.status(201).send({
					id: workoutPlan.id,
					name: workoutPlan.name,
					workoutDays: workoutPlan.workoutDays,
				});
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

import { fromNodeHeaders } from "better-auth/node";
import { FastifyInstance } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";

import { NotFoundError } from "../errors/index.js";
import { auth } from "../lib/auth.js";
import {
	ErrorSchema,
	GetWorkoutDayParamsSchema,
	GetWorkoutDayResponseSchema,
} from "../schemas/index.js";
import { GetWorkoutDay } from "../useCases/GetWorkoutDay.js";

export const workoutDayRoutes = async (app: FastifyInstance) => {
	app.withTypeProvider<ZodTypeProvider>().route({
		method: "GET",
		url: "/:workoutPlanId/days/:workoutDayId",
		schema: {
			operationId: "getWorkoutDay",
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
};

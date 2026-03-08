import { fromNodeHeaders } from "better-auth/node";
import { FastifyInstance } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";

import { NotFoundError } from "../errors/index.js";
import { auth } from "../lib/auth.js";
import {
	ErrorSchema,
	GetUserTrainDataResponseSchema,
	UserTrainDataSchema,
} from "../schemas/index.js";
import { GetUserTrainData } from "../useCases/GetUserTrainData.js";
import { UpsertUserTrainData } from "../useCases/UpsertUserTrainData.js";

export const meRoutes = async (app: FastifyInstance) => {
	app.withTypeProvider<ZodTypeProvider>().route({
		method: "GET",
		url: "/",
		schema: {
			operationId: "getUserTrainData",
			tags: ["User"],
			summary: "Get user training data",
			response: {
				200: GetUserTrainDataResponseSchema.nullable(),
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
				const result = await new GetUserTrainData().execute({
					userId: session.user.id,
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
		method: "PUT",
		url: "/",
		schema: {
			tags: ["User"],
			operationId: "upsertUserTrainData",
			summary: "Create or update user training data",
			body: UserTrainDataSchema.omit({ userId: true }),
			response: {
				200: UserTrainDataSchema,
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
				const result = await new UpsertUserTrainData().execute({
					userId: session.user.id,
					weightInGrams: request.body.weightInGrams,
					heightInCentimeters: request.body.heightInCentimeters,
					age: request.body.age,
					bodyFatPercentage: request.body.bodyFatPercentage,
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
};

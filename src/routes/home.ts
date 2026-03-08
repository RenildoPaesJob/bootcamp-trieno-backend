import { fromNodeHeaders } from "better-auth/node";
import { FastifyInstance } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";

import { NotFoundError } from "../errors/index.js";
import { auth } from "../lib/auth.js";
import {
	ErrorSchema,
	GetHomeParamsSchema,
	GetHomeResponseSchema,
} from "../schemas/index.js";
import { GetHome } from "../useCases/GetHome.js";

export const homeRoutes = async (app: FastifyInstance) => {
	app.withTypeProvider<ZodTypeProvider>().route({
		method: "GET",
		url: "/:date",
		schema: {
			operationId: "getHome",
			tags: ["Home"],
			summary: "Get home page data",
			params: GetHomeParamsSchema,
			response: {
				200: GetHomeResponseSchema,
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
				const result = await new GetHome().execute({
					userId: session.user.id,
					date: request.params.date,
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

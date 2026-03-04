import "dotenv/config";

import fastifyCors from "@fastify/cors";
import fastifySwagger from "@fastify/swagger";
import fastifyApiReference from "@scalar/fastify-api-reference";
import { fromNodeHeaders } from "better-auth/node";
import Fastify from "fastify";
import {
	jsonSchemaTransform,
	serializerCompiler,
	validatorCompiler,
	ZodTypeProvider,
} from "fastify-type-provider-zod";
import z from "zod";

import { NotFoundError } from "./errors/index.js";
import { WeekDay } from "./generated/prisma/enums.js";
import { auth } from "./lib/auth.js";
import { CreateWorkoutPlan } from "./useCases/CreateWorkoutPlan.js";

const app = Fastify({
	logger: true,
});

app.setValidatorCompiler(validatorCompiler);
app.setSerializerCompiler(serializerCompiler);

await app.register(fastifySwagger, {
	openapi: {
		info: {
			title: "Bootcamp Treinos API",
			description: "API para o bootcamp de treinos do FSC",
			version: "1.0.0",
		},
		servers: [
			{
				description: "Localhost",
				url: "http://localhost:3333",
			},
		],
	},
	transform: jsonSchemaTransform,
});

await app.register(fastifyCors, {
	origin: ["http://localhost:3000"],
	credentials: true,
});

await app.register(fastifyApiReference, {
	routePrefix: "/docs",
	configuration: {
		sources: [
			{
				title: "Bootcamp Treinos API",
				slug: "bootcamp-treinos-api",
				url: "/swagger.json",
			},
			{
				title: "Auth API",
				slug: "auth-api",
				url: "/api/auth/open-api/generate-schema",
			},
		],
	},
});

app.withTypeProvider<ZodTypeProvider>().route({
	method: "POST",
	url: "/workout-plans",
	schema: {
		body: z.object({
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
		}),
		response: {
			201: z.object({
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
			}),
			400: z.object({
				message: z.string(),
				code: z.enum([
					"INVALID_REQUEST",
					"INVALID_PARAMETERS",
					"INVALID_BODY",
					"INVALID_QUERY",
					"INVALID_PATH",
					"INVALID_HEADERS",
				]),
			}),
			401: z.object({
				message: z.string(),
				code: z.enum(["UNAUTHORIZED"]),
			}),
			500: z.object({
				message: z.string(),
				code: z.enum(["INTERNAL_SERVER_ERROR"]),
			}),
			404: z.object({
				message: z.string(),
				code: z.enum(["NOT_FOUND"]),
			}),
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

app.withTypeProvider<ZodTypeProvider>().route({
	method: "GET",
	url: "/swagger.json",
	schema: {
		hide: true,
	},
	handler: async () => {
		return app.swagger();
	},
});

app.withTypeProvider<ZodTypeProvider>().route({
	method: "GET",
	url: "/",
	schema: {
		description: "Hello world",
		tags: ["Hello World"],
		response: {
			200: z.object({
				message: z.string(),
			}),
		},
	},
	handler: () => {
		return {
			message: "Hello World",
		};
	},
});

app.route({
	method: ["GET", "POST"],
	url: "/api/auth/*",
	schema: {
		hide: true,
	},
	async handler(request, reply) {
		try {
			// Construct request URL
			const url = new URL(request.url, `http://${request.headers.host}`);

			// Convert Fastify headers to standard Headers object
			const headers = new Headers();
			Object.entries(request.headers).forEach(([key, value]) => {
				if (value) headers.append(key, value.toString());
			});
			// Create Fetch API-compatible request
			const req = new Request(url.toString(), {
				method: request.method,
				headers,
				...(request.body ? { body: JSON.stringify(request.body) } : {}),
			});
			// Process authentication request
			const response = await auth.handler(req);
			// Forward response to client
			reply.status(response.status);
			response.headers.forEach((value, key) => reply.header(key, value));
			reply.send(response.body ? await response.text() : null);
		} catch (error) {
			app.log.error(error);
			reply.status(500).send({
				error: "Internal authentication error",
				code: "AUTH_FAILURE",
			});
		}
	},
});

try {
	await app.listen({ port: Number(process.env.PORT) || 3333 });
} catch (err) {
	app.log.error(err);
	process.exit(1);
}

import fastifyCors from '@fastify/cors'
import fastifySwagger from '@fastify/swagger'
import fastifyApiReference from '@scalar/fastify-api-reference'
import Fastify from 'fastify'
import { jsonSchemaTransform, serializerCompiler, validatorCompiler, ZodTypeProvider } from 'fastify-type-provider-zod'
import z from 'zod'

import { auth } from './lib/auth.js'

const app = Fastify({
	logger: true,
})

app.setValidatorCompiler(validatorCompiler)
app.setSerializerCompiler(serializerCompiler)

await app.register(fastifySwagger, {
	openapi: {
		info: {
			title: 'Treinos API',
			description: 'API para gerenciamento de treinos',
			version: '1.0.0',
		},
		servers: [
			{
				description: 'Servidor local',
				url: 'http://localhost:3333',
			},
		],
	},
	transform: jsonSchemaTransform,
})

await app.register(fastifyCors, {
	origin: process.env.FRONTEND_URL || "http://localhost:3333",
	credentials: true
})

await app.register(fastifyApiReference, {
	routePrefix: '/docs',
	configuration: {
		sources: [
			{
				title: 'Treinos API',
				slug: 'bootcamp-treinos-api',
				url: '/swagger.json',
			},
			{
				title: 'Auth API',
				slug: 'auth-api',
				url: '/api/auth/open-api/generate-schema',
			}
		]
	}
})

await app.withTypeProvider().route({
	method: 'GET',
	url: '/swagger.json',
	schema: {
		hide: true
	},
	handler: async () => {
		return app.swagger()
	}
})

app.withTypeProvider<ZodTypeProvider>().route({
	method: 'GET',
	url: '/',
	schema: {
		description: 'Endpoint de teste para verificar se a API está funcionando',
		tags: ['Test API'],
		response: {
			200: z.object({
				message: z.string(),
			}),
		},
	},
	handler: () => {
		return {
			message: 'API funcionando!',
		}
	},
})

app.route({
	method: ["GET", "POST"],
	url: "/api/auth/*",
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
				code: "AUTH_FAILURE"
			});
		}
	}
});

try {
	await app.listen({ port: process.env.PORT ? parseInt(process.env.PORT) : 3333 })
} catch (err) {
	app.log.error(err)
	process.exit(1)
}
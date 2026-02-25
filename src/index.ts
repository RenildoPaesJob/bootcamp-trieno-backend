import fastifySwagger from '@fastify/swagger'
import fastifySwaggerUi from '@fastify/swagger-ui'
import Fastify from 'fastify'
import { jsonSchemaTransform, serializerCompiler, validatorCompiler, ZodTypeProvider } from 'fastify-type-provider-zod'
import z from 'zod'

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
		servers:[
			{
				description: 'Servidor local',
				url: 'http://localhost:3333',
			},
		],
		transform: jsonSchemaTransform
	},
})

await app.register(fastifySwaggerUi, {
	routePrefix: '/docs',
	uiConfig: {
		docExpansion: 'full',
		deepLinking: false,
	},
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

try {
	await app.listen({ port: process.env.PORT ? parseInt(process.env.PORT) : 3333 })
} catch (err) {
	app.log.error(err)
	process.exit(1)
}
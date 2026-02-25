import Fastify from 'fastify'
import { serializerCompiler, validatorCompiler, ZodTypeProvider } from 'fastify-type-provider-zod'
import z from 'zod'

const app = Fastify({
	logger: true,
})

app.setValidatorCompiler(validatorCompiler)
app.setSerializerCompiler(serializerCompiler)

app.withTypeProvider<ZodTypeProvider>().route({
	method: 'GET',
	url: '/',
	schema: {
		description: 'Endpoint de teste para verificar se a API está funcionando',
		tags: ['Test'],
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
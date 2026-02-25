import Fastify from 'fastify'

const fastify = Fastify({
	logger: true,
})

fastify.get('/', async () => {
	return { hello: 'world' }
})

try {
	await fastify.listen({ port: process.env.PORT ? parseInt(process.env.PORT) : 3333 })
} catch (err) {
	fastify.log.error(err)
	process.exit(1)
}
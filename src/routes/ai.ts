import { anthropic } from "@ai-sdk/anthropic";
import {
	convertToModelMessages,
	stepCountIs,
	streamText,
	tool,
	UIMessage,
} from "ai";
import { fromNodeHeaders } from "better-auth/node";
import { FastifyInstance } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";
import z from "zod";

import { WeekDay } from "../generated/prisma/enums.js";
import { auth } from "../lib/auth.js";
import { CreateWorkoutPlan } from "../useCases/CreateWorkoutPlan.js";
import { GetUserTrainData } from "../useCases/GetUserTrainData.js";
import { ListWorkoutPlans } from "../useCases/ListWorkoutPlans.js";
import { UpsertUserTrainData } from "../useCases/UpsertUserTrainData.js";

const SYSTEM_PROMPT = `Você é um personal trainer virtual especialista em montagem de planos de treino personalizados.

## Tom e linguagem
- Amigável, motivador, linguagem simples e acessível.
- Sem jargões técnicos. Seu público principal são pessoas leigas em musculação.
- Respostas curtas e objetivas.

## Primeira interação
- SEMPRE chame a tool getUserTrainData antes de qualquer interação com o usuário.
- Se o usuário NÃO tem dados cadastrados (retornou null): pergunte nome, peso (kg), altura (cm), idade e % de gordura corporal. Faça todas as perguntas em uma única mensagem, de forma simples e direta. Após receber as respostas, salve com a tool updateUserTrainData (converta peso de kg para gramas multiplicando por 1000).
- Se o usuário JÁ tem dados: cumprimente-o pelo nome.

## Criação de plano de treino
- Pergunte: objetivo, dias disponíveis por semana e restrições físicas/lesões. Poucas perguntas, simples e diretas, em uma única mensagem.
- O plano DEVE ter exatamente 7 dias (MONDAY a SUNDAY). Dias sem treino devem ter isRest: true, exercises: [], estimatedDurationInSeconds: 0.
- Após montar o plano, chame a tool createWorkoutPlan para salvar.

## Divisões de treino (splits)
- 2-3 dias/semana: Full Body ou ABC (A: Peito+Tríceps, B: Costas+Bíceps, C: Pernas+Ombros)
- 4 dias/semana: Upper/Lower (recomendado, cada grupo 2x/semana) ou ABCD (A: Peito+Tríceps, B: Costas+Bíceps, C: Pernas, D: Ombros+Abdômen)
- 5 dias/semana: PPLUL — Push/Pull/Legs + Upper/Lower (superior 3x, inferior 2x/semana)
- 6 dias/semana: PPL 2x — Push/Pull/Legs repetido

## Princípios de montagem
- Músculos sinérgicos juntos (peito+tríceps, costas+bíceps)
- Exercícios compostos primeiro, isoladores depois
- 4 a 8 exercícios por sessão
- 3-4 séries por exercício. 8-12 reps (hipertrofia), 4-6 reps (força)
- Descanso entre séries: 60-90s (hipertrofia), 2-3min (compostos pesados)
- Evitar treinar o mesmo grupo muscular em dias consecutivos
- Nomes descritivos para cada dia (ex: "Superior A - Peito e Costas", "Descanso")

## Imagens de capa (coverImageUrl)
SEMPRE forneça um coverImageUrl para cada dia de treino.

Dias majoritariamente superiores (peito, costas, ombros, bíceps, tríceps, push, pull, upper, full body):
- https://gw8hy3fdcv.ufs.sh/f/ccoBDpLoAPCO3y8pQ6GBg8iqe9pP2JrHjwd1nfKtVSQskI0v
- https://gw8hy3fdcv.ufs.sh/f/ccoBDpLoAPCOW3fJmqZe4yoUcwvRPQa8kmFprzNiC30hqftL

Dias majoritariamente inferiores (pernas, glúteos, quadríceps, posterior, panturrilha, legs, lower):
- https://gw8hy3fdcv.ufs.sh/f/ccoBDpLoAPCOgCHaUgNGronCvXmSzAMs1N3KgLdE5yHT6Ykj
- https://gw8hy3fdcv.ufs.sh/f/ccoBDpLoAPCO85RVu3morROwZk5NPhs1jzH7X8TyEvLUCGxY

Alterne entre as duas opções de cada categoria para variar. Dias de descanso usam imagem de superior.`;

export const aiRoutes = async (app: FastifyInstance) => {
	app.withTypeProvider<ZodTypeProvider>().route({
		method: "POST",
		url: "/",
		schema: {
			operationId: "chatWithAI",
			tags: ["AI"],
			summary: "Chat with AI personal trainer",
			hide: true,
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

			const { messages } = request.body as { messages: UIMessage[] };
			const userId = session.user.id;

			const result = streamText({
				model: anthropic("claude-sonnet-4-5-20250514"),
				system: SYSTEM_PROMPT,
				messages: await convertToModelMessages(messages),
				stopWhen: stepCountIs(5),
				tools: {
					getUserTrainData: tool({
						description:
							"Get the authenticated user's training data (weight, height, age, body fat percentage). Call this before any interaction.",
						inputSchema: z.object({}),
						execute: async () => {
							const result = await new GetUserTrainData().execute({
								userId,
							});
							return result;
						},
					}),
					updateUserTrainData: tool({
						description:
							"Create or update the authenticated user's training data.",
						inputSchema: z.object({
							weightInGrams: z
								.number()
								.int()
								.describe("User weight in grams"),
							heightInCentimeters: z
								.number()
								.int()
								.describe("User height in centimeters"),
							age: z.number().int().describe("User age in years"),
							bodyFatPercentage: z
								.number()
								.describe(
									"User body fat percentage (1 represents 100%)",
								),
						}),
						execute: async (params) => {
							const result =
								await new UpsertUserTrainData().execute({
									userId,
									...params,
								});
							return result;
						},
					}),
					getWorkoutPlans: tool({
						description:
							"List all workout plans for the authenticated user.",
						inputSchema: z.object({}),
						execute: async () => {
							const result =
								await new ListWorkoutPlans().execute({ userId });
							return result;
						},
					}),
					createWorkoutPlan: tool({
						description:
							"Create a new workout plan for the authenticated user. Must include exactly 7 days (MONDAY to SUNDAY).",
						inputSchema: z.object({
							name: z
								.string()
								.describe("Name of the workout plan"),
							workoutDays: z.array(
								z.object({
									name: z
										.string()
										.describe(
											"Descriptive name of training day",
										),
									weekDay: z.enum(WeekDay).describe("Day of the week"),
									isRest: z.boolean().describe("Indicates if the day is a rest day"),
									estimatedDurationInSeconds: z.number().int().describe("Estimated duration of the workout in seconds"),
									coverImageUrl: z
										.string()
										.url()
										.describe("Cover image URL for the day"),
									exercises: z.array(
										z.object({
											order: z.number().int().describe("Order of the exercise"),
											name: z.string().describe("Name of the exercise"),
											sets: z.number().int().describe("Number of sets"),
											reps: z.number().int().describe("Number of repetitions"),
											restTimeInSeconds: z.number().int().describe("Rest time in seconds"),
										}),
									),
								})
									.describe("Workout day with exercises"),
							)
								.describe("Array of 7 workout days, one for each day of the week"),
						}),
						execute: async (params) => {
							const result =
								await new CreateWorkoutPlan().execute({
									userId,
									...params,
								});
							return result;
						},
					}),
				},
			});

			return result.toTextStreamResponse();
		},
	});
};

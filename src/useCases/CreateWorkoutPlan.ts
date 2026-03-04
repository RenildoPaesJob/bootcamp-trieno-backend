import { NotFoundError } from "../errors/index.js";
import { WeekDay } from "../generated/prisma/enums.js";
import { prisma } from "../lib/db.js";

interface InputDto {
	userId: string;
	name: string;
	workoutDays: {
		name: string;
		weekDay: WeekDay;
		isReset: boolean;
		estimatedTimeInSeconds: number;
		exercises: {
			order: number;
			name: string;
			sets: number;
			reps: number;
			restTimeInSeconds: number;
		}[];
	}[];
}

// interface output dto para retornar o resultado da criação do plano de treino
// interface OutputDto {
// 	id: string;
// 	name: string;
// 	workoutDays: {
// 		name: string;
// 		weekDay: WeekDay;
// 		isReset: boolean;
// 	}[];
// }

export class CreateWorkoutPlan {
	async execute(dto: InputDto) {
		const existingWorkoutPlan = await prisma.workoutPlan.findFirst({
			where: {
				userId: dto.userId,
				name: dto.name,
			},
		});

		// o $transaction é usado para garantir que as operações sejam executadas em uma transação atômica
		return await prisma.$transaction(async (tx) => {
			if (existingWorkoutPlan) {
				await tx.workoutPlan.update({
					where: { id: existingWorkoutPlan.id },
					data: {
						isActive: false,
					},
				});
			}

			const result = await tx.workoutPlan.create({
				data: {
					userId: dto.userId,
					name: dto.name,
					isActive: true,
					workoutDays: {
						create: dto.workoutDays.map((workoutDay) => ({
							name: workoutDay.name,
							weekDay: workoutDay.weekDay,
							isReset: workoutDay.isReset,
							estimatedTimeInSeconds: workoutDay.estimatedTimeInSeconds,
							exercises: {
								create: workoutDay.exercises.map((exercise) => ({
									name: exercise.name,
									order: exercise.order,
									sets: exercise.sets,
									reps: exercise.reps,
									restTimeInSeconds: exercise.restTimeInSeconds,
								})),
							},
						})),
					},
				},
			});

			const results = await tx.workoutPlan.findUnique({
				where: { id: result.id },
				include: {
					workoutDays: {
						include: {
							exercises: true,
						},
					},
				},
			});

			if (!results) {
				throw new NotFoundError("Plano de treino não encontrado");
			}

			return results;
		});
	}
}
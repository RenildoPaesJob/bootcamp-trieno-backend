import { NotFoundError } from "../errors/index.js";
import { WeekDay } from "../generated/prisma/enums.js";
import { prisma } from "../lib/db.js";

interface InputDto {
	userId: string;
	name: string;
	workoutDays: {
		name: string;
		weekDay: WeekDay;
		isRest: boolean;
		estimatedDurationInSeconds: number;
		coverImageUrl?: string | null;
		exercises: {
			order: number;
			name: string;
			sets: number;
			reps: number;
			restTimeInSeconds: number;
		}[];
	}[];
}

interface OutputDto {
	id: string;
	name: string;
	workoutDays: {
		name: string;
		weekDay: WeekDay;
		isRest: boolean;
		estimatedDurationInSeconds: number;
		coverImageUrl?: string | null;
		exercises: {
			order: number;
			name: string;
			sets: number;
			reps: number;
			restTimeInSeconds: number;
		}[];
	}[];
}

export class CreateWorkoutPlan {
	async execute(dto: InputDto): Promise<OutputDto> {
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
							isRest: workoutDay.isRest,
							estimatedDurationInSeconds: workoutDay.estimatedDurationInSeconds,
							coverImageUrl: workoutDay.coverImageUrl,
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

			return {
				id: results.id,
				name: results.name,
				workoutDays: results.workoutDays.map((day) => ({
					name: day.name,
					weekDay: day.weekDay,
					isRest: day.isRest,
					estimatedDurationInSeconds: day.estimatedDurationInSeconds,
					coverImageUrl: day.coverImageUrl,
					exercises: day.exercises.map((exercise) => ({
						order: exercise.order,
						name: exercise.name,
						sets: exercise.sets,
						reps: exercise.reps,
						restTimeInSeconds: exercise.restTimeInSeconds,
					})),
				})),
			};
		});
	}
}
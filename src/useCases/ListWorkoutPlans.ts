import { WeekDay } from "../generated/prisma/enums.js";
import { prisma } from "../lib/db.js";

interface InputDto {
	userId: string;
}

interface OutputDto {
	id: string;
	name: string;
	isActive: boolean;
	workoutDays: Array<{
		id: string;
		name: string;
		weekDay: WeekDay;
		isRest: boolean;
		estimatedDurationInSeconds: number;
		exercisesCount: number;
	}>;
}

export class ListWorkoutPlans {
	async execute(dto: InputDto): Promise<OutputDto[]> {
		const workoutPlans = await prisma.workoutPlan.findMany({
			where: { userId: dto.userId },
			include: {
				workoutDays: {
					include: {
						_count: {
							select: { exercises: true },
						},
					},
				},
			},
			orderBy: { createdAt: "desc" },
		});

		return workoutPlans.map((plan) => ({
			id: plan.id,
			name: plan.name,
			isActive: plan.isActive,
			workoutDays: plan.workoutDays.map((day) => ({
				id: day.id,
				name: day.name,
				weekDay: day.weekDay,
				isRest: day.isRest,
				estimatedDurationInSeconds: day.estimatedDurationInSeconds,
				exercisesCount: day._count.exercises,
			})),
		}));
	}
}

import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";

import { NotFoundError } from "../errors/index.js";
import { WeekDay } from "../generated/prisma/enums.js";
import { prisma } from "../lib/db.js";

dayjs.extend(utc);

const DAY_OF_WEEK_TO_ENUM: Record<number, WeekDay> = {
	0: WeekDay.SUNDAY,
	1: WeekDay.MONDAY,
	2: WeekDay.TUESDAY,
	3: WeekDay.WEDNESDAY,
	4: WeekDay.THURSDAY,
	5: WeekDay.FRIDAY,
	6: WeekDay.SATURDAY,
};

const ENUM_TO_DAY_OF_WEEK: Record<WeekDay, number> = {
	[WeekDay.SUNDAY]: 0,
	[WeekDay.MONDAY]: 1,
	[WeekDay.TUESDAY]: 2,
	[WeekDay.WEDNESDAY]: 3,
	[WeekDay.THURSDAY]: 4,
	[WeekDay.FRIDAY]: 5,
	[WeekDay.SATURDAY]: 6,
};

interface InputDto {
	userId: string;
	date: string;
}

interface OutputDto {
	activeWorkoutPlanId: string;
	todayWorkoutDay: {
		workoutPlanId: string;
		id: string;
		name: string;
		isRest: boolean;
		weekDay: WeekDay;
		estimatedDurationInSeconds: number;
		coverImageUrl: string | null;
		exercisesCount: number;
	};
	workoutStreak: number;
	consistencyByDay: Record<
		string,
		{
			workoutDayCompleted: boolean;
			workoutDayStarted: boolean;
		}
	>;
}

export class GetHome {
	async execute(dto: InputDto): Promise<OutputDto> {
		const currentDate = dayjs.utc(dto.date);

		const workoutPlan = await prisma.workoutPlan.findFirst({
			where: {
				userId: dto.userId,
				isActive: true,
			},
			include: {
				workoutDays: {
					include: {
						exercises: true,
					},
				},
			},
		});

		if (!workoutPlan) {
			throw new NotFoundError("Active workout plan not found");
		}

		const currentWeekDay = DAY_OF_WEEK_TO_ENUM[currentDate.day()];
		const todayWorkoutDay = workoutPlan.workoutDays.find(
			(day) => day.weekDay === currentWeekDay,
		);

		if (!todayWorkoutDay) {
			throw new NotFoundError("No workout day found for today");
		}

		// Week range: Sunday 00:00:00 to Saturday 23:59:59 UTC
		const weekStart = currentDate.day(0).startOf("day");
		const weekEnd = currentDate.day(6).endOf("day");

		const sessions = await prisma.workoutSession.findMany({
			where: {
				workoutDay: {
					workoutPlan: {
						userId: dto.userId,
						isActive: true,
					},
				},
				startedAt: {
					gte: weekStart.toDate(),
					lte: weekEnd.toDate(),
				},
			},
		});

		// Group sessions by date string
		const sessionsByDate = new Map<
			string,
			{ started: boolean; completed: boolean }
		>();
		for (const session of sessions) {
			const dateKey = dayjs.utc(session.startedAt).format("YYYY-MM-DD");
			const existing = sessionsByDate.get(dateKey) ?? {
				started: false,
				completed: false,
			};
			existing.started = true;
			if (session.completedAt) {
				existing.completed = true;
			}
			sessionsByDate.set(dateKey, existing);
		}

		// Build consistencyByDay for all 7 days of the week
		const consistencyByDay: OutputDto["consistencyByDay"] = {};
		for (let i = 0; i < 7; i++) {
			const day = weekStart.add(i, "day");
			const dateKey = day.format("YYYY-MM-DD");
			const sessionData = sessionsByDate.get(dateKey);
			consistencyByDay[dateKey] = {
				workoutDayStarted: sessionData?.started ?? false,
				workoutDayCompleted: sessionData?.completed ?? false,
			};
		}

		// Calculate workout streak
		const workoutStreak = this.calculateStreak(dto.userId, currentDate, workoutPlan.workoutDays);

		return {
			activeWorkoutPlanId: workoutPlan.id,
			todayWorkoutDay: {
				workoutPlanId: workoutPlan.id,
				id: todayWorkoutDay.id,
				name: todayWorkoutDay.name,
				isRest: todayWorkoutDay.isRest,
				weekDay: todayWorkoutDay.weekDay,
				estimatedDurationInSeconds: todayWorkoutDay.estimatedDurationInSeconds,
				coverImageUrl: todayWorkoutDay.coverImageUrl,
				exercisesCount: todayWorkoutDay.exercises.length,
			},
			workoutStreak: await workoutStreak,
			consistencyByDay,
		};
	}

	private async calculateStreak(
		userId: string,
		currentDate: dayjs.Dayjs,
		workoutDays: Array<{ weekDay: WeekDay; isRest: boolean }>,
	): Promise<number> {
		// Build a set of scheduled weekdays (0-6)
		const scheduledDays = new Set(
			workoutDays.map((day) => ENUM_TO_DAY_OF_WEEK[day.weekDay]),
		);
		const restDays = new Set(
			workoutDays
				.filter((day) => day.isRest)
				.map((day) => ENUM_TO_DAY_OF_WEEK[day.weekDay]),
		);

		let streak = 0;
		let checkDate = currentDate;

		// Look back up to 365 days
		for (let i = 0; i < 365; i++) {
			const dayOfWeek = checkDate.day();

			// Skip days not in the workout plan
			if (!scheduledDays.has(dayOfWeek)) {
				checkDate = checkDate.subtract(1, "day");
				continue;
			}

			// Rest days count as completed
			if (restDays.has(dayOfWeek)) {
				streak++;
				checkDate = checkDate.subtract(1, "day");
				continue;
			}

			// Check if there's a completed session for this day
			const dayStart = checkDate.startOf("day").toDate();
			const dayEnd = checkDate.endOf("day").toDate();

			const completedSession = await prisma.workoutSession.findFirst({
				where: {
					workoutDay: {
						workoutPlan: {
							userId,
							isActive: true,
						},
					},
					startedAt: {
						gte: dayStart,
						lte: dayEnd,
					},
					completedAt: { not: null },
				},
			});

			if (!completedSession) {
				break;
			}

			streak++;
			checkDate = checkDate.subtract(1, "day");
		}

		return streak;
	}
}

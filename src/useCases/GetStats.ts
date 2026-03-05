import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";

import { WeekDay } from "../generated/prisma/enums.js";
import { prisma } from "../lib/db.js";

dayjs.extend(utc);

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
	from: string;
	to: string;
}

interface OutputDto {
	workoutStreak: number;
	consistencyByDay: Record<
		string,
		{
			workoutDayCompleted: boolean;
			workoutDayStarted: boolean;
		}
	>;
	completedWorkoutsCount: number;
	conclusionRate: number;
	totalTimeInSeconds: number;
}

export class GetStats {
	async execute(dto: InputDto): Promise<OutputDto> {
		const fromDate = dayjs.utc(dto.from).startOf("day");
		const toDate = dayjs.utc(dto.to).endOf("day");

		const sessions = await prisma.workoutSession.findMany({
			where: {
				workoutDay: {
					workoutPlan: {
						userId: dto.userId,
					},
				},
				startedAt: {
					gte: fromDate.toDate(),
					lte: toDate.toDate(),
				},
			},
		});

		// Group sessions by date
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

		// consistencyByDay — only days with sessions
		const consistencyByDay: OutputDto["consistencyByDay"] = {};
		for (const [dateKey, data] of sessionsByDate) {
			consistencyByDay[dateKey] = {
				workoutDayStarted: data.started,
				workoutDayCompleted: data.completed,
			};
		}

		// completedWorkoutsCount
		const completedWorkoutsCount = sessions.filter(
			(s) => s.completedAt !== null,
		).length;

		// conclusionRate
		const conclusionRate =
			sessions.length > 0 ? completedWorkoutsCount / sessions.length : 0;

		// totalTimeInSeconds — sum of (completedAt - startedAt) for completed sessions
		const totalTimeInSeconds = sessions
			.filter((s) => s.completedAt !== null)
			.reduce((sum, s) => {
				const diff = dayjs.utc(s.completedAt!).diff(
					dayjs.utc(s.startedAt),
					"second",
				);
				return sum + diff;
			}, 0);

		// workoutStreak
		const workoutStreak = await this.calculateStreak(dto.userId, toDate);

		return {
			workoutStreak,
			consistencyByDay,
			completedWorkoutsCount,
			conclusionRate,
			totalTimeInSeconds,
		};
	}

	private async calculateStreak(
		userId: string,
		currentDate: dayjs.Dayjs,
	): Promise<number> {
		const workoutPlan = await prisma.workoutPlan.findFirst({
			where: { userId, isActive: true },
			include: { workoutDays: true },
		});

		if (!workoutPlan) {
			return 0;
		}

		const scheduledDays = new Set(
			workoutPlan.workoutDays.map(
				(day) => ENUM_TO_DAY_OF_WEEK[day.weekDay],
			),
		);
		const restDays = new Set(
			workoutPlan.workoutDays
				.filter((day) => day.isRest)
				.map((day) => ENUM_TO_DAY_OF_WEEK[day.weekDay]),
		);

		let streak = 0;
		let checkDate = currentDate;

		for (let i = 0; i < 365; i++) {
			const dayOfWeek = checkDate.day();

			if (!scheduledDays.has(dayOfWeek)) {
				checkDate = checkDate.subtract(1, "day");
				continue;
			}

			if (restDays.has(dayOfWeek)) {
				streak++;
				checkDate = checkDate.subtract(1, "day");
				continue;
			}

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
					startedAt: { gte: dayStart, lte: dayEnd },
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

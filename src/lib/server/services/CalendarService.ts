import { randomUUID } from 'node:crypto';
import type {
	CalendarOverviewData,
	StudyEvent,
	StudySchedule,
	StudyTask
} from '$lib/shared/contracts';
import type {
	StudyEventCreateInput,
	StudyScheduleCreateInput,
	StudyScheduleUpdateInput,
	StudyTaskCreateInput,
	StudyTaskUpdateInput
} from '$lib/shared/schemas';
import type { CalendarRepository } from '$lib/server/repositories/CalendarRepository';
import type { LanguageRepository } from '$lib/server/repositories/LanguageRepository';

export class CalendarEntityNotFoundError extends Error {
	constructor(entity: string, id: string) {
		super(`${entity} "${id}" was not found.`);
	}
}

export class CalendarService {
	constructor(
		private readonly calendarRepo: CalendarRepository,
		private readonly languages: LanguageRepository
	) {}

	async getOverview(languageSlug?: string, nowMs = Date.now()): Promise<CalendarOverviewData> {
		let languageId: string | undefined;
		if (languageSlug) {
			const lang = await this.languages.findBySlug(languageSlug);
			if (!lang) {
				return { tasks: [], schedules: [], events: [], activeReminders: [] };
			}
			languageId = lang.id;
		}

		const [tasks, schedules, events] = await Promise.all([
			this.calendarRepo.listTasks(languageId),
			this.calendarRepo.listSchedules(languageId),
			this.calendarRepo.listEvents(languageId)
		]);

		const activeReminders = tasks.filter((task) => {
			if (task.isCompleted) return false;
			const triggerAt = task.snoozedUntil ?? task.remindAt ?? task.dueAt;
			return triggerAt !== null && triggerAt <= nowMs;
		});

		return { tasks, schedules, events, activeReminders };
	}

	async createTask(input: StudyTaskCreateInput): Promise<StudyTask> {
		const languageId = await this.#resolveLanguageId(input.languageSlug);
		return this.calendarRepo.insertTask({
			id: randomUUID(),
			languageId,
			linkedDocumentId: input.linkedDocumentId ?? null,
			scheduleId: null,
			title: input.title,
			estimatedMinutes: input.estimatedMinutes ?? null,
			dueAt: input.dueAt ?? null,
			remindAt: input.remindAt ?? null,
			tags: input.tags,
			now: Date.now()
		});
	}

	async updateTask(id: string, input: StudyTaskUpdateInput, nowMs = Date.now()): Promise<StudyTask> {
		const snoozedUntil =
			input.snoozeMinutes !== undefined
				? nowMs + input.snoozeMinutes * 60_000
				: input.snoozedUntil;

		const completedAt =
			input.isCompleted === undefined ? undefined : input.isCompleted ? nowMs : null;

		const updated = await this.calendarRepo.updateTask(id, {
			title: input.title,
			estimatedMinutes: input.estimatedMinutes,
			dueAt: input.dueAt,
			remindAt: input.remindAt,
			snoozedUntil,
			isCompleted: input.isCompleted,
			completedAt,
			tags: input.tags
		});
		if (!updated) throw new CalendarEntityNotFoundError('Task', id);
		return updated;
	}

	async deleteTask(id: string): Promise<void> {
		const ok = await this.calendarRepo.deleteTask(id);
		if (!ok) throw new CalendarEntityNotFoundError('Task', id);
	}

	async createSchedule(input: StudyScheduleCreateInput): Promise<StudySchedule> {
		const languageId = await this.#resolveLanguageId(input.languageSlug);
		return this.calendarRepo.insertSchedule({
			id: randomUUID(),
			languageId,
			title: input.title,
			activityType: input.activityType,
			rule: {
				frequency: input.frequency,
				daysOfWeek: input.frequency === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : input.daysOfWeek
			},
			startTimeHhmm: input.startTimeHhmm,
			durationMinutes: input.durationMinutes,
			reminderEnabled: input.reminderEnabled,
			now: Date.now()
		});
	}

	async updateSchedule(id: string, input: StudyScheduleUpdateInput): Promise<StudySchedule> {
		const updated = await this.calendarRepo.updateSchedule(id, input);
		if (!updated) throw new CalendarEntityNotFoundError('Schedule', id);
		return updated;
	}

	async deleteSchedule(id: string): Promise<void> {
		const ok = await this.calendarRepo.deleteSchedule(id);
		if (!ok) throw new CalendarEntityNotFoundError('Schedule', id);
	}

	async createEvent(input: StudyEventCreateInput): Promise<StudyEvent> {
		const languageId = await this.#resolveLanguageId(input.languageSlug);
		return this.calendarRepo.insertEvent({
			id: randomUUID(),
			languageId,
			title: input.title,
			startsAt: input.startsAt,
			durationMinutes: input.durationMinutes,
			notes: input.notes ?? null,
			now: Date.now()
		});
	}

	async deleteEvent(id: string): Promise<void> {
		const ok = await this.calendarRepo.deleteEvent(id);
		if (!ok) throw new CalendarEntityNotFoundError('Event', id);
	}

	async #resolveLanguageId(slug?: string | null): Promise<string | null> {
		if (!slug) return null;
		const lang = await this.languages.findBySlug(slug);
		return lang?.id ?? null;
	}
}

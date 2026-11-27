import { asc, desc, eq } from 'drizzle-orm';
import type { DatabaseClient } from '$lib/server/db/client';
import {
	languages,
	studyEvents,
	studySchedules,
	studyTasks,
	type StudyEventRow,
	type StudyScheduleRow,
	type StudyTaskRow
} from '$lib/server/db/schema';
import type { StudyEvent, StudySchedule, StudyScheduleRule, StudyTask } from '$lib/shared/contracts';
import { parseStringArray } from './jsonHelpers';

function parseScheduleRule(raw: string): StudyScheduleRule {
	try {
		const parsed = JSON.parse(raw) as { frequency?: unknown; daysOfWeek?: unknown };
		const frequency = parsed.frequency === 'daily' ? 'daily' : 'weekly';
		const daysOfWeek = Array.isArray(parsed.daysOfWeek)
			? parsed.daysOfWeek.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
			: [1, 3, 5];
		return { frequency, daysOfWeek };
	} catch {
		return { frequency: 'weekly', daysOfWeek: [1, 3, 5] };
	}
}

export class CalendarRepository {
	constructor(private readonly database: DatabaseClient) {}

	async listTasks(languageId?: string): Promise<StudyTask[]> {
		const query = this.database.orm
			.select({ task: studyTasks, languageSlug: languages.slug })
			.from(studyTasks)
			.leftJoin(languages, eq(studyTasks.languageId, languages.id));

		const rows = languageId
			? await query
					.where(eq(studyTasks.languageId, languageId))
					.orderBy(asc(studyTasks.isCompleted), asc(studyTasks.dueAt), desc(studyTasks.createdAt))
			: await query.orderBy(asc(studyTasks.isCompleted), asc(studyTasks.dueAt), desc(studyTasks.createdAt));

		return rows.map((row) => this.#mapTask(row.task, row.languageSlug));
	}

	async findTaskById(id: string): Promise<StudyTask | undefined> {
		const row = await this.database.orm
			.select({ task: studyTasks, languageSlug: languages.slug })
			.from(studyTasks)
			.leftJoin(languages, eq(studyTasks.languageId, languages.id))
			.where(eq(studyTasks.id, id))
			.get();
		return row ? this.#mapTask(row.task, row.languageSlug) : undefined;
	}

	async insertTask(input: {
		id: string;
		languageId: string | null;
		linkedDocumentId: string | null;
		scheduleId: string | null;
		title: string;
		estimatedMinutes: number | null;
		dueAt: number | null;
		remindAt: number | null;
		tags: string[];
		now: number;
	}): Promise<StudyTask> {
		await this.database.orm.insert(studyTasks).values({
			id: input.id,
			languageId: input.languageId,
			linkedDocumentId: input.linkedDocumentId,
			scheduleId: input.scheduleId,
			title: input.title,
			estimatedMinutes: input.estimatedMinutes,
			dueAt: input.dueAt,
			remindAt: input.remindAt,
			snoozedUntil: null,
			isCompleted: false,
			completedAt: null,
			tagsJson: JSON.stringify(input.tags),
			createdAt: input.now,
			updatedAt: input.now
		});
		return (await this.findTaskById(input.id))!;
	}

	async updateTask(
		id: string,
		patch: Partial<{
			title: string;
			estimatedMinutes: number | null;
			dueAt: number | null;
			remindAt: number | null;
			snoozedUntil: number | null;
			isCompleted: boolean;
			completedAt: number | null;
			tags: string[];
		}>
	): Promise<StudyTask | undefined> {
		const existing = await this.findTaskById(id);
		if (!existing) return undefined;
		await this.database.orm
			.update(studyTasks)
			.set({
				...(patch.title !== undefined ? { title: patch.title } : {}),
				...(patch.estimatedMinutes !== undefined ? { estimatedMinutes: patch.estimatedMinutes } : {}),
				...(patch.dueAt !== undefined ? { dueAt: patch.dueAt } : {}),
				...(patch.remindAt !== undefined ? { remindAt: patch.remindAt } : {}),
				...(patch.snoozedUntil !== undefined ? { snoozedUntil: patch.snoozedUntil } : {}),
				...(patch.isCompleted !== undefined ? { isCompleted: patch.isCompleted } : {}),
				...(patch.completedAt !== undefined ? { completedAt: patch.completedAt } : {}),
				...(patch.tags !== undefined ? { tagsJson: JSON.stringify(patch.tags) } : {}),
				updatedAt: Date.now()
			})
			.where(eq(studyTasks.id, id));
		return this.findTaskById(id);
	}

	async deleteTask(id: string): Promise<boolean> {
		const existing = await this.findTaskById(id);
		if (!existing) return false;
		await this.database.orm.delete(studyTasks).where(eq(studyTasks.id, id));
		return true;
	}

	async listSchedules(languageId?: string): Promise<StudySchedule[]> {
		const query = this.database.orm
			.select({ schedule: studySchedules, languageSlug: languages.slug })
			.from(studySchedules)
			.leftJoin(languages, eq(studySchedules.languageId, languages.id));

		const rows = languageId
			? await query.where(eq(studySchedules.languageId, languageId)).orderBy(asc(studySchedules.startTimeHhmm))
			: await query.orderBy(asc(studySchedules.startTimeHhmm));

		return rows.map((row) => this.#mapSchedule(row.schedule, row.languageSlug));
	}

	async findScheduleById(id: string): Promise<StudySchedule | undefined> {
		const row = await this.database.orm
			.select({ schedule: studySchedules, languageSlug: languages.slug })
			.from(studySchedules)
			.leftJoin(languages, eq(studySchedules.languageId, languages.id))
			.where(eq(studySchedules.id, id))
			.get();
		return row ? this.#mapSchedule(row.schedule, row.languageSlug) : undefined;
	}

	async insertSchedule(input: {
		id: string;
		languageId: string | null;
		title: string;
		activityType: string;
		rule: StudyScheduleRule;
		startTimeHhmm: string;
		durationMinutes: number;
		reminderEnabled: boolean;
		now: number;
	}): Promise<StudySchedule> {
		await this.database.orm.insert(studySchedules).values({
			id: input.id,
			languageId: input.languageId,
			title: input.title,
			activityType: input.activityType,
			ruleJson: JSON.stringify(input.rule),
			startTimeHhmm: input.startTimeHhmm,
			durationMinutes: input.durationMinutes,
			reminderEnabled: input.reminderEnabled,
			isActive: true,
			createdAt: input.now,
			updatedAt: input.now
		});
		return (await this.findScheduleById(input.id))!;
	}

	async updateSchedule(
		id: string,
		patch: Partial<{
			title: string;
			startTimeHhmm: string;
			durationMinutes: number;
			reminderEnabled: boolean;
			isActive: boolean;
		}>
	): Promise<StudySchedule | undefined> {
		const existing = await this.findScheduleById(id);
		if (!existing) return undefined;
		await this.database.orm
			.update(studySchedules)
			.set({
				...(patch.title !== undefined ? { title: patch.title } : {}),
				...(patch.startTimeHhmm !== undefined ? { startTimeHhmm: patch.startTimeHhmm } : {}),
				...(patch.durationMinutes !== undefined ? { durationMinutes: patch.durationMinutes } : {}),
				...(patch.reminderEnabled !== undefined ? { reminderEnabled: patch.reminderEnabled } : {}),
				...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
				updatedAt: Date.now()
			})
			.where(eq(studySchedules.id, id));
		return this.findScheduleById(id);
	}

	async deleteSchedule(id: string): Promise<boolean> {
		const existing = await this.findScheduleById(id);
		if (!existing) return false;
		await this.database.orm.delete(studySchedules).where(eq(studySchedules.id, id));
		return true;
	}

	async listEvents(languageId?: string): Promise<StudyEvent[]> {
		const query = this.database.orm
			.select({ event: studyEvents, languageSlug: languages.slug })
			.from(studyEvents)
			.leftJoin(languages, eq(studyEvents.languageId, languages.id));

		const rows = languageId
			? await query.where(eq(studyEvents.languageId, languageId)).orderBy(asc(studyEvents.startsAt))
			: await query.orderBy(asc(studyEvents.startsAt));

		return rows.map((row) => this.#mapEvent(row.event, row.languageSlug));
	}

	async insertEvent(input: {
		id: string;
		languageId: string | null;
		title: string;
		startsAt: number;
		durationMinutes: number;
		notes: string | null;
		now: number;
	}): Promise<StudyEvent> {
		await this.database.orm.insert(studyEvents).values({
			id: input.id,
			languageId: input.languageId,
			title: input.title,
			startsAt: input.startsAt,
			durationMinutes: input.durationMinutes,
			notes: input.notes,
			createdAt: input.now,
			updatedAt: input.now
		});
		const row = await this.database.orm
			.select({ event: studyEvents, languageSlug: languages.slug })
			.from(studyEvents)
			.leftJoin(languages, eq(studyEvents.languageId, languages.id))
			.where(eq(studyEvents.id, input.id))
			.get();
		return this.#mapEvent(row!.event, row!.languageSlug);
	}

	async deleteEvent(id: string): Promise<boolean> {
		const row = await this.database.orm.select({ id: studyEvents.id }).from(studyEvents).where(eq(studyEvents.id, id)).get();
		if (!row) return false;
		await this.database.orm.delete(studyEvents).where(eq(studyEvents.id, id));
		return true;
	}

	#mapTask(row: StudyTaskRow, languageSlug: string | null): StudyTask {
		return {
			id: row.id,
			languageId: row.languageId,
			languageSlug,
			linkedDocumentId: row.linkedDocumentId,
			scheduleId: row.scheduleId,
			title: row.title,
			estimatedMinutes: row.estimatedMinutes,
			dueAt: row.dueAt,
			remindAt: row.remindAt,
			snoozedUntil: row.snoozedUntil,
			isCompleted: row.isCompleted,
			completedAt: row.completedAt,
			tags: parseStringArray(row.tagsJson),
			createdAt: row.createdAt,
			updatedAt: row.updatedAt
		};
	}

	#mapSchedule(row: StudyScheduleRow, languageSlug: string | null): StudySchedule {
		return {
			id: row.id,
			languageId: row.languageId,
			languageSlug,
			title: row.title,
			activityType: row.activityType,
			rule: parseScheduleRule(row.ruleJson),
			startTimeHhmm: row.startTimeHhmm,
			durationMinutes: row.durationMinutes,
			reminderEnabled: row.reminderEnabled,
			isActive: row.isActive,
			createdAt: row.createdAt,
			updatedAt: row.updatedAt
		};
	}

	#mapEvent(row: StudyEventRow, languageSlug: string | null): StudyEvent {
		return {
			id: row.id,
			languageId: row.languageId,
			languageSlug,
			title: row.title,
			startsAt: row.startsAt,
			durationMinutes: row.durationMinutes,
			notes: row.notes,
			createdAt: row.createdAt,
			updatedAt: row.updatedAt
		};
	}
}

import { fsrs, Rating, State, type Card, type Grade, type RecordLogItem } from 'ts-fsrs';
import type { FlashcardRating, FlashcardStateCode } from '$lib/shared/contracts';
import type { FlashcardScheduleUpdate, FlashcardWithVocabRecord } from '$lib/server/repositories/FlashcardRepository';

const RATING_MAP: Record<FlashcardRating, Grade> = {
	again: Rating.Again,
	hard: Rating.Hard,
	good: Rating.Good,
	easy: Rating.Easy
};

function formatInterval(fromMs: number, toMs: number): string {
	const diffMinutes = Math.max(1, Math.round((toMs - fromMs) / 60_000));
	if (diffMinutes < 60) return `${diffMinutes}m`;
	const diffHours = Math.round(diffMinutes / 60);
	if (diffHours < 24) return `${diffHours}h`;
	const diffDays = Math.round(diffHours / 24);
	if (diffDays < 30) return `${diffDays}d`;
	const diffMonths = Math.round(diffDays / 30);
	if (diffMonths < 12) return `${diffMonths}mo`;
	const diffYears = (diffDays / 365).toFixed(1).replace(/\.0$/, '');
	return `${diffYears}y`;
}

function toStateCode(state: State): FlashcardStateCode {
	if (state === State.Learning) return 1;
	if (state === State.Review) return 2;
	if (state === State.Relearning) return 3;
	return 0;
}

/**
 * Encapsulates ts-fsrs scheduling math, card conversion, and interval preview formatting.
 * Keeps ts-fsrs library details isolated inside a single domain class.
 */
export class FsrsDeckSession {
	readonly #scheduler = fsrs({ enable_fuzz: false, enable_short_term: true });

	toFsrsCard(record: FlashcardWithVocabRecord): Card {
		return {
			due: new Date(record.dueAt),
			stability: record.stability,
			difficulty: record.difficulty,
			elapsed_days: record.elapsedDays,
			scheduled_days: record.scheduledDays,
			learning_steps: record.learningSteps,
			reps: record.reps,
			lapses: record.lapses,
			state: record.state as State,
			last_review: record.lastReviewAt ? new Date(record.lastReviewAt) : undefined
		};
	}

	previewIntervals(record: FlashcardWithVocabRecord, nowMs = Date.now()): Record<FlashcardRating, string> {
		const now = new Date(nowMs);
		const outcomes = this.#scheduler.repeat(this.toFsrsCard(record), now);
		return {
			again: formatInterval(nowMs, outcomes[Rating.Again].card.due.getTime()),
			hard: formatInterval(nowMs, outcomes[Rating.Hard].card.due.getTime()),
			good: formatInterval(nowMs, outcomes[Rating.Good].card.due.getTime()),
			easy: formatInterval(nowMs, outcomes[Rating.Easy].card.due.getTime())
		};
	}

	scheduleReview(
		record: FlashcardWithVocabRecord,
		rating: FlashcardRating,
		nowMs = Date.now()
	): {
		update: FlashcardScheduleUpdate;
		log: {
			rating: number;
			state: number;
			dueAt: number;
			stability: number;
			difficulty: number;
			elapsedDays: number;
			lastElapsedDays: number;
			scheduledDays: number;
			reviewedAt: number;
		};
	} {
		const grade = RATING_MAP[rating];
		const outcome: RecordLogItem = this.#scheduler.next(this.toFsrsCard(record), new Date(nowMs), grade);
		const nextCard = outcome.card;
		const log = outcome.log;

		return {
			update: {
				state: toStateCode(nextCard.state),
				dueAt: nextCard.due.getTime(),
				stability: nextCard.stability,
				difficulty: nextCard.difficulty,
				elapsedDays: Math.max(0, Math.round(nextCard.elapsed_days)),
				scheduledDays: Math.max(0, Math.round(nextCard.scheduled_days)),
				learningSteps: Math.max(0, Math.round(nextCard.learning_steps)),
				reps: nextCard.reps,
				lapses: nextCard.lapses,
				lastReviewAt: nowMs
			},
			log: {
				rating: Number(log.rating),
				state: Number(log.state),
				dueAt: log.due.getTime(),
				stability: log.stability,
				difficulty: log.difficulty,
				elapsedDays: Math.max(0, Math.round(log.elapsed_days)),
				lastElapsedDays: Math.max(0, Math.round(log.last_elapsed_days)),
				scheduledDays: Math.max(0, Math.round(log.scheduled_days)),
				reviewedAt: log.review.getTime()
			}
		};
	}
}

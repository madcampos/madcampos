// oxlint-disable no-magic-numbers

const wordSegmenter = new Intl.Segmenter('en', { granularity: 'word' });
const sentenceSegmenter = new Intl.Segmenter('en', { granularity: 'sentence' });

function countSyllables(word: string) {
	const normalizedWord = word.toLowerCase().replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/u, '');
	const syllables = normalizedWord.match(/[aeiouy]{1,2}/gu)?.length ?? 0;

	return Math.max(1, syllables);
}

function getTextData(text: string) {
	const words = Array.from(wordSegmenter.segment(text))
		.filter(({ isWordLike, segment }) => isWordLike && /\p{L}/u.test(segment))
		.map(({ segment }) => segment);

	if (words.length === 0) {
		return {
			words: [],
			sentenceCount: 0,
			syllableCount: 0
		};
	}

	const sentenceCount = Array.from(sentenceSegmenter.segment(text))
		.filter(({ segment }) => /\p{L}/u.test(segment))
		.length;
	const syllableCount = words.reduce((total, word) => total + countSyllables(word), 0);

	return {
		words,
		sentenceCount,
		syllableCount
	};
}

function smog(text: string) {
	const { words, sentenceCount } = getTextData(text);

	if (sentenceCount === 0) {
		return 100;
	}

	const polysyllables = words.filter((word) => countSyllables(word) >= 3).length;

	const grade = 1.043 * Math.sqrt((polysyllables * 30) / sentenceCount) + 3.1291;

	return Math.max(0, Math.min(100, ((20 - grade) / (20 - 3.1291)) * 100));
}

function fleschKincaid(text: string) {
	const { words, sentenceCount, syllableCount } = getTextData(text);

	if (sentenceCount === 0) {
		return 100;
	}

	const grade = 0.39 * (words.length / sentenceCount) + 11.8 * (syllableCount / words.length) - 15.59;

	return Math.max(0, Math.min(100, ((20 - grade) / 20) * 100));
}

export function getReadabilityScores(text: string) {
	return {
		smog: smog(text),
		fleschKincaid: fleschKincaid(text)
	};
}

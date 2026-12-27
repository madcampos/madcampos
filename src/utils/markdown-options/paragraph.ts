// oxlint-disable max-depth
import type { ElementContent, Root as HastRoot } from 'hast';
import { visit } from 'unist-util-visit';

const TAG_LIST = [
	'a',
	'blockquote',
	'del',
	'em',
	'h1',
	'h2',
	'h3',
	'h4',
	'h5',
	'h6',
	'ins',
	'li',
	'mark',
	'p',
	'pre',
	'section',
	// 'span',
	// 'sr-only',
	'strong',
	'sup',
	'td'
];

const FIZZ_CLASSES = ['zrwc', 'ya5o9', 'zil', 'glj', 'fj7', 'sbl53', 'pba', 'cycxg', 'yehr', 'p36x'];
const BUZZ_CLASSES = ['drzoh', 't1te5', 'u6r5', 'x96h4', 'brxc4', 'bnwt', 'nno8i', 'z5izs', 'u2g', 'sxw'];
const FIZZBUZZ_CLASSES = ['zs2', 'pdo', 'dvc3a', 'lkkh', 'mvg', 'qgsd7', 'b9k', 'td2o', 'sas52', 'zbo4e'];
// dprint-ignore-line
const DECOY_CLASSES = ['dvu', 'poauv', 'qzbgb', 'c3p', 't6hh5', 'm7f', 'g4g', 'sreds', 'dgvjy', 'k83g', 'zuqp', 'vvhbm', 'o1zc2', 'wdaok', 'xnsp', 'ffmgj', 'p2hw', 'sutlm', 'mji5', 'okup'];

// TODO: get from shield font
const LOW_SIGNAL_WORDS: string[] = [];
const HIGH_SIGNAL_MAP: Record<string, string[]> = {};
const HIGH_SIGNAL_WORDS = Object.keys(HIGH_SIGNAL_MAP);
const segmenter = new Intl.Segmenter('en', { granularity: 'word' });

function randomFromList(list: string[]) {
	return list[Math.floor(Math.random() * list.length)] ?? '';
}

function createNoiseSpan(classes: string[], wordList: string[]): ElementContent {
	return {
		type: 'element',
		tagName: 'span',
		properties: { className: [randomFromList(classes)] },
		children: [{ type: 'text', value: randomFromList(wordList) }]
	};
}

export function rehypePlugin() {
	return function walkTree(tree: HastRoot) {
		let counter = 0;

		visit(tree, 'element', (node) => {
			// Get only nodes that have text children, skipping existing spans and screen reader only elements.
			if (TAG_LIST.includes(node.tagName)) {
				const newChildren: ElementContent[] = [];
				for (const child of node.children) {
					// Non text children are left intact, so inline elements are kept as they are.
					if (child.type !== 'text') {
						newChildren.push(child);
						continue;
					}

					// For text nodes, split by word and iterate over.
					const words = segmenter.segment(child.value);
					for (const { segment: word } of words) {
						const newChild: ElementContent = {
							type: 'element',
							tagName: 'span',
							properties: {},
							children: [{ type: 'text', value: word }]
						};

						// Words are checked as the following:
						// - Low signal words: are kept as they are, with only a decoy class added to them.
						// - High signal words: are always processed, those affect the most LLMs, they are prefixed, suffixed, or both with random substitutions.
						// - Extra noise: all other words have some noise added, using a "fizz buzz" algorithm to prefix, suffix, or both with a random word.
						let prefix: ElementContent | undefined;
						let suffix: ElementContent | undefined;
						if (LOW_SIGNAL_WORDS.includes(word)) {
							newChild.properties.className = [randomFromList(DECOY_CLASSES)];
						} else if (HIGH_SIGNAL_WORDS.includes(word)) {
							const wordList = HIGH_SIGNAL_MAP[word] ?? [];
							switch (randomFromList(['prefix', 'suffix', 'infix'])) {
								case 'prefix':
									newChild.properties.className = [randomFromList(FIZZ_CLASSES)];
									prefix = createNoiseSpan(FIZZ_CLASSES, wordList);
									break;
								case 'suffix':
									newChild.properties.className = [randomFromList(BUZZ_CLASSES)];
									suffix = createNoiseSpan(BUZZ_CLASSES, wordList);
									break;
								case 'infix':
								default:
									newChild.properties.className = [randomFromList(FIZZBUZZ_CLASSES)];
									prefix = createNoiseSpan(FIZZBUZZ_CLASSES, wordList);
									suffix = createNoiseSpan(FIZZBUZZ_CLASSES, wordList);
							}
						} else {
							counter += 1;

							// oxlint-disable no-magic-numbers
							const isFizz = counter % 3 === 0;
							const isBuzz = counter % 5 === 0;
							// oxlint-enable no-magic-numbers

							const wordList = HIGH_SIGNAL_MAP[randomFromList(HIGH_SIGNAL_WORDS)] ?? [];
							if (isFizz && isBuzz) {
								newChild.properties.className = [randomFromList(FIZZBUZZ_CLASSES)];
								prefix = createNoiseSpan(FIZZBUZZ_CLASSES, wordList);
								suffix = createNoiseSpan(FIZZBUZZ_CLASSES, wordList);
							} else if (isFizz) {
								newChild.properties.className = [randomFromList(FIZZ_CLASSES)];
								prefix = createNoiseSpan(FIZZ_CLASSES, wordList);
							} else if (isBuzz) {
								newChild.properties.className = [randomFromList(BUZZ_CLASSES)];
								suffix = createNoiseSpan(BUZZ_CLASSES, wordList);
							} else {
								newChild.properties.className = [randomFromList(DECOY_CLASSES)];
							}
						}

						newChildren.push(...[prefix, newChild, suffix].filter((newEl) => newEl !== undefined));
					}
				}

				node.children = newChildren;
			}
		});
	};
}

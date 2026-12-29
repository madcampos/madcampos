import { BlobWriter, ZipWriter } from '@zip.js/zip.js';
import type { APIRoute } from 'astro';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';

import LogoSvg from '../../components/Logo/LogoSvg.astro';

type LogoThemes =
	| 'ai-slop'
	| 'christmas'
	// | 'cork-board'
	| 'dark'
	| 'hacker'
	| 'halloween'
	| 'high-contrast'
	| 'light'
	| 'low-contrast'
	| 'negative'
	| 'system'
	| 'uwu'
	| 'y2k';
export type AllLogoThemes = 'all' | LogoThemes;
type LogoSizes = 'full' | 'micro' | 'mini';
export type AllLogoSizes = 'all' | LogoSizes;

interface LogoItemStyle {
	fill?: string;
	stroke?: string;
	strokeWidth?: string;
	styles?: string;
}

interface LogoStyle {
	part?: LogoItemStyle;
	text?: LogoItemStyle & {
		font?: string,
		fontWeight?: string
	};
	extras?: LogoItemStyle;
}

const styles: Record<LogoThemes, LogoStyle> = {
	'system': {
		part: { fill: '#0080ff' },
		text: { fill: '#ff8000', font: "'Mecano-Light', 'Mecano', monospace", fontWeight: '300' }
	},
	'light': {
		part: { fill: '#0080ff' },
		text: { fill: '#ff8000', font: "'Mecano-Light', 'Mecano', monospace", fontWeight: '300' }
	},
	'dark': {
		part: { fill: '#0080ff' },
		text: { fill: '#ff8000', font: "'Mecano-Light', 'Mecano', monospace", fontWeight: '300' }
	},
	'low-contrast': {
		part: { fill: '#70b4ff' },
		text: { fill: '#ffa233', font: "'Mecano-Light', 'Mecano', monospace", fontWeight: '300' }
	},
	'high-contrast': {
		part: { fill: '#fab005' },
		text: { fill: '#f76707', font: "'Mecano-Light', 'Mecano', monospace", fontWeight: '300' }
	},
	'negative': {
		part: { fill: '#0080ff', styles: 'filter: url(#photo-negative)' },
		text: { fill: '#ff8000', styles: 'filter: url(#photo-negative)', font: "'Mecano-Light', 'Mecano', monospace", fontWeight: '300' }
	},
	'uwu': {
		part: { fill: '#1e90ff', stroke: '#ffb6c1', strokeWidth: '5rem' },
		text: { fill: '#1e90ff', font: "'Segoe Print', 'Bradley Hand', Chilanka, TSCu_Comic, casual, cursive", fontWeight: '700' },
		extras: { fill: '#1e90ff', stroke: '#9932cc', strokeWidth: '1rem' }
	},
	'y2k': {
		part: { fill: 'url(#sunset)', stroke: 'cyan', strokeWidth: '2rem' },
		text: {
			fill: 'cyan',
			stroke: 'hotpink',
			strokeWidth: '0.5rem',
			font: "'Comic Sans MS', 'Segoe Print', 'Bradley Hand', Chilanka, TSCu_Comic, casual, cursive",
			fontWeight: '700'
		}
	},
	'hacker': {
		part: { fill: 'lime' },
		text: { fill: 'seagreen', font: "'Chicago', 'Cascadia Code', 'Fira Code', 'Roboto Mono', 'Monaco', 'Courier New', 'Courier', monospace", fontWeight: '700' }
	},
	'halloween': {
		part: { fill: 'orange' },
		extras: { fill: '#282828' },
		text: { fill: 'goldenrod', font: "'Comic Sans MS', 'Segoe Print', 'Bradley Hand', Chilanka, TSCu_Comic, casual, cursive" }
	},
	'christmas': {
		part: { fill: 'url(#candy-cane)', stroke: '#ffe3e3', strokeWidth: '1rem' },
		text: { fill: '#37b24d', stroke: '#133d1b', strokeWidth: '1rem', font: "'Comic Sans MS', 'Segoe Print', 'Bradley Hand', Chilanka, TSCu_Comic, casual, cursive" }
	},
	'ai-slop': {
		part: { fill: 'teal' },
		text: { fill: 'royalblue', font: "'Mecano-Light', 'Mecano', monospace", fontWeight: '300' }
	}
	// 'cork-board': {
	// 	part: { fill: '#0080ff' },
	// 	text: { fill: '#ff8000' }
	// }
};

async function renderLogoToFile(size: LogoSizes, theme: LogoThemes, style: LogoStyle) {
	const container = await AstroContainer.create();
	const logoString = await container.renderToString(LogoSvg, {
		props: {
			subtitle: 'Test',
			shortSubtitle: 'Test',
			size,
			theme,
			style
		}
	});

	const svgString = logoString.replace(/^<svg/iu, '<svg version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"');

	return new File([svgString], `logo${theme === 'system' ? '' : `-${theme}`}-${size}.svg`, { type: 'image/svg+xml', lastModified: new Date().getTime() });
}

async function createZipFile(files: File[]) {
	const zipBlobWriter = new BlobWriter();
	const zipWriter = new ZipWriter(zipBlobWriter, {
		compressionMethod: 8,
		level: 9,
		useWebWorkers: false
	});

	for (const file of files) {
		// oxlint-disable-next-line no-await-in-loop
		await zipWriter.add(file.name, file.stream());
	}

	await zipWriter.close();

	return zipBlobWriter.getData();
}

export const GET: APIRoute = async () => {
	const sizes: LogoSizes[] = ['full', 'mini', 'micro'];
	// oxlint-disable-next-line typescript/consistent-type-assertions typescript/no-unsafe-type-assertion
	const stylesList = Object.entries(styles) as [LogoThemes, LogoStyle][];
	const logos = await Promise.all(
		stylesList.flatMap(([theme, style]) => sizes.map(async (size) => renderLogoToFile(size, theme, style)))
	);

	const zipFile = await createZipFile(logos);

	return new Response(zipFile, {
		status: 200,
		headers: {
			'Content-Type': 'application/zip'
		}
	});
};

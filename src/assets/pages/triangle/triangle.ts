const cardNumber = document.querySelector<HTMLInputElement>('#registration-credit-card-number');

if (cardNumber) {
	const cardBrandIcons = document.querySelectorAll<HTMLElement>('#registration-card-brands [data-card-brand]');

	cardNumber.addEventListener('input', () => {
		// oxlint-disable no-magic-numbers
		const digits = cardNumber.value.replace(/\D/gu, '');
		const firstTwo = Number(digits.slice(0, 2));
		const firstFour = Number(digits.slice(0, 4));
		const firstSix = Number(digits.slice(0, 6));

		let brand = 'generic';

		if (digits) {
			if (digits.startsWith('4')) {
				brand = 'visa';
			} else if (digits.startsWith('34') || digits.startsWith('37')) {
				brand = 'amex';
			} else if ((firstTwo >= 51 && firstTwo <= 55) || (firstFour >= 2221 && firstFour <= 2720)) {
				brand = 'mastercard';
			} else if (/^35(?:2[89]|[3-8]\d)/u.test(digits)) {
				brand = 'jcb';
			} else if (/^3(?:0[0-5]|[68])/u.test(digits)) {
				brand = 'diners';
			} else if (/^6011|^65|^64[4-9]/u.test(digits) || (digits.length >= 6 && firstSix >= 622126 && firstSix <= 622925)) {
				brand = 'discover';
			} else if (digits.startsWith('62')) {
				brand = 'unionpay';
			}
		}

		for (const icon of cardBrandIcons) {
			icon.hidden = icon.dataset['cardBrand'] !== brand;
		}
		// oxlint-enable no-magic-numbers
	});
}

const registrationForm = document.querySelector<HTMLFormElement>('#registration-dialog form');
const registrationDialog = document.querySelector<HTMLElement>('#registration-dialog');
const thankYouDialog = document.querySelector<HTMLElement>('#registration-thank-you');

registrationForm?.addEventListener('submit', (evt) => {
	evt.preventDefault();

	registrationDialog?.hidePopover();
	thankYouDialog?.showPopover();
});

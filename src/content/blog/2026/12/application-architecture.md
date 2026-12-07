---
title: Frontend Application Architecture in 2027
summary: My wishes for organizing frontend applications in 2027
createdAt: 2026-12-07T00:14:35.633-05:00
tags:
  - Frontend
  - Application Architecture
  - HTML
  - Web Development
image: ./assets/pillars-of-creation.jpg
imageAlt: The Pillars of Creation. Three dark brown columns of gas and dust illuminated by starlight.
imageRights: "[2014 Hubble WFC3/UVIS Image of M16](https://science.nasa.gov/asset/hubble/2014-hubble-wfc3uvis-image-of-m16/)"
---

This idea has been in my mind for a while, it is the result of my observations building applications in the wild and my own opinions on how good frontend applications should be architected.

Those are ideas that can apply to basically any tool that you use to build your applications as they are more general and not tied to some specific tool.

## The guidelines

1. Use the platform first, invent the wheel second
2. Think in boxes and slots
3. Be future proof, simple, and maintainable
4. It is okay to repeat yourself some times
5. Write for extension, add escape hatches, and expose primitives

## Use the platform first, invent the wheel second

It's spelled out: use the platform!

There is no reason to have a `btn` class when you have `<button>` elements. Applying a class may make the element look a certain way, but is brittle and unless you [do a lot of work](/blog/2026/07/accessibility-from-scratch/), it **will not** provide the existing functionality the native element provides.

An argument here may be that you want to adapt heading levels (`<h1>`, `<h2>`, etc.) to have different font sizes. Then use a class for font sizes like `size-1`, or `size-2` and not for simulating heading levels. This makes clear the intent helps avoid mixing up styles and semantics.

```css
/* DO */
.size-1 { font-size: 1rem; }
.size-2 { font-size: 1.2rem; }

/* DON'T */
.h1 { font-size: 2rem; }
.h2 { font-size: 1.5rem; }
```

There are times where the platform doesn't provide a specific pattern, like when creating tabs, or cards. Then create a component for it. But still try to keep closer to the platform.

One such example is using custom html elements. They are simply tags with a `-` in the name. The advantage here is that custom elements don't look like all the other `<div>`s in the code that are meaningless on their own, they add a clear name to your component instead of tucking the name away in a list of `class`es.

Another advantage of custom elements is that they have only [some attributes](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes) associated with them, giving you freedom to name your attributes however you like without fear of classing with existing behaviour from other elements.

```html
<!-- All valid for custom element attributes and don't clash with other attributes -->
<my-card size="large" round type="info" icon="small">
	<!-- ... -->
</my-card>
```

In broad terms, this also includes styling the base html elements first and applying changes on top of that, so the cascade works in your favour.

CSS layers add an easy way to ensure the priority of styles is kept between base elements, components, or adjustments. Here is an example of layers sequence:

```css
@layer lib, vars, fonts, base, components, pages, accesibility, print;
```

- `lib`: third party libraries and design systems.
- `vars`: variables for controlling the application.
- `fonts`: custom font definitions and application wide font family combinations.
- `base`: the native HTML elements and their styles.
- `components`: more complex components or ones that are not covered by base html elements.
- `pages`: the views, pages, or whatever you want to call them, that compose the application on a higher level.
- `accessibility`: overrides for accessibility.
- `print`: overrides for printing the page.

## Think of boxes and slots

When creating components, think of them as a box with some gaps of where things should be. The component should be an exoskeleton to enhance the content and not constrain it.

Most frameworks either use the `<slot>` element or have some equivalent representation of it, react being the exception here where you pass elements that go in a certain place as props.

Using [Declarative Shadow DOM](https://web.dev/articles/declarative-shadow-dom) we can create HTML only elements with slots like this:

```html
<my-card>
	<!-- The component structure -->
	<template shadowrootmode="open">
		<header>
			<slot name="header"></slot>
		</header>
		<card-content>
			<slot></slot>
		</card-content>
		<footer>
			<slot name="footer"></slot>
		</footer>
	</template>

	<!-- The content -->
	<h2 slot="header">Card header</h2>

	<p>Some card content</p>

	<button slot="footer">Primary Action</button>
	<button slot="footer">Secondary Action</button>
</my-card>
```

The component here controls the structure and provides places for the content to go. The slots allow for some customization like a card with no header or no footer, without making changes to the component itself.

It also gives control for the content to change styles as needed without adding complexity to the component. For example, a card on the sidebar may have titles in a different colour than the card in the main body content. This can be easily controlled by the parent of both the card and the content rather than adding more attributes to change the card itself.

## Be future proof, simple and maintainable

The web is very backwards compatible, things should just work and keep working without breaking. Where you can, choose tools that behave in the same way and make maintenance easier. Your project should not break because of a version change (I'm looking at you react).

This is an overarching theme and will show up in all the other points, but using what the platform has to offer (and [it has a ton to offer](https://developer.mozilla.org/en-US/docs/Web/API)) should be the first step, only then enhance and build on top of it.

Basically, the less code we keep, the easier it is to maintain. It doesn't matter if it is humans, machines, or whatever else, code has to be maintained, so be frugal with it and make future you's life easier.

Keep your code short, to the point, and without unnecessary elements/parts.

## It's okay to repeat yourself sometimes

We all sing the mantra of K.I.S.S. (Keep It Super Simple). _But_... It's not always the best choice.

It is a balance between repeating and reusing code, on one hand, too much repetition makes the code brittle and hard to maintain; on the other hand, making components too generic cause them to be over complex.

Personally, if I write the same component more than 3 times, it is a sign to combine some of those components. Also doing refactoring to find potential candidates for combining is a good way to find balance.

Unfortunately when to combine components and when to keep them separate comes with both experience and a high level view of the project.

## Write for extension, add escape hatches, and expose primitives

This is specially relevant for libraries and components being shared, even if internally.

_Escape hatches_ are ways to expose some of the component behaviour or provide more profound ways of customization. This includes firing events, providing methods that can be overwritten, or taking callbacks as parameters for some functionality.

The component should work by default, but still provide meaningful ways of intervening and customizing it without changing the component.

If meaningful customization is not that easy, but some functionality is still nice to have, the component should be extensible. This is where classes shine as subclassing provides extensibility without re-implementing everything from the parent class.

If everything else fails, expose the primitives, the building blocks, used to create the component's functionality so someone could recreate it and adapt for what they need.

## In closing

These guidelines are just that in the end, guidelines. Although I wish people to follow them, I can't force projects to change. But I hope at least they serve as a guiding star for an ideal architecture.

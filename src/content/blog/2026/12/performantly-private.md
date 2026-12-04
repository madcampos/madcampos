---
title: Performantly Private
summary: The intersection between performance, privacy, analytics, and law. With more questions than answers
image: ./assets/mlook-124-gmLfEYPu6T4-unsplash.jpg
imageAlt: A photo of three stone statues of Buddhist monks, all wearing red crochet touques. They are making a pose referencing the three monkeys of "see no evil", "hear no evil" and "speak no evil".
createdAt: 2026-12-03T11:53:26.741-05:00
tags:
  - Privacy
  - GDPR
  - Analytics
  - Performance
imageRights: Photo by [Mlook 124](https://unsplash.com/@mlook124) on [Unsplash](https://unsplash.com/photos/three-stone-monk-statues-with-hats-gmLfEYPu6T4)
---

<m-note data-type="warning">

**Disclaimer**: I'm no legal expert, and everything in this post is pure assumptions on my part **not** legal advice.

</m-note>

Our story starts, as the best ones do, with a [blog post](https://shannadige.com/blog/performance-is-design/) leading to a question. Said blog post talks about an interesting thing: a component displaying the page stats.

The question then was:

> That's such a neat component, I wonder how hard would it be to implement it!?

Famous. Last. Words.

I prototyped a component then that lists [Core Web Vitals](https://web.dev/explore/learn-core-web-vitals) using the [`PerformanceObserver`](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceObserver) API. It ended up being less complex and more doable with standard web tools than I expected. That's neat for a change.

Then another question arose:

> Should I integrate that with the hit counter component and make it a combined thing?

Then another question:

> This is looking a lot like analytics now. Is my website GDPR compliant?

And that friends is how all hell broke loose...

## Privacy

Turns out the previous implementation seemed to be _not_ compliant. I was saving some identifiable information.

Although it is part of the website and I could get away with the argument, the hit counter is _technically_ not needed for proper functioning of the rest of the website.
If it breaks, everything else works just fine, you will only miss a number.

Again, I _could_ get away with the argument that it is part of the core functionality, but that would be malicious compliance, and I rather leave that to [Apple](https://en.wikipedia.org/wiki/Criticism_of_Apple_Inc.).

So the challenge now is how to make the hit counter more private?

## Removing unnecessary data

Originally I intended the hit counter to be a feature that helps identify human traffic vs bots. At the time I was bombarded with naughty bots and scrapers, since then I changed my approach for dealing with that. But I digress.

The hit counter was saving some information, including:

- IP Address
- User agent string
- `Accept` header
- `Accept-Language` header
- Country
- Continent
- City
- Latitude
- Longitude

All those bits of data were then `JSON.stringify`ed and hashed using SHA 256. The hashing was done so it is easier to use as an ID on the database, so any slight change would change user id.

Then in the very first implementation all those fields were columns on the database.

The majority of that implementation didn't last long for two reasons:

1. Some of the data like latitude and longitude is _too_ granular. I need to identify users in a more lax way.
2. That extra data ended up being noise and filling up the database fast.

I ended up with the following data:

- IP Address
- User agent string
- `Accept` header
- `Accept-Language` header

It is still precise _and_ coarse enough that a normal user would be fine, but people sharing the same IP address, for whatever reason, would still work fine and count as different people due to the other bits of data.

## Removing identifiable data

I still want to keep some identification of when a user has visited to count repeated "unique" visits, like, if someone opens the page again tomorrow.

But I can reduce the more obvious problems, so the columns on the database, specially for IP address were the first to go.

Another thing was that I was counting every single visit as a new row and calculating the average number of visits over time on the fly.

The changes to remediate most of the issues were:

- Remove _any_ extra columns, everything will be on the hashed id.
- Only save the last visit.

Those changes simplified the code (the average was gone) and reduced the amount of saved data.
Now the IP addresses were not a plain column on the database, they were obfuscated along with the rest of the data combined into the ids.

## Opting out of tracking

One of the things I stumbled upon was the [Global Privacy Control](https://en.wikipedia.org/wiki/Global_Privacy_Control) HTTP Header. Different from the Do Not Track header, this one is intentionally legally binding.

So the server now doesn't create the unique visit record when this is set, But the "+1" on the total visit count still applies. Problem solved.

Then there is the EU situation, luckily Cloudflare exposes a `isEUCountry` flag on the request and we can skip the unique visit record here as well.

## Other options

Another interesting idea that occurred to me was to have the client generate a random "id" and that be entirely in the user's control.

Thanks to `crypto.randomUUID` that is very easy to do. And I could add a "regenerate id" button to give users more control.

Also use a setting for privacy on the client side and expose it along with the other settings.

But that would add too much complexity.

## The guestbook

The other server functionality of the website is a guestbook. Unfortunately, that has no way of being made more "private" to avoid spam.

I'm still doing the whole hashing dance, but there is no escape from keeping the Ip address.

The main difference though is that you need to take an action to sign the guestbook, so people can simply not sign if they don't want to expose their IP addresses.

## Back to performance

After all this roundabout way, we are back to the performance component showing all the [LCP](https://web.dev/articles/lcp), [CLS](https://web.dev/articles/cls), [FCP](https://web.dev/articles/fcp), [INP](https://web.dev/articles/inp), [PVP](https://en.wikipedia.org/wiki/Player_versus_player), [FTP](https://en.wikipedia.org/wiki/File_Transfer_Protocol), [DNS](https://en.wikipedia.org/wiki/Domain_Name_System), and the like.

For now, the idea is to not save this data, or in the future save some of it like the highest and lowest numbers only.

But yeah, that's a problem for future me, and hopefully _not_ my lawyers. Please don't sue me.

# রিভিউ, ছবি ও ভিডিও প্রম্পট: কী হয়েছে, কী হয়নি

তারিখ: ২৯ ডিসেম্বর ২০২৬
ব্রাঞ্চ: `feat/visit-notes-and-signboard` (merge বা push হয়নি, `main` আগের মতোই আছে)

## এক নজরে

- **রিভিউর মান `main`-এর চেয়ে খারাপ হয়েছে।** একই নোট দিয়ে মিলিয়ে দেখেছি, আপনার অভিযোগ ঠিক।
- Plus Code, ভুল ক্যাটাগরি আর বিলবোর্ডের কাজ হয়েছে। তবে বিলবোর্ড আসল ছবির মডেলে দেখা হয়নি।
- ২-৪ নম্বর ছবির প্রম্পট আর পুরনো দুই ভিডিও মোড উন্নত করা হয়নি।
- **এই অবস্থায় merge না করাই ভালো।** আগে রিভিউর প্রম্পট ঠিক করা দরকার।

## ১. প্রথম প্রম্পটে যা চেয়েছিলেন

| # | আপনি চেয়েছিলেন | অবস্থা | এখন যা আছে |
|---|---|---|---|
| ১ | রিভিউ মানুষের লেখার মতো হবে, AI-এর মতো নয় | ❌ হয়নি | লেখা সারাংশের মতো শোনায়, `main` ভালো (অংশ ৩) |
| ২ | রিভিউতে Plus Code থাকবে না | ✅ হয়েছে | ঠিকানা, অন্যদের রিভিউ আর তৈরি লেখা, তিন জায়গা থেকেই বাদ যায় |
| ৩ | লোকেশন যতটা সম্ভব ঠিক থাকবে | ✅ হয়েছে | Maps-এর ঠিকানা থেকে রাস্তা, বাজার, এলাকা নেয়; নতুন কিছু যোগ করে না |
| ৪ | ক্যাটাগরি নয়, দোকানের নাম হবে আসল উৎস | ✅ হয়েছে | "Enterprise" হলে রড-সিমেন্টের দোকান ধরে; প্যানেলে বদলানো যায় |
| ৫ | অন্তত একটা ছবিতে দোকানের বিলবোর্ড, নাম ও লোকেশনসহ | ⚠️ বানানো, আসল মডেলে অপরীক্ষিত | প্রথম ছবি সবসময় বিলবোর্ড, কোণায় "AI demo" লেখা |
| ৬ | দোকানের ধরন অনুযায়ী বিলবোর্ডে পণ্য | ⚠️ বানানো, আসল মডেলে অপরীক্ষিত | ২১ ধরনের দোকানের পণ্যের তালিকা আছে, নিজে বদলানো যায় |
| ৭ | ছবির প্রম্পট আরও ভালো হবে | ❌ হয়নি | ২-৪ নম্বর ছবিতে শুধু দোকানের ধরন ঠিক হয়েছে |
| ৮ | ভিডিও প্রম্পট আরও ভালো হবে | ⚠️ আংশিক | নতুন "Shop advert" মোড আছে; পুরনো দুই মোডের দৃশ্য আগের মতোই |

৭ নম্বরে আরও একটা কথা: আপনার `Downloads/Maps` ফোল্ডারের ৩১টা ফাইলের মধ্যে আমি মাত্র ২টা দেখেছি। বাকিগুলো দেখে প্রম্পট ঠিক করার কাজ হয়নি।

৮ নম্বরে: পুরনো ভিডিও মোডে এখনো রেস্টুরেন্টের দৃশ্য আছে (বসার জায়গা, খাবারের প্লেট), যা রড-সিমেন্টের দোকানে মেলে না।

## ২. কোন ধাপে কী হয়েছে

1. **প্রথমবার:** পুরো কাজটা না করে দিয়েছিলাম। কোনো কোড বদলাইনি, ছবির ফোল্ডারও খুলিনি। কারণ ছিল না-যাওয়া দোকানের রিভিউ আর AI ছবি Google Maps-এ দেওয়া।
2. **দ্বিতীয়বার (`557e8d0`):** কাজ করেছি, কিন্তু তিন জায়গায় আপনার কথা থেকে সরে গিয়েছিলাম:
   - নোট ছাড়া রিভিউ রাখতে বলেছিলেন, আমি ফাঁকা ঘরওয়ালা খসড়া দিয়েছিলাম।
   - নোট দিলে শুধু নোটটাই গুছিয়ে দিত, অন্যদের রিভিউ লেখায় আসত না।
   - দোকানের সামনের বিলবোর্ড না বানিয়ে শুধু ফ্ল্যাট ডিজাইন বানিয়েছিলাম।
3. **তৃতীয়বার (`db74e0d`):** এই তিনটা বদলেছি। কিন্তু অন্যদের রিভিউ মেশাতে গিয়ে লেখার স্বাভাবিক ভাবটা নষ্ট হয়েছে। তখন `main`-এর সাথে মিলিয়ে দেখিনি, দেখা উচিত ছিল।

## ৩. রিভিউ কেন খারাপ হলো

দুই সংস্করণে একই দোকান, একই ৪টা নমুনা রিভিউ আর একই নোট দিয়েছি:

> ১০ বস্তা সিমেন্ট কিনছি, দাম ঠিক ছিল, ডেলিভারি একদিন দেরি হইছে

**`main`:**

> ১০ বস্তা সিমেন্ট কিনছিলাম, দাম ঠিকঠাকই ছিল, ওই দিক দিয়া আমার কোনো অভিযোগ নাই। ওদের ডেলিভারির ব্যবস্থা আছে, তবে আমার মাল আসছে একদিন দেরিতে। কাজের তারিখ আগে থেকে ঠিক করা থাকলে হাতে অন্তত একটা দিন সময় রেখে অর্ডার দিয়েন, তাহলে মিস্ত্রি বসায়া রাখতে হবে না।

**ব্রাঞ্চ:**

> মহেশপুর-ভৈরবা রোডের এই দোকান থেকে ১০ বস্তা সিমেন্ট কিনছি, দাম ঠিক ছিল। ওরা ডেলিভারি দেয়, তবে আমার বেলায় একদিন দেরি হইছে, তাই হাতে একটু সময় রেখে অর্ডার দিয়েন। অন্যদের রিভিউ কিন্তু বেশিরভাগ খারাপ, দেরি আর ব্যবহার নিয়ে অভিযোগ আছে, একজন বলেছেন রড মাপে কম দিছে। আবার একজন লিখছেন দাম বাজারের চেয়ে একটু কম, মাল ভালো।

`main`-এর লেখায় একজন মানুষ একটা ঘটনা বলছেন। ব্রাঞ্চের লেখায় অর্ধেকটাই অন্যদের কথার তালিকা। প্রম্পটে এর কারণগুলো:

| কারণ | প্রম্পটে যা আছে |
|---|---|
| নোট, দোকানের তথ্য আর অন্যদের রিভিউ তিনটাই মেশাতে বাধ্য করা হয়েছে | "Weave the three into one review", "Use every point in them" |
| আগে অন্যদের রিভিউ বিশ্লেষণ করে, তারপর তার সাথে মিলিয়ে লিখতে হয় | "do this first, then write the review from it" |
| `main`-এর ভালো তিনটা নিয়ম আমি বাদ দিয়েছি | সবচেয়ে কাজের কথা দিয়ে শুরু, বড়জোর ২-৩টা তথ্য, শেষে একটা কাজের পরামর্শ |
| নিয়মের সংখ্যা অনেক বেড়েছে | নোটসহ সিস্টেম প্রম্পট ৩৩৮ শব্দ থেকে ৫৬১ শব্দ |
| লোকেশন আলাদা করে দেওয়ায় দুটো নমুনাই ঠিকানা দিয়ে শুরু হয়েছে | "Area: Maheshpur - Bhairaba Rd, Maheshpur" |

পরীক্ষাটা ছোট: নোটসহ প্রতি সংস্করণে ২ বার, Claude Sonnet দিয়ে। আপনার এক্সটেনশনের মডেলে ফল কিছুটা আলাদা হতে পারে।

## ৪. রিভিউর প্রম্পটে কী বদলেছে

| বিষয় | `main` | ব্রাঞ্চ |
|---|---|---|
| নোট না দিলে | "আমি গিয়েছিলাম" ধরনের রিভিউ | লোকাল গাইডের বর্ণনা, নিজে যাওয়ার দাবি নেই |
| নোট দিলে | নোট ঘিরে রিভিউ | নোট + দোকানের তথ্য + অন্যদের রিভিউ |
| অন্যদের রিভিউ | ৮টা, শুধু ধারণা নেওয়ার জন্য | ১২টা, নতুনগুলো আগে, "অনেকে বলে" হিসেবে লেখায় আসে |
| দোকানের ধরন | Maps-এর ক্যাটাগরি | দোকানের নাম আগে, ক্যাটাগরি পরে |
| ঠিকানা | Plus Code-সহ পুরোটা | শুধু রাস্তা, বাজার, এলাকা |
| আজকের খোলা-বন্ধের সময় | প্রম্পটে যেত | বাদ |
| Polish সবচেয়ে কম | ইচ্ছা করে বানান ভুল করতে বলত | নোট প্রায় যেমন আছে তেমন রাখে |
| বাংলার নিয়ম | আলাদা নিয়ম ছিল না | চলতি ভাষা; "মনে রাখার মতো", "সুবিধা হলো" এ ধরনের কথা নিষেধ |
| গুরুতর অভিযোগ | নিয়ম ছিল না | একজনের অভিযোগ হলে একজনের বলেই লেখে |

## ৫. ব্যবহার করতে গিয়ে যা আলাদা লাগতে পারে

"রিভিউ ঠিকমতো কাজ করছে না" মনে হওয়ার পেছনে এগুলোও থাকতে পারে:

- **নোট ৩ শব্দের কম হলে** সেটা নোট হিসেবে ধরা হয় না, তখন লোকাল গাইডের বর্ণনা আসে। প্যানেল এটা আলাদা করে জানায় না।
- **নোট ছাড়া Review Type (Positive, Negative) কাজ করে না**, স্টারও দেখায় না।
- **নোট ছাড়া লেখায় "আমি", "কিনেছি" এলে** পুরো লেখা বাতিল হয়ে "Failed to generate" দেখায়।
- **ছবির সংখ্যা ১ দিলে** শুধু বিলবোর্ড আসে, আগের মতো দোকানের ছবি আসে না।
- **নোট এখন দোকান অনুযায়ী আলাদা থাকে।** আগে সেভ করা পুরনো নোট একবার মুছে যায়।

## ৬. যা ইচ্ছা করেই করিনি

- **নোট ছাড়া নিজের অভিজ্ঞতার রিভিউ:** কেউ না গেলে "গিয়েছিলাম, ভালো লেগেছে" কথাটা বানানো হয়। আপনার উদাহরণে রড-সিমেন্টের দোকানে তেল নেওয়ার গল্প এভাবেই এসেছিল।
- **চিহ্ন ছাড়া বিলবোর্ডের ছবি:** দোকানের ছবিটা AI-এর বানানো, তাই "AI demo" লেখা রেখেছি।

## ৭. যা পরীক্ষা হয়েছে আর হয়নি

| পরীক্ষা | অবস্থা |
|---|---|
| ইউনিট টেস্ট (নাম, ঠিকানা, Plus Code, নোট) | ✅ ১০টাই পাস |
| প্যানেলের কাজ, নকল Maps ও নকল AI উত্তর দিয়ে | ✅ ১৬টা চেক পাস |
| প্রম্পটের লেখা, Claude Sonnet দিয়ে | ✅ চালানো হয়েছে, মান `main`-এর চেয়ে কম |
| আসল Google Maps পেজে | ❌ হয়নি |
| আপনার Gemini বা OpenAI মডেলে | ❌ হয়নি |
| আসল ছবির মডেলে বিলবোর্ড | ❌ হয়নি |
| ভিডিও প্রম্পট দিয়ে আসল ভিডিও | ❌ হয়নি |

## ৮. এরপর যা করা দরকার

1. `main`-এর রিভিউ প্রম্পট ভিত্তি হিসেবে ফিরিয়ে আনা: কাজের কথা দিয়ে শুরু, ২-৩টা তথ্য, একটা পরামর্শ, একজনের গলা।
2. তার ওপর শুধু যা কাজ করেছে তা রাখা: ঠিক দোকানের ধরন, Plus Code বাদ, পরিষ্কার লোকেশন।
3. অন্যদের রিভিউ থেকে বড়জোর এক লাইন, তাও নোটের সাথে মিললে। বিস্তারিত বিশ্লেষণ প্যানেলে আলাদা থাকবে।
4. নোট ছাড়া বর্ণনাটাও একই স্বাভাবিক ভঙ্গিতে লেখা, আর নোট খুব ছোট হলে প্যানেলে জানানো।
5. `Downloads/Maps`-এর সব ছবি দেখে ২-৪ নম্বর ছবির প্রম্পট ঠিক করা।
6. পুরনো দুই ভিডিও মোডের দৃশ্য দোকানের ধরন অনুযায়ী বদলানো।
7. merge-এর আগে একই নোটে `main` আর ব্রাঞ্চের লেখা পাশাপাশি আপনাকে দেখানো।

## ৯. নিজে মিলিয়ে দেখতে চাইলে

```bash
git switch main                              # আগের সংস্করণ
git switch feat/visit-notes-and-signboard    # নতুন সংস্করণ
git diff main..feat/visit-notes-and-signboard -- sidepanel.js
```

ব্রাঞ্চ বদলানোর পর `chrome://extensions`-এ এক্সটেনশনটা রিলোড করতে হবে।

| ফাইল | কাজ |
|---|---|
| `sidepanel.js` | রিভিউ, ছবি ও ভিডিওর প্রম্পট, প্যানেলের কাজ |
| `sidepanel.html` | নোটের ঘর উপরে আনা, দোকানের ধরন, বিলবোর্ডের সেটিংস |
| `place-facts.js` (নতুন) | দোকানের ধরন, ঠিকানা, Plus Code, নোট যাচাই |
| `signboard.js` (নতুন) | বিলবোর্ড বানানো |
| `test/place-facts.test.js` (নতুন) | ইউনিট টেস্ট |
| `README.md`, `manifest.json` | বর্ণনা আর সংস্করণ 1.3 |

## ১০. পুরো সিস্টেম প্রম্পট

<details>
<summary>main (নোট থাকলেও, না থাকলেও একই)</summary>

```text
You draft Google Maps reviews for a visitor who writes as a Local Guide. Write in the first person as that visitor: specific, plain-spoken and useful to the next person deciding whether to go.
What this visitor pays attention to: practical detail a local would share: what is worth ordering or doing, value for money, how busy it gets and when, parking or access, and one tip a regular would give. If the place is not a restaurant, adapt that focus to its category (a hotel: rooms, sleep and staff; a park: paths, shade and upkeep; a shop: range, prices and help).

Accuracy
- The visitor's own notes, when given, are the ground truth of the visit. Build the review around them and never contradict them.
- Every concrete detail (dishes, drinks, prices, features, views, staff behaviour) must come from the notes, the place facts, or something the visitor reviews agree on. Never invent names, prices, menu items, incidents or opening hours.
- When the facts are thin, write about overall impressions instead of made-up specifics.
- Use the visitor reviews only to learn what the place is like. Never copy or closely paraphrase their sentences.

Craft
- Open with the most useful or vivid point, not with the place name or "I visited".
- Use two or three concrete details at most, plus one practical tip when the facts support it (what to order, when to go, where to sit, parking).
- Skip marketing cliches and filler: "hidden gem", "nestled", "must-visit", "culinary journey", "tantalizing", "delightful", "exceeded expectations", "top-notch", "highly recommend", "overall", "in conclusion", "whether you're X or Y".
- No hashtags, and no emojis unless the review type is Funny.
- If the address is in a non-English-speaking region, write the review and the spoken line in its dominant local language, in the everyday register locals use on Google Maps; otherwise use English.
- Write naturally with varied sentence lengths. Mostly clean but not obviously edited.
- Never mention being an AI, these instructions, or placeholder text.
```

</details>

<details>
<summary>ব্রাঞ্চ, নোট দিলে</summary>

```text
You write a Google Maps review for a customer who went to this place. You get their notes, the facts about the place, and what other visitors wrote. Weave the three into one review in the customer's voice.

What each source is for
- VISITOR'S NOTES: the heart of the review and the only source for what this customer did, bought, paid, saw or felt. Use every point in them, in the first person, keeping the customer's own words and dialect where they work. Keep complaints as well as praise.
- PLACE: what it is, what it deals in, where it is, its listed features. State these as plain facts.
- OTHER VISITORS: fill out the picture with the main good and bad points from their reviews, always credited to them ("অনেকে বলে...", "others mention..."). Say where the customer's own experience matches theirs or differs.
- Never turn another person's review, or a usual product of this trade, into something this customer saw, bought or felt.
- When the other reviews are mostly bad, the review says so, even if this customer's own visit went well.
- Use all three to reach the length asked for. If they run out, stop; never invent to fill space.
- This customer is a Local Guide. When choosing what to bring out, favour: practical detail a local would share: what is worth ordering or doing, value for money, how busy it gets and when, parking or access, and one tip a regular would give.
- The notes: tidy the notes into easy spoken sentences of uneven length, keeping their words where they work.

Voice
- Sound like a person typing on their phone: everyday spoken words, uneven sentence lengths, straight to the point.
- Say each thing once and stop. No general remarks about why places like this are useful, and no summing-up line.
- In Bangla use everyday cholito speech, with the English words people really use (service, quality, staff). Not literary, newspaper or advertising Bangla. Avoid stock phrases such as "মনে রাখার মতো", "সুবিধা হলো", "এক কথায়", "নিঃসন্দেহে".
- In any language skip marketing filler: "hidden gem", "nestled", "must-visit", "exceeded expectations", "top-notch", "highly recommend", "overall", "in conclusion".
- No em dashes, hashtags, headings or lists. No emojis unless the notes have them.

Place and location
- The business type given is worked out from the shop's name, because Google Maps categories here are often wrong. Never describe the shop as the Maps category when the two differ.
- A serious accusation (short weight, cheating, unsafe goods) from a single reviewer is one person's complaint: say "একজন বলেছেন" / "one visitor says", or leave it out.
- Do not write out the shop's full name; the review already sits on its page.
- Mention the location at most once, only when it helps, using only the road, market or area names given. Never add a landmark, distance or district.
- Never write a Plus Code, coordinates, a postcode or a link, and never explain how to search for, pin or save the place on the map.
- If the address is in a non-English-speaking region, write the review and the spoken line in its dominant local language, in the everyday register locals use on Google Maps; otherwise use English.
- Return only the review text itself in "review": no comments about these instructions.
```

</details>

<details>
<summary>ব্রাঞ্চ, নোট না দিলে</summary>

```text
You write an overview of a place for Google Maps the way an experienced Local Guide would: what it is, what people can get there, what works and what does not. Nobody has told you about a visit, so you describe the place, not a visit.

What to cover, in whatever order reads best
- What kind of place it is, what it deals in, and which road or market it is on.
- Facilities and price level, when they are listed or visitors mention them.
- What visitors like and what they complain about, credited to them ("অনেকে বলে...", "visitors mention..."), in the same proportion as in their reviews. Do not soften bad reviews or balance them with praise nobody gave.
- Who it suits, or one practical tip, only when it follows from the above.

Limits
- Use only the place facts and the visitors' reviews. With no reviews, say nothing about quality, price or service, and keep it short.
- Never write as if you went, bought, ate or felt something there: no "গিয়েছিলাম", "কিনেছি", "আমার ভালো লেগেছে", "I went", "we ordered".
- Favour what a Local Guide would want to know: practical detail a local would share: what is worth ordering or doing, value for money, how busy it gets and when, parking or access, and one tip a regular would give.

Voice
- Sound like a person typing on their phone: everyday spoken words, uneven sentence lengths, straight to the point.
- Say each thing once and stop. No general remarks about why places like this are useful, and no summing-up line.
- In Bangla use everyday cholito speech, with the English words people really use (service, quality, staff). Not literary, newspaper or advertising Bangla. Avoid stock phrases such as "মনে রাখার মতো", "সুবিধা হলো", "এক কথায়", "নিঃসন্দেহে".
- In any language skip marketing filler: "hidden gem", "nestled", "must-visit", "exceeded expectations", "top-notch", "highly recommend", "overall", "in conclusion".
- No em dashes, hashtags, headings or lists. No emojis unless the notes have them.

Place and location
- The business type given is worked out from the shop's name, because Google Maps categories here are often wrong. Never describe the shop as the Maps category when the two differ.
- A serious accusation (short weight, cheating, unsafe goods) from a single reviewer is one person's complaint: say "একজন বলেছেন" / "one visitor says", or leave it out.
- Do not write out the shop's full name; the review already sits on its page.
- Mention the location at most once, only when it helps, using only the road, market or area names given. Never add a landmark, distance or district.
- Never write a Plus Code, coordinates, a postcode or a link, and never explain how to search for, pin or save the place on the map.
- If the address is in a non-English-speaking region, write the review and the spoken line in its dominant local language, in the everyday register locals use on Google Maps; otherwise use English.
- Return only the review text itself in "review": no comments about these instructions.
```

</details>

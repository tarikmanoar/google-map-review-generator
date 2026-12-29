# Maps AI Review Generator

A Manifest V3 Chrome side panel for drafting a review from your own notes, checking what other visitors reported and creating illustrated storefronts and video prompts.

## Run locally

1. In `chrome://extensions`, enable Developer mode and choose **Load unpacked**. Select the repository root containing `manifest.json`. If already loaded, click **Reload** and reopen the panel.
2. Open one place on Google Maps. Open the extension and configure Gemini, an OpenAI-compatible endpoint or the Copilot proxy. Copilot supports text and video prompts only.
3. Check the automatically detected **Place Type**. A specific trade in the title wins. “Enterprise” defaults to building materials when the title gives no stronger clue. This is a guess. Correct it before generating.
4. Optionally add **Your Visit Notes**. A short phrase such as “দাম বেশি” counts. Empty quick-start labels do not. Select the review type and open **Advanced Review Settings** to choose a persona, language, length and up to three variants.
5. Turn **Generate Images too** off for a text-only run. Click **Generate AI Review** or press Ctrl/Cmd+Enter. The first usable draft is copied automatically when permitted. If all personal drafts are filtered out, the panel shows your original notes for editing and skips auto-copy and history. Check the details before using a draft. The extension does not submit it.

## Personalising the draft

**My Writing Style** accepts up to 600 characters from your own writing. Use a short sample that sounds like you. The prompt separates its wording from the facts of this visit. Clear the field to stop including the sample. Choose **বাংলা** to force Bangla, even if the listing and reviews are in English.

With these notes

> ১০ বস্তা সিমেন্ট কিনছি, দাম ঠিক ছিল, ডেলিভারি একদিন দেরি হইছে

a sample Local Guide draft could read

> এখান থেকে ১০ বস্তা সিমেন্ট কিনছি। দামটা ঠিকই ছিল, তবে মালটা হাতে পাইছি একদিন দেরিতে।

The model is asked to keep visitor feedback in **What Other Visitors Say**. With both optional fields empty, the selected persona still writes a full review using listing details and recurring observations. First-person recommendations are welcome. Personal incidents and suggested stars require notes. Long targets 5–7 connected sentences and 90–150 words. Saved length preferences take priority. Review type changes the emphasis only where evidence supports it.

## Photos and video

**Image Generation Settings** controls one to four outputs. Parks, landmarks, places of worship, educational institutions and transit locations start with a location photo and use a scenic video in the first video mode. For shops, the first image is a storefront mockup with a mounted sign by default. It takes **two image requests**, one for the product artwork and one for the facade. The extension draws the name and optional area locally. Storefront exports have no corner label. The panel identifies the image as generated. **Flat design** takes one request. Check the area and illustrated goods before rendering. Leave an unknown area blank.

![Jess Tower computer mall concept](docs/jess-tower.png)

This concept was edited with ImageGen using the supplied Jess Tower storefront and corridor as references. It illustrates the design goal and does not verify the actual storefront. Select **Shopping mall** for an arcade with multiple shops. Jess Tower in Jashore defaults to computers and accessories. Other malls can pick up the same focus from topics or repeated comments. Edit **Goods Shown** to override the illustrations.

The 3:2 signboard canvas exports at 2304×1536 for 2K and 3840×2560 for 4K. The underlying facade detail depends on the image provider. The extension tries a higher resolution facade with GPT Image 2 and supports compatible endpoints that accept only the standard size.

With **Vary the shot** enabled, the remaining slots use a wide layout, a close detail and a different medium view. Uploaded references and optional Maps references guide the facade and photos. The printed product strip has its own prompt. OpenAI-compatible providers that reject image edits fall back to text-only rendering. **Re-render Images** uses the editable scene setting without rewriting your review.

Video prompts are composed locally. Shop advert uses the signboard as the opening frame. Google Flow uses your character tag and supplies a matching still prompt. Other tools use an anonymous visitor. Videos default to 12 seconds and remember shorter choices per tool. The Bangla speech toggle works without notes. Choose Traveler or Local Guide under Persona Style. Flow directs the character to speak. Other modes use a voiceover. Disable speech for ambient sound only. Use **Rebuild** to replace a manually edited prompt. The extension does not render video.

## Data and checks

Preferences, including the style sample and last place's notes, are stored in extension local storage. Provider keys and up to 25 history entries use Chrome's local extension storage. A text request sends place details, up to 12 visible reviews, your notes and any style sample to the selected provider. Repeat avoidance also sends recent openings. Image requests can include reference photos. Optional ImgBB uploads send generated images to ImgBB.

Run `node --test` from the repository root. The tests require no keys or installed packages. The earlier [branch report](docs/review-changes-report.md) describes the state before these updates.

## License

Open-source and free to use or modify for personal and educational purposes.

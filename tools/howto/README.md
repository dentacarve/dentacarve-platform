# How-to videos and printable guides

Everything in the DentaCarve help centre (`/help` on the website) comes from one
source: `apps/web/src/content/help/<lang>/{dentist,designer,admin,ui}.ts`.
Each article's steps are, at the same time:

- the numbered steps on the website and in the PDF,
- the captions in the video,
- the lines the voice reads.

Change the text there, then re-record the video so they stay the same.

## What you need running

- API on :4000 and the website on :3000, with the dev database (seeded demo accounts).
- For phone videos: Metro on :8081 and the iOS Simulator "DF iPhone 14 Plus" with
  the dev app, signed in as the demo dentist. The dev-only link
  `dentaforge://dev/howto?locale=xx` switches the app language and hides developer
  warnings (`apps/mobile/src/lib/devHowto.ts`; it does nothing in store builds).
- macOS voices: Samantha (en), Majed (ar), Thomas (fr), Milena (ru). Better
  "Premium" voices can be added in System Settings → Accessibility → Spoken
  Content, then set `HOWTO_VOICE_EN=…` etc. (see `src/config.ts`).

## Commands

```bash
cd tools/howto
pnpm record dentist-sign-in-web --lang=en       # one video, one language
pnpm record dentist-sign-in-web                 # one video, all four languages
pnpm record designer --lang=en,fr               # every designer video
pnpm record all                                 # everything (takes hours)
pnpm pdf                                        # the 12 printable guides
```

Videos go to `apps/web/public/help/videos/<lang>/<article-id>.mp4` (+ `.jpg`
poster); PDFs to `apps/web/public/help/pdf/<lang>/`. The help pages pick them up
automatically; a language without its own video falls back to English.

## How a video is made

1. `src/flows/<article-id>.ts` says what to click for each step (website:
   Playwright, `src/web/driver.ts`; phone: idb + simctl, `src/app/driver.ts`).
   Labels are looked up from the app's own translation files, so one script
   records all four languages.
2. `prepare` makes fresh demo data through the API (`src/fixtures.ts`), so every
   recording starts clean and never touches real customer data.
3. The voice for each step is generated (`say`), the step is held until the
   voice line ends, then `src/assemble.ts` adds the title card, captions, tap
   rings, voice and end card with ffmpeg.

Rules: demo accounts and demo data only. Never record `sample-data/real-cases`
or the real super-admin account.

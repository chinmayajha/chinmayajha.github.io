---
title: Three months to make Appium behave
description: Chinmay Jha's plan for a three-month open source fellowship on Appium, and the work behind it.
---
The same test should do the same thing on every phone and every desktop. With Appium, the open source tool that drives real apps for testing, it often doesn't. I've been fixing that one bug at a time. I'd like three months to do it properly.

## The plan

| Month | What I do | What you can check |
|---|---|---|
| 1 | Run at least 40 gestures on Android 16 and 17 and on iOS 26 and 27 | An open test kit, a table of what works and what fails, and an issue or a fix for each failure |
| 2 | Start, stop and break session after session on Mac and Windows | Scripts and results in public on GitHub Actions |
| 3 | Answer two touch bugs on iOS that are open since [2024](https://github.com/appium/WebDriverAgent/issues/924) and [2025](https://github.com/appium/WebDriverAgent/issues/999), then run everything again | The cause, a fix, or proof that each bug is gone, and a guide to the kit |

I work on it part-time, for INR 25,000 a month. That's INR 75,000 in total, with an update on the FOSS United forum each month.

## What I've built

- [Optics Framework](https://optics-framework.org) tests real apps the way a person uses them, on Android, iOS, web, desktop and TV. I'm one of the maintainers. I've written more than 1,000 commits since April, about two of every three, and 300 of my pull requests are merged. [Try it in your browser](https://optics-framework.org/playground).
- [airhand](https://github.com/chinmayajha/airhand) lets Python type, tap and swipe on any phone, computer or TV over Bluetooth. I wrote the library, and the C firmware for its ESP32 board. It has more than 12,000 downloads since November.
- [appium-xa11y-driver](https://chinmayajha.github.io/appium-xa11y-driver/) brings Appium to native desktop apps on macOS, Linux and Windows.
- [qwen-self-heal](https://chinmayajha.github.io/qwen-self-heal/) is a small AI model that finds buttons again after an app changes. On a real phone it recovered 113 of 114.

## What I've fixed in Appium

- Finding the web views of an app on Android took 2.2 seconds when another app was frozen. [Now it takes 0.25](https://github.com/appium/appium-android/pull/88).
- Screen rotations that start late [no longer fail on iOS](https://github.com/appium/appium-ios/pull/358).
- Chrome tests on Android [get the driver that fits the installed Chrome](https://github.com/appium/appium-android/pull/44).
- Other apps that connect [no longer stop the search for a web view on iOS](https://github.com/appium/appium-ios/pull/172).

Eight fixes are merged, and six more are in review.

## Where else my code runs

- **NestJS:** a route that fails [no longer sends the headers of the reply it didn't finish](https://github.com/nestjs/nest/pull/19030).
- **Jest:** a [crash after the cleanup of global values](https://github.com/jestjs/jest/pull/16550) is gone.
- **pnpm:** it said "Already up to date" and [skipped a runtime that the project had just asked for](https://github.com/pnpm/pnpm/pull/17882).
- **Lottie for iOS:** the main thread engine [draws repeaters](https://github.com/airbnb/lottie-ios/pull/2729).
- **dex:** a login that starts at the identity provider [now reaches the app](https://github.com/dexidp/dex/pull/5337).
- **wavesurfer.js:** a new plugin [colors the waveform by the frequency of the sound](https://github.com/katspaugh/wavesurfer.js/pull/4531).
- **ImageMagick:** eight image readers [check the size of a file before they reserve memory](https://github.com/ImageMagick/ImageMagick/pull/9267).
- **xa11y:** typing is correct [on French and German keyboards on Linux](https://github.com/xa11y/xa11y/pull/753). It's one of my {{xa11yCount}} pull requests there.

That's a small part of [{{pullCount}} merged pull requests in {{projectCount}} projects](/open-source).

## Say hello

I'm in Gurugram, and I finish my degree in electronics and economics at BITS Pilani in 2027. Write to me at [chinmayajha@gmail.com](mailto:chinmayajha@gmail.com).

This plan is also a [funding.json](/funding.json?raw) file.

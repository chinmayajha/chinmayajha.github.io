---
title: Projects by Chinmay Jha
description: Optics Framework, qwen-self-heal, airhand and appium-xa11y-driver, with what each one does and what Chinmay Jha built.
---
## Optics Framework

Optics Framework is an open-source framework from Mozark. With it, AI agents and code tap, type and read in real apps, as a person does. It works on phones, browsers, desktops, TVs, mainframes and Bluetooth devices.

Chinmay Jha is a maintainer, and since April 2026 has written about two of every three commits.

- Website: [optics-framework.org](https://optics-framework.org/)
- Run it in a browser: [playground](https://optics-framework.org/playground)
- Source: [mozarkai/optics-framework](https://github.com/mozarkai/optics-framework), Apache 2.0
- Install: `pip install optics-framework`

## qwen-self-heal

When an app changes, software can no longer find its buttons. Chinmay Jha fine-tuned a small AI model, Qwen3.5-2B, to find them again.

- On 96 apps kept out of its training, it finds 85% of buttons from their purpose alone, up from 78%.
- In a trial with one app on a real phone, it found 113 of 114.
- It runs on one GPU, so screenshots can stay in the building.

- Results: [chinmayajha.github.io/qwen-self-heal](https://chinmayajha.github.io/qwen-self-heal/)
- Article: [optics-framework.org/blog/small-model-self-heal](https://optics-framework.org/blog/small-model-self-heal)
- Source: [chinmayajha/qwen-self-heal](https://github.com/chinmayajha/qwen-self-heal), Apache 2.0

## airhand

With airhand, code can type, tap and swipe on any phone, computer or TV, with nothing installed on it. Chinmay Jha wrote the Python library, and the C firmware that turns an ESP32 board into a Bluetooth keyboard, mouse and touchscreen. People have downloaded it more than 12,000 times since November 2026.

- Install: `pip install airhand`
- Package: [pypi.org/project/airhand](https://pypi.org/project/airhand/)
- Source: [chinmayajha/airhand](https://github.com/chinmayajha/airhand), Apache 2.0

## appium-xa11y-driver

appium-xa11y-driver lets code press the real buttons in desktop apps on macOS, Linux and Windows. Chinmay Jha built it on xa11y, an open-source accessibility library where Chinmay has {{xa11yCount}} merged pull requests.

- Package: [npmjs.com/package/appium-xa11y-driver](https://www.npmjs.com/package/appium-xa11y-driver)
- Source: [chinmayajha/appium-xa11y-driver](https://github.com/chinmayajha/appium-xa11y-driver), MIT

# Новогодний уют / Cozy New Year

Уютная новогодняя игра для телефона: https://akylesog.github.io/novogoniy-dom/

## Как установить / How to install

**Android (RU).** Открой ссылку в Chrome (или Samsung Internet / Яндекс Браузере). На заставке нажми кнопку
«Установить на телефон» — или открой меню браузера ⋮ и выбери «Установить приложение» / «Добавить на главный экран».
Игра появится на главном экране, откроется на весь экран и будет работать без интернета. Кнопка «Назад» работает как
стрелка ← в игре; чтобы выйти, нажми «Назад» два раза на главном экране игры.

**iPhone (RU).** Открой ссылку в Safari, нажми «Поделиться» (квадрат со стрелкой вверх) → «На экран „Домой“» → «Добавить».
Запускай игру с иконки на экране «Домой» — так она открывается на весь экран, работает без интернета и звучит лучше.
Если звука нет — проверь, что iPhone не на беззвучном режиме.

**Android (EN).** Open the link in Chrome (or Samsung Internet / Yandex Browser). Tap «Установить на телефон» / “Install on
your phone” on the title screen — or use the browser menu ⋮ → “Install app” / “Add to Home screen”. It opens full-screen
and works offline. The back button works like the in-game ←; press it twice on the main screen to exit.

**iPhone (EN).** Open the link in Safari, tap Share (the square with an up arrow) → “Add to Home Screen” → “Add”. Launch it
from the home-screen icon: full-screen, offline, better sound. No sound? Check the silent switch.

## Development

```
npm install
npm run dev            # vite dev server (--host: open it on a phone on the same Wi-Fi)
npm run check          # typecheck + unit tests + build
npm run shots          # iPhone-sized screenshots
node scripts/devices.mjs [--engine firefox]   # screenshot matrix on Android phones, iPhone, iPad, desktop
node scripts/e2e/android.mjs                  # back button, install button, touch, audio unlock
npm run perf [-- --device android --weak --cpu 6]
```

Spec: ../SPEC.md · style: docs/STYLE.md · performance: docs/PERF.md

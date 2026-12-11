# weird fishes.

Статический журнал о рыбах на русском и английском языках. В каталоге 100 интерактивных досье и десять редакционных подборок. На главной показана рыба дня, а поиск работает по русским, английским и научным названиям. Фильтры по среде, цвету и форме можно сочетать. В разделе «Мои рыбы» можно вести избранное, личный топ, коллекции и заметки.

[Открыть Weird Fishes на GitHub Pages](https://itmustbesta.github.io/weird-fishes/?v=3.2#/discover)

## Запуск

Запустите локальный сервер из папки проекта.

```sh
python -m http.server 4173 --bind 127.0.0.1
```

Откройте [локальную версию](http://127.0.0.1:4173/). Для запуска достаточно Python 3 и современного браузера. На Linux используйте `python3`, если команда `python` недоступна.

## Стек, проверка и сборка

В браузере работают HTML, CSS и JavaScript ES modules. Каталог, карты, изображения и шрифты поставляются вместе с исходниками. Node.js 22+ нужен для проверки каталога, Python 3 — для локального сервера и скриптов данных.

```sh
node scripts/validate.mjs
python -B scripts/prepare.py --offline
node scripts/validate.mjs
```

Офлайн-сборка пересоздаёт JSON из сохранённых данных. Версия Pillow для обработки медиа зафиксирована в `requirements-media.txt`. [Инструкция по обновлению каталога](CATALOG.md)

## Личная библиотека

Избранное, топ, коллекции и заметки хранятся в `localStorage` для каждого профиля браузера и адреса сайта. Публикация сохраняет локальную библиотеку по её исходному адресу. Для переноса на Pages используйте **Мои рыбы → Резервная копия библиотеки → Экспорт JSON** в локальной копии и **Импорт JSON** на опубликованном сайте. Перед заменой текущей библиотеки приложение проверяет данные и запрашивает подтверждение. RU / EN сохраняется отдельно для этого же адреса. Резервная копия по-прежнему содержит только данные библиотеки.

## Публикация

GitHub Pages публикует папку `/(root)` ветки `main` в режиме **Deploy from a branch**. Изменения в `main` запускают обновление сайта. Файл `.nojekyll` позволяет GitHub Pages обслуживать статические файлы напрямую. [Инструкция GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

Для другого статического хостинга разместите `index.html`, `styles.css`, `app.js`, `design.js`, `library.js`, `i18n.js`, `translations.js`, `visual.js`, папку `assets/` и файлы `data/catalog.json`, `data/world.json` в общей папке публикации с сохранением путей. Прямые ссылки вроде `#/fish/001` работают в подпапках.

## Codex Cloud

В **Settings → Codex Cloud → Environments** создайте окружение `weird-fishes` и выберите подключённый GitHub-репозиторий `itmustbesta/weird-fishes`. Начальная ветка для задач — `main`. Для обычной разработки достаточно Python 3 и Node.js 22+. [Официальное руководство по средам Codex Cloud](https://learn.chatgpt.com/docs/environments/cloud-environments)

| Параметр | Значение |
| --- | --- |
| Проверка | `node scripts/validate.mjs` |
| Сборка каталога | `python -B scripts/prepare.py --offline` |
| Предпросмотр | `python -m http.server 4173 --bind 0.0.0.0` |
| Установка | Для обычной разработки оставьте скрипт установки пустым. Для обработки медиа используйте `python -m venv .venv` и `.venv/bin/python -m pip install -r requirements-media.txt` |
| Переменные и секреты | Не требуются |
| Сеть | Для обычной работы достаточно офлайн-режима. Для обновления медиа разрешите PyPI и нужные хосты `en.wikipedia.org`, `commons.wikimedia.org`, `thumb.wikimedia.org`, `upload.wikimedia.org`, `api.gbif.org` |

## Файлы проекта

- [`index.html`](index.html), [`app.js`](app.js) и [`styles.css`](styles.css) содержат интерфейс и навигацию. [`design.js`](design.js) содержит списки визуальных признаков, среды обитания и редакционные подборки.
- [`translations.js`](translations.js) содержит перевод интерфейса, [`data/editorial-ru.txt`](data/editorial-ru.txt) — перевод досье.
- [`data/catalog.json`](data/catalog.json) — структурированный каталог для сайта.
- [`scripts/`](scripts/) — поиск материалов, сборка каталога, подготовка карты и проверка данных.
- [`AGENTS.md`](AGENTS.md) — устройство проекта и рабочие команды для Codex.
- [`CATALOG.md`](CATALOG.md) — добавление видов и обновление материалов.
- [`SOURCES.md`](SOURCES.md) — происхождение данных и реестр лицензий.
- [`TESTING.md`](TESTING.md) — результаты проверок и границы MVP.

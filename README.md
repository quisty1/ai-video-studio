# AI Video Studio

[English](#english) · [Русский](#русский)

## English

A local production pipeline that adds explanatory visuals to an already edited lesson recording. It takes a finished MP4 and the full lesson script, aligns the text to the speech with whisper.cpp, and renders scenes with Remotion and FFmpeg. The original video and the order and speed of the narration are preserved. Subtitles, music and avatars are outside the base pipeline.

### Set up and render a lesson

Use an Apple Silicon Mac, macOS 15+, Node.js 22+ and Homebrew. From the repository root:

```sh
brew install ffmpeg whisper-cpp
npm ci
npm run setup
npm run studio -- doctor
npm run studio -- new lesson-01
```

Place the finished recording at `input/lesson-01/video.mp4` and its plain text script alongside it as `script.txt`. Optional images or screen recordings go in `assets/`. Open the repository in Codex and ask it to produce the lesson. The CLI handles analysis and rendering; a Codex session prepares and reviews the creative plan. For a lesson with an approved plan, run `npm run studio -- build lesson-01`.

### Output and checks

Find the final MP4, thumbnail, report, scene checkpoints, and JSON analysis in `output/lesson-01/`. Edit `config/studio.json` for appearance, export and transcription settings. Run `npm run check` for TypeScript and automated tests, or `npm run test:e2e` for the full local transcription and render path. Package installation and the initial model and browser downloads need internet access.

## Русский

Локальный конвейер для оформления **уже смонтированной записи урока**. Вы даёте
видео и полный текст. В открытом Codex пишете «Смонтируй lesson-01». Codex читает
материалы, выбирает объясняющие сцены и запускает сборку. Повторяемые операции
выполняют TypeScript, whisper.cpp, Remotion и FFmpeg.

**Исходный файл не меняется.** Речь не режется, не ускоряется и не переставляется.
Субтитров, SRT, музыки, аватаров и платных API в базовом конвейере нет.

### Быстрый старт

Сначала установите зависимости, если ещё этого не сделали. Из корня репозитория:

```bash
npm run studio -- doctor
npm run studio -- new lesson-01
```

Замените `input/lesson-01/script.txt` полным текстом и положите рядом чистовое
`video.mp4`. Не добавляйте таймкоды или разметку для анимаций. Дополнительные ваши
изображения и записи демонстраций можно положить в `assets/`.

Откройте эту папку в Codex и напишите:

> Смонтируй lesson-01

Результаты находятся в `output/lesson-01/`: `final.mp4`, `thumbnail.png`, `report.md`,
`storyboard.json`, `creative-plan.json`, `analysis.json`, `final-quality.json` и
`checkpoints/index.html` с контрольным кадром каждой сцены.

### Установка на другом Mac

Нужны Apple Silicon, современная macOS (Remotion требует macOS 15+), Node.js 22+
и Homebrew. Сеть нужна только для установки пакетов, модели и браузера.

```bash
brew install ffmpeg whisper-cpp
npm ci
npm run setup
npx remotion skills add
npm run studio -- doctor
```

`setup` скачивает multilingual `ggml-base.bin` (148 MB), проверяет SHA-256 и
устанавливает локальный Chromium. Whisper использует Metal на Apple Silicon.
Установка не требует Python, PyTorch, аккаунта Hugging Face или токена.
Версии JavaScript-пакетов закреплены в `package-lock.json`.

Zod закреплён на исправленной версии 4.6.7 (включая вложенные зависимости).
Remotion 4.0.539 рекомендует 4.5.4, поэтому его Studio CLI выводит предупреждение о
версии. Здесь Zod используется только для JSON-контрактов проекта; совместимость
проверяется фактическим рендером. Откат на уязвимую версию не требуется.

### Что делает Codex и что делает CLI

CLI не содержит скрытого вызова Codex или LLM. Команда `build` нового урока
останавливается на неподтверждённом творческом плане: художественную часть должен
выполнить **активный Codex по AGENTS.md**, затем он же продолжает сборку. Вам
не требуется писать storyboard, код или тайминги самостоятельно.

Последовательность, которую выполняет Codex:

1. `prepare`: проверка видео/аудио, локальное распознавание, сопоставление текста.
2. Чтение всего урока, фактической речи и задания `creative-brief.md`.
3. Создание содержательного `creative-plan.json`: заголовки, схемы, примеры,
   компоновка, анимации и ссылки на произнесённые фразы.
4. `render --preview`: компиляция привязок и быстрый экспорт.
5. Просмотр PNG и исправление содержания/композиции, если нужно.
6. `render`: финальный MP4 и автоматические технические проверки.

Для уже подготовленного и проверенного плана достаточно одной технической команды:

```bash
npm run studio -- build lesson-01
```

### Команды

| Команда после `npm run studio --` | Назначение |
|---|---|
| `new lesson-02` | Создать папку, не затирая существующие материалы |
| `doctor` | Проверить FFmpeg, FFprobe, Whisper и наличие модели |
| `prepare lesson-02` | Распознать и сопоставить, сохранить анализ для Codex |
| `draft lesson-02` | Создать безопасный черновик, если плана ещё нет |
| `draft lesson-02 --force` | Явно заменить творческий план черновиком |
| `compile lesson-02` | Проверить план и перевести привязки в кадры |
| `validate lesson-02` | Проверить существующий storyboard |
| `render lesson-02 --preview` | Быстрый MP4, по умолчанию 960×540 |
| `render lesson-02` | Финальный MP4, по умолчанию 1920×1080 |
| `build lesson-02` | Подготовка + сборка подтверждённого плана |
| `preview lesson-02` | Открыть готовый preview/final MP4 в macOS |

`npm run dev` открывает Remotion Studio с приветственной композицией. Обычная работа
над уроками идёт через CLI/Codex; для быстрого контроля доступны MP4 и PNG.

### Настройка внешнего вида и экспорта

Редактируется один файл `config/studio.json`:

- `style`: фон, панели, основной/вторичный текст, два акцентных цвета, локальный шрифт,
  безопасный отступ в координатах 1920×1080.
- `export`: ширина, высота, FPS, CRF (меньше → выше качество), AAC bitrate.
- `preview`: масштаб и CRF быстрой сборки.
- `render.concurrency`: параллельные кадры, по умолчанию **2**; сцены идут последовательно.
- `transcription`: путь к локальной модели, язык (`auto`, `ru`, `en`), число потоков,
  путь к `whisper-cli`.
- `alignment.minConfidence`: минимальная доля сопоставленных слов блока; ниже неё
  графика заменяется камерой.

Макет проектируется в 1920×1080, затем равномерно масштабируется; другой формат
кадра получит поля. Для курса рекомендуется 16:9. Размеры должны быть чётными.
Используется системный Arial с кириллицей; внешние шрифты при рендере не загружаются.

Base — быстрая стартовая модель. Для сложного русского звука можно скачать
multilingual `ggml-small.bin` из официального репозитория whisper.cpp на Hugging Face
и изменить `transcription.model`; это увеличит расход памяти и время анализа.
Модель/язык участвуют в ключе кэша. Автоматического скачивания модели при обработке нет.

### Повторная обработка и исправление сцены

Попросите Codex, например: «В lesson-01 замени сцену scene-4 понятной схемой и
пересобери». Он изменит творческий план, скомпилирует и отрендерит урок. Сцены
с неизменными входами используются из кэша. Анализ речи сохраняется отдельно.

Для разработчика: `creative-plan.json` содержит `anchor: {blockId, quote, occurrence}`.
Тайминги вычисляются автоматически по словам `analysis.json`. `events` привязывают
появление элемента/подсветку строки к отдельной фразе. Скомпилированный storyboard
хранит все кадры и повторно воспроизводит творческое решение.

План должен иметь `creative.status: "reviewed"` и действительный `inputKey`.
Эта отметка означает, что Codex действительно прочитал урок и проверил содержание;
она не является автоматическим доказательством художественного качества.

После изменения видео или текста выполните `prepare`: старый план **не применяется
молча**. Codex проверяет новый анализ и обновляет план. Изменение цвета не запускает
Whisper заново. Изменение FPS требует повторной компиляции плана и привязок.

После сбоя повторите ту же команду. Завершённые сцены сохраняются; незавершённая
сцена рендерится заново. Запись итогового `final.mp4` происходит только после проверки.
Одновременно для одного урока работает одна команда. После аварийного завершения
может остаться `.cache/<lesson>/lock`: проверьте PID в файле и удалите lock только
если процесс завершился. Другие уроки имеют независимые данные и блокировки.

### Визуальная библиотека

IntroScene, TalkingHeadScene, SplitScreenScene, CodeExplanationScene,
AnimatedTextScene, DiagramScene, StepByStepScene, ComparisonScene,
ImageShowcaseScene, TipScene, SummaryScene, OutroScene и DemoScene.

Компоновки: полная камера, окно слева, окно справа, разделённый экран и полная
графика. Камера использует `object-fit: contain`, графика занимает другую область.
Таким способом сохраняется весь исходный кадр, включая лицо. Положение лица
автоматически не определяется. Если лицо уже обрезано в исходнике, восстановить его нельзя.

Живые демонстрации: сборка из блоков, смена цвета, движение текста. Это честно
подписанные иллюстрации. Для нового содержания Codex может добавлять новые
типизированные сцены в библиотеку, используя общие токены. Код маркируется
проверенным только после исполнения/компиляции подходящим инструментом.

### Проверки и их границы

Перед экспортом проверяются дорожки, длительность, порядок и полное покрытие сцен,
ссылки на медиа, содержимое сцен и anchors. Текст автоматически уменьшается до
читаемого минимума; переполнение на минимуме останавливает рендер. Во время сборки
создаются контрольные PNG всех сцен.

После экспорта проверяются H.264/AAC, разрешение, FPS, точное число кадров,
длительность и декодирование **всего** MP4. Исходный AAC копируется без обработки:
декодированный звук сравнивается по SHA-256. Для другого исходного кодека выполняется
только AAC encode и корреляционная проверка PCM по всей записи.

Whisper даёт **приблизительные** метки слов. Доля совпавшего текста не равна точности
тайминга. Ненадёжные блоки остаются камерой; отсутствующие событийные фразы отмечаются
в отчёте. Система не заявляет, что автоматически доказала совпадение графики с
каждым произнесённым словом. Codex проверяет результат; окончательный просмотр остаётся
частью производственного процесса.

Вход: один `video.mp4` с одной читаемой видеодорожкой и mono/stereo аудио. Необычный
сдвиг начал дорожек >50 мс или аудио короче видео отклоняется с диагностикой.
Для очень длинных материалов aligner ограничен 50 млн пар слов, чтобы не исчерпать
память. Предварительная нарезка дублей и реставрация звука не входят в назначение.

### Проверка установки и тестовые материалы

```bash
npm run check             # TypeScript + unit/integration tests
npm run test:e2e          # локальная речь → настоящий Whisper → семь сцен → 1080p MP4
npm run test:e2e -- --preview
npx tsx scripts/check-scenes.ts   # контрольные кадры всех 13 типов, в том числе 6 шагов
npx tsx scripts/check-russian.ts  # русская синтетическая речь Milena → настоящий Whisper
```

Тест использует только синтетическую речь macOS Samantha и FFmpeg testsrc2.
Это **не запись вашего лица** и не шаблон будущих уроков. Тестовая речь создаётся
исключительно для проверки; голос пользователя никогда не заменяется TTS.
Результаты: `output/smoke-test/`. Повтор e2e проверяет повторное использование кэша.
Фактические результаты последнего запуска — `docs/verification-latest.md`.

### Структура

```text
input/<lesson>/         video.mp4, script.txt, assets/
output/<lesson>/        final.mp4, thumbnail.png, report.md, JSON, checkpoints/
src/core/              схемы, пути, контрольные суммы, процессы
src/transcription/     whisper.cpp и монотонное сопоставление
src/pipeline/          анализ, storyboard, проверки, отчёты
src/remotion/          типизированные сцены и дизайн-система
src/rendering/         локальные медиа, кэш сцен, рендер и экспорт
scripts/               установка и сквозная проверка
config/studio.json     общие настройки курса
models/                локальные Whisper GGML-модели
.cache/                результаты ASR, bundle и немые сцены
.agents/skills/         официальные Remotion Agent Skills
tests/                 проверки контрактов, alignment, storyboard, кэша
AGENTS.md              постоянные инструкции для Codex
```

`input`, `output`, `models`, `.cache` остаются на вашем компьютере. Медиа и модели
исключены из Git. Удаление `.cache` безопасно, но потребует повторного анализа/рендера.
Сохраняйте исходники и `creative-plan.json` вместе с готовыми уроками.

Официальные источники: [Remotion](https://www.remotion.dev/docs),
[Agent Skills](https://www.remotion.dev/docs/ai/skills),
[whisper.cpp](https://github.com/ggml-org/whisper.cpp).
Условия использования Remotion для команд зависят от его лицензии; проект сам
не подключает подписки и не делает платных вызовов.

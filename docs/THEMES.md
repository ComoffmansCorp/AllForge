# Темы AllForge

В редакторе нажмите **⌘K**, отпустите, затем нажмите **⌘T**. Введите часть названия и пройдите по списку стрелками вверх и вниз. Предпросмотр сразу меняет цвета окна. **Enter** сохраняет выбор, **Esc** возвращает предыдущую тему. Эту же команду можно найти через **⇧⌘P** по словам **Color Theme**.

На чистом профиле выбрана **Dark Graphite**. Существующее значение `workbench.colorTheme` в настройках пользователя или проекта имеет приоритет. Если включено следование системной теме, проверьте также `workbench.preferredDarkColorTheme` и `workbench.preferredLightColorTheme`.

Снимки палитр ниже показывают интерфейс предыдущей версии.

## Как выбрать

| Точное имя в списке | Что видно в редакторе | Происхождение |
|---|---|---|
| Dark Graphite | Нейтральный графит, бирюзовый акцент и мягкие серые панели | Исходная тема AllForge |
| AllForge Darcula | Тёмно-серый фон, оранжевые ключевые слова и жёлтые функции | По мотивам [JetBrains Darcula](https://www.jetbrains.com/help/idea/user-interface-themes.html) |
| AllForge Islands Light | Светло-серые панели, синие ключевые слова и фиолетовые типы | По мотивам [JetBrains Islands](https://www.jetbrains.com/help/idea/user-interface-themes.html) |
| AllForge One Dark | Сине-серый фон, фиолетовые ключевые слова, голубые функции | По мотивам [Atom One Dark](https://github.com/atom/one-dark-syntax) |
| AllForge Nord | Холодные оттенки синего и зелёного | По мотивам [Nord](https://www.nordtheme.com/docs/colors-and-palettes) |
| AllForge Gruvbox | Тёплый серый фон, золотистые и оливковые акценты | По мотивам [Gruvbox для Vim](https://github.com/morhetz/gruvbox) |
| AllForge GitHub Light | Белый фон, красные ключевые слова, фиолетовые функции | По мотивам [GitHub Theme](https://github.com/primer/github-vscode-theme) |
| Monokai | Тёмный фон с ярким розовым и зелёным | Штатное расширение [Monokai](https://github.com/microsoft/vscode/tree/main/extensions/theme-monokai) из комплекта RSCode |
| Solarized Dark | Тёмная сине-зелёная основа | Штатная тёмная [Solarized](https://ethanschoonover.com/solarized/) из комплекта RSCode |
| Solarized Light | Тёплый кремовый фон | Штатная светлая [Solarized](https://ethanschoonover.com/solarized/) из комплекта RSCode |

Шесть вариантов с префиксом AllForge получили собственные цвета интерфейса и подсветки Go. Они сохраняют расположение панелей AllForge. Палитры исходных редакторов служили ориентирами. В общем списке доступны также стандартные темы редактора и темы установленных расширений.

## Поддержка

Исходная палитра и генератор находятся в `port/goforge/design.ts::theme`, дополнительные палитры в `port/goforge/presets.ts::presets`. Команда `bun port/goforge/design.ts` из корня проекта обновляет ресурсы. Флаг `--check` проверяет, совпадают ли они с результатом генерации. Для стандартных расширений список при упаковке задаёт `port/goforge/package-macos`.

Предпросмотр и отмену обрабатывает `app/src/workbench/themes.rs::color_theme_picker_event`. Страницы Database, Run Configurations и справки используют переменные активной темы. Иконки файлов имеют отдельные варианты для светлого фона. Сторонние расширения могут задавать собственные цвета.

Команда `bun test port/goforge/tests/themes.test.js` проверяет наличие иконок, тип каждой темы AllForge и контраст заданных пар текста и фона не ниже 4,5 к 1. Проверка охватывает основные состояния выбора, кнопки, текст редактора и правила подсветки. Другие встроенные темы и произвольные переопределения цветов пользователя этим тестом не охвачены.

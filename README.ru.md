<p align="center"><img src="docs/images/header.svg" width="100%" alt="GoForge — независимая IDE для Go на macOS"></p>

<p align="center"><a href="https://github.com/ComoffmansCorp/GoForge/releases/download/v0.3.0/GoForge-0.3.0-macos-arm64.dmg"><strong>Скачать для Apple silicon ↓</strong></a> &nbsp; · &nbsp; <a href="https://comoffmanscorp.github.io/ComoffmansCorp/goforge/">Обзор IDE</a> &nbsp; · &nbsp; <a href="https://github.com/ComoffmansCorp/GoForge/releases/tag/v0.3.0">Описание выпуска</a> &nbsp; · &nbsp; <a href="README.md">English</a></p>

Одна задача может затрагивать сразу три сервиса. В **GoForge** видно, в каком модуле поменялся код и какие строки стоит посмотреть. Перейдите к изменениям, запустите тесты в отдельном терминале и вернитесь к работающему сервису.

[![Изменения в трёх модулях](docs/images/live.png)](https://comoffmanscorp.github.io/ComoffmansCorp/goforge/)

## Установка

**v0.3.0** · macOS 13 и новее · Apple silicon · ручное обновление

1. Скачайте [DMG](https://github.com/ComoffmansCorp/GoForge/releases/download/v0.3.0/GoForge-0.3.0-macos-arm64.dmg) и [файл SHA-256](https://github.com/ComoffmansCorp/GoForge/releases/download/v0.3.0/GoForge-0.3.0-macos-arm64.dmg.sha256). В папке загрузки выполните `shasum -a 256 -c GoForge-0.3.0-macos-arm64.dmg.sha256`.
2. Откройте образ и перетащите GoForge в «Программы». У приложения локальная подпись ad hoc, нотариального заверения Apple пока нет. macOS может заблокировать первый запуск. Перед открытием ознакомьтесь с [рекомендациями Apple](https://support.apple.com/ru-ru/102445).
3. Установите [Go](https://go.dev/doc/install) и [gopls](https://go.dev/gopls/). Откройте доверенную папку с `go.mod`. В терминале IDE проверьте `go version` и `gopls version`.

## Попробуйте на своём проекте

| Задача | Сочетание | Что произойдёт |
|---|---|---|
| Найти код | Дважды Shift | Поиск по файлам, типам, символам и тексту с предпросмотром |
| Сменить проект | ⌘⌥P | Список закреплённых и недавних проектов |
| Переключиться между сервисами | ⌘⌥S, затем ⌘L для возврата | Восстановится позиция курсора или активный терминал |
| Запустить команду | ⌘⌥R | Новый терминал с выбранной конфигурацией |
| Увидеть внешние правки | ⌘⌥L | Группировка по Go-модулям, просмотр изменений и выбор дополнительных папок |
| Выбрать тему | ⌘K, затем ⌘T | Стрелки переключают палитры, Enter сохраняет выбор |

![Окно поиска с предпросмотром](docs/images/search.png)

Вкладка Agents собирает сессии, которые вы отметили вручную. История файлов не определяет автора правок. Терминалы сохраняются при переключениях в окне. После перезапуска процессы нужно запускать заново. В Database можно проверить подключение и посмотреть метаданные. Подключение к работающему MySQL и отладка через Delve ещё требуют проверки.

[Руководство](docs/REPORT.md) · [Темы](docs/THEMES.md) · [Планы](ROADMAP.md) · [Приватность](PRIVACY.md) · [Лицензии](NOTICE.txt)

# ServiceFlow AI

[![Tests](https://github.com/Nitro92/serviceflow-ai/actions/workflows/tests.yml/badge.svg)](https://github.com/Nitro92/serviceflow-ai/actions/workflows/tests.yml)

Telegram AI-администратор для автосервиса: принимает обращения клиентов, показывает услуги только из утверждённого каталога, создаёт заявки и уведомляет администратора.

> Статус: рабочее MVP-ядро. Интеграция с реальным Telegram-ботом и развёртывание Cloudflare выполняются на следующем этапе.

## Зачем проект нужен

Обычный чат-бот отвечает на вопросы, но не закрывает бизнес-процесс. ServiceFlow AI строится вокруг результата: обращение клиента должно превратиться в структурированную заявку со статусом и ответственным сотрудником.

## Первый рабочий этап

- защищённый Telegram webhook;
- справка и каталог услуг;
- создание заявки командой `/request`;
- сохранение клиентов и заявок в Cloudflare D1;
- уведомление администратора;
- защита от повторной обработки Telegram update;
- демонстрационный каталог из девяти услуг;
- 14 автоматических тестов.

## Пример

```text
/request Hyundai Equus тянет вправо и появился стук
```

Клиент получает номер заявки, а администратор — отдельную карточку с описанием и Telegram ID клиента.

## Архитектура

```mermaid
flowchart LR
    C["Клиент"] --> TG["Telegram"]
    TG --> W["Cloudflare Worker"]
    W --> D1["Cloudflare D1"]
    W --> A["Администратор"]
```

## Структура

```text
src/index.js          HTTP-маршруты и проверка webhook
src/app.js            Сценарии Telegram
src/domain.js         Чистая бизнес-логика и форматирование
src/repository.js     Запросы к Cloudflare D1
src/telegram.js       Telegram Bot API
migrations/           Схема и демонстрационный каталог
test/                 Автоматические тесты
```

## Локальный запуск

```bash
npm install
npx wrangler d1 create serviceflow-ai
```

В production привязка D1 с именем `DB` настраивается в Cloudflare Dashboard. Реальный `database_id` не хранится в публичном репозитории.

```bash
npm run db:migrate:local
npm run dev
```

Проверка:

```bash
npm run ci
```

## Секреты

```bash
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put WEBHOOK_SECRET
npx wrangler secret put ADMIN_CHAT_ID
```

Секреты не должны храниться в GitHub.

## План развития

1. Диалог создания заявки обычным языком.
2. Приём контакта и данных автомобиля.
3. Кнопки администратора и статусы.
4. Выбор свободного времени.
5. Голосовые сообщения.
6. Напоминания о визите.
7. Публичное демо и веб-панель.
8. Google Calendar или CRM.

## Честные ограничения

Текущий этап — ядро MVP, а не готовая система для реального автосервиса. Пока нет многосотрудничной панели, юридического согласия на обработку персональных данных, мониторинга и интеграции с CRM.

## Автор

Вячеслав Соломатин — AI и автоматизация.

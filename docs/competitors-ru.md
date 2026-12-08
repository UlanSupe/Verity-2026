# Конкуренты Verity на Codegeist 2026: разбор и план победы

Дата: 2026-12-08. Дедлайн подачи: **22 декабря 2026, 12:00 PT** (23 декабря, 02:00 по GMT+6). Осталось 14 дней.

## 1. Правила игры

**Критерии судей.** При равенстве баллов выше тот, кто сильнее по более раннему критерию.
1. **Technological Implementation.** Приложение по-настоящему работает при проверке, а не держится на одном захардкоженном сценарии.
2. **Design.** Цельный продукт, а не proof of concept.
3. **Potential Impact.** Конкретная проблема конкретной аудитории, и демо доказывает, что приложение её решает.
4. **Innovation/Idea.** Насколько концепция нова и чем отличается от существующих.
5. **Presentation.** Видео показывает сценарий от начала до конца; понятно, кому это нужно и зачем.

**Призы.**
- Три трека: Software Teams (наш), Business Teams, Specialized Industries. Всего $120K и 33 призовых места.
- Бонусы, в каждом 6 мест по $1 500: Best Agents (Rovo), Best MCP, Best Teamwork Graph, Best Marketplace.
- Первый этап судейства идёт по принципу pass/fail: подходит ли проект под тему.

**Масштаб поля.** По запросу «codegeist 2026» на GitHub ~600 репозиториев, участников на Devpost 8 668.

**Перегретые темы:**
- **Release readiness / ship gate:** ShipGate, ShipCheck, ReleaseGate, ShipGuard, ShipScope, Greenlight, Preflight… больше 40 репозиториев. Это красный океан.
- **Decision memory / decision drift:** Precedent ×2, Decision Radar, Decisio, DecisionDNA, Decision Debt, Decision Trail ×2, Decision Keeper, Decision Guard, Living Canon, SpecFence, Accord. Около 15.
- **Bus factor / handover:** Understudy, Keystone, Bus Factor, Standby, Relay ×2, Baton, Context Radar. Около 8.

**Наша ниша: достоверность документации как слой доверия для агентов.** Здесь всего 3–4 проекта: The Page Is Lying, Receipts, Golden Set и частично Accord. Это хорошая позиция, но первые два сильные.

## 2. Отсеяно из твоего списка (не наш трек и не наш кейс)

| Репозиторий | Почему отсеян |
|---|---|
| cocvn157/aerocert, minesafe, batchshield, portcustoms | Specialized Industries (авиация, шахты, фарма, порт) |
| Weoxx62/TraceGate, khalifdarma/auditgate | Specialized Industries (регуляторная трассируемость, FinTech-комплаенс) |
| thedhruvhegde/triagetakeover | Specialized (ADAS-автопилоты), «not yet installable» |
| ccfdfvapour/tracebench | Исследовательские и ML-команды, проверка экспериментов; не наш кейс |
| Tann18/brandproof | Business Teams (бренд и юр-комплаенс креативов) |
| vgangwal/marginguard, whhhh1500 (ApprovalPilot) | Business Teams (маржа, согласования JSM) |
| cocvn157/dealdesk, procureshield, renewalguard, clauseguard | Business Teams (сделки, закупки, договоры) |
| mythicwarchief/DealBridge, RealPratham21 | Шаблон Forge «Hello World» |
| kiriloman/codegeist-2026 | Пустой репозиторий |
| Tradoooo/codegeist-2026 | Только сайт с концепциями на французском, кода нет |
| jozzy001mail/shipsignal | Заготовка (scaffold) |
| shaikhabdul2015-max (AegisGate) | Без манифеста, одни лозунги |

**Общая черта cocvn157/\*.** У каждого репозитория 1 коммит, все сделаны по одному шаблону, с перегрузом модных слов («Deterministic…», «Dual-Quorum Ledger», «SHA-256 Seal»). Это фабрика заявок. Судьи такое видят сразу, шансы низкие.

## 3. Оставшиеся конкуренты

### 3.1. Прямые: тот же кейс (Confluence «врёт», доверие к контексту)

| Проект | Что делает | Сильное | Слабое против Verity |
|---|---|---|---|
| **The Page Is Lying** (himanshu748, 198 коммитов) | Сверяет утверждения ранбука с кодом в репозитории, цитирует file:line | Браузерное демо без аккаунта; ссылка на установку; проверка на 3 публичных репозиториях; файлы PROOF.md, CLAIMS, COMPETITIVE_NOTE; видео; Rovo, MCP и skill | Нужен проиндексированный репозиторий. Проверяет только код, не Jira и не людей. **В Rovo-чате не проверен** («native chat invocation is not verified»). Teamwork Graph не использует |
| **Receipts** (Android-Tipster) | Цифры на странице сверяются с внешними ссылками, ежедневная перепроверка, задача в Jira владельцу | Статусы Verified/Drifted/Source gone/Unverifiable; статус задачи Jira возвращается на утверждение; скрипт MCP-клиента; SKILL.md; видео | Только числа с внешними ссылками. Без Teamwork Graph, без конфликтов между страницами. В репозитории 2 коммита |
| **Golden Set** (DmitriyTopka, 81 коммит) | Правка статьи базы знаний ломает ответы поддержки (JSM) | **Доказательство цифрами через Rovo Agent Evaluations: 92% → 33% → 75%**; установку проверил другой участник; 138 тестов; одна установка на Jira и Confluence | Только JSM и поддержка, скорее трек Business. Без Teamwork Graph |
| **Accord** (ZNLong2203) | Решение на странице поменялось, а работа по нему уже Done | Production-деплой на 2 сайтах; локальное демо; what-if; Forge LLM с проверкой цитат | Обратная задача (работа отстала от страницы). Последний пуш 2 ноября. OAuth для MCP сломан |

### 3.2. Смежные в нашем треке: контекст и решения для агентов

| Проект | Суть | Чем опасен |
|---|---|---|
| **Precedent** (softkleenex) | Реестр решений из ADR; проверка задач и планов кодинг-агентов (STOP/REVIEW) | Видео 2:54; **замер precision 0.88 / recall 0.35 на отложенных наборах**; кнопка «Load sample decisions» в приложении; готовые сниппеты `.mcp.json` и `SKILL.md`; без LLM |
| **SpecFence** | Решения превращаются в правила, проверка кода агента: PASS/WARN/FAIL | 205 тестов и 19 eval-гейтов; ссылка на установку; CLAIMS.md с уровнями проверки; скрипт, гарантирующий отсутствие egress; Teamwork Graph |
| **ANTICIPATE** (522 коммита) | «Decision firewall»: последствия изменения до релиза | Самый большой объём работы в поле |
| **FlightDeck** | Решения и Teamwork Graph превращаются в «guardrails» и уходят в IDE через MCP | `graph:connector` (запись в Teamwork Graph); кнопка «Seed Demo Context». Но в репозитории 1 коммит |
| **ReadyBrief** | Готовые к работе тикеты для кодинг-агентов через MCP | Чистая архитектура, 123 теста, `claude mcp add` в README |
| **Understudy / Keystone / Bus Factor / Relay / Baton** | Кто знает работу, передача дел | Teamwork Graph; у Understudy CI и eval |
| **Gatekeeper, Bug Origin, Triage Coach, Jira Clarity, ShipLens, Atlas, contextguard-ai, Trace, Article25, RunbookPilot, ChaosGuard, DepGuard, ReleasePulse** | Триаж, баги, релизы, приватность | В основном перегретые темы. Разная глубина |

## 4. У кого выше всего шанс победить

Моя оценка по зрелости репозитория, доказательствам и видео. Код каждого я не запускал.

1. **The Page Is Lying.** Самая отполированная заявка в нашей нише и наш главный прямой соперник по Innovation.
2. **Precedent (softkleenex).** Ясная история, метрики и MCP для Claude Code. Сильный кандидат на Best MCP.
3. **Golden Set.** Лучшее доказательство влияния. Сильный кандидат на Best Agents, даже если подан в Business.
4. **ANTICIPATE.** Огромный объём работы.
5. **Understudy.** Teamwork Graph, CI, eval. Кандидат на Best Teamwork Graph.
6. **SpecFence** и **Accord**. Сильная инженерия и концепция, но у каждого есть дыры: у SpecFence свежий репозиторий, у Accord сломан OAuth.
7. Следом идут Gatekeeper, ReadyBrief, Bug Origin и Keystone.

Низкие шансы: фабрика cocvn157, заготовки, «hello world», и почти все из 40+ «ShipGate» из-за перенасыщения темы.

## 5. Наши козыри, которых нет ни у кого

1. **Ноль настройки.** Работает на любом Confluence с Jira. Не нужны репозиторий, внешние ссылки или JSM. Сверяет страницу с графом работы: статус задач, активность автора, свежие соседние страницы.
2. **Конфликты между страницами.** Две страницы утверждают разное, и Verity говорит, какая устарела. Так никто не делает.
3. **Rovo-агент проверен вживую.** 2026-12-08 на demo-сайте агент отвечает с Trust Score и сам предупреждает про устаревший ранбук. У The Page Is Lying вызов из чата не проверен.
4. **Слой доверия для любых агентов.** `get-trusted-context` даёт агенту только проверенное. Это ровно тема конкурса: «surfacing the right knowledge».

## 6. План, чтобы обойти каждого (по критериям)

### P0: до 18 декабря, без этого не выигрываем

| # | Что сделать | Кого обходим | Критерий или бонус |
|---|---|---|---|
| 1 | **Одна установка на Jira и Confluence**: `app.compatibility` (confluence: required, jira: optional), как у Golden Set и Precedent. Одна база и **один агент Verity** вместо двух в Rovo; межустановочный канал через свойство задачи Jira больше не нужен | всех: сейчас в Rovo два «Verity», судья запутается | Implementation, Design |
| 2 | **Кнопка «Load demo space» прямо в приложении**: страница админа создаёт PAYDEMO и задачи PAY на сайте судьи после подтверждения. Скрипт с токеном больше не нужен | Precedent, FlightDeck, Accord (у них это есть) | Implementation («when tested») |
| 3 | **Доказательство цифрами**: те же 12 вопросов задаём обычному Rovo и Rovo с Verity, через Rovo Agent Evaluations. Считаем долю ответов, где агент опирается на устаревшую страницу. Цель — таблица вида «Rovo без Verity: 7 из 12 ответов с устаревшими фактами. С Verity: 0». Цифры будут только после замера | Golden Set, Precedent | Impact, Presentation, Best Agents |
| 4 | **MCP вживую**: включить инструменты на demo-сайте, подключить Claude Code (`claude mcp add`), записать вызов `get-trusted-context`. Добавить `skills/verity/SKILL.md` и сниппет `.mcp.json` | Receipts, ReadyBrief, Precedent | Best MCP |
| 5 | **Комплект для судей**: `JUDGES.md` (10 минут, ожидаемые числа на каждом шаге), `CLAIMS.md` (что проверено вживую, а что нет), README на английском со скриншотами, PRIVACY.md | The Page Is Lying, SpecFence | Presentation, доверие |
| 6 | **Production-деплой, ссылка на установку, заявка в Marketplace.** Только по твоему отдельному «да» | почти никто не подаёт в Marketplace | Best Marketplace, установка для судей |

### P1: до 21 декабря, усиливает

| # | Что сделать | Зачем |
|---|---|---|
| 7 | Корпус с размеченными конфликтами, около 30 пар страниц, и метрики precision/recall в README | Отвечаем на «Measured» у Precedent |
| 8 | Статус задачи на исправление возвращается в Verity: задача закрыта, сигнал снят | Как у Receipts: замкнутый цикл |
| 9 | Вердикт для агентов USE / CAUTION / DON'T USE в `get-trusted-context` | Как STOP/REVIEW у Precedent, но для документации |
| 10 | Скрипт проверки отсутствия egress и бейдж «Runs on Atlassian» в README | Как у SpecFence |
| 11 | Браузерное демо без аккаунта (GitHub Pages) на тех же фикстурах | Как у The Page Is Lying и Accord |
| 12 | Запись в Teamwork Graph через `graph:connector` (трастовые оценки страниц как объекты графа) | Только FlightDeck заявляет запись. Сильно для Best Teamwork Graph |

### Видео (3 минуты): история против конкурентов

1. Агент уверенно отвечает по старому ранбуку: неправильный порт.
2. Verity показывает, почему страница врёт: эпик закрыт как Won't Do, автор ушёл, есть свежая страница с другим значением.
3. С Verity тот же Rovo отвечает правильно. Таблица из пункта 3.
4. Claude Code через MCP получает только проверенный контекст.
5. Нажимаем «Create Jira task». Задачу закрыли, и score вырос.

## Источники

- Правила и критерии: https://codegeist2026.devpost.com/rules
- Призы и треки: https://codegeist2026.devpost.com/
- Разобранные репозитории: из списка пользователя и из поиска GitHub по «codegeist 2026» на 2026-12-08.

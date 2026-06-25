# Project Hub v1.1 — Idea Incubation — дизайн-спека

- **Дата:** 2026-06-25
- **Статус:** дизайн одобрён, готов к плану реализации
- **Базируется на:** v1 (`docs/specs/2026-06-25-project-hub-design.md`)
- **Дом:** `~/Developer/hub/`

---

## 1. Цель и контекст

v1 склеил два разных по «весу» действия: дешёвую **парковку мысли** и осознанный **коммит сущности** в реестр (под `creation-gate`). Из-за этого мимолётную идею нельзя было инкубировать: любая внерамочная мысль предлагалась как project/research/deal с подтверждением.

v1.1 вводит **дорожку инкубации идей выше реестра**: идею можно дёшево припарковать, провести по ней несколько research-сессий, и лишь по решению — *промоутить* в реестровую сущность (под гейтом) или *отбросить* (дёшево). Плюс v1.1 делает захват **durable** (raw-capture-first) без роста токен-стоимости.

## 2. Объём

**v1.1 (эта спека):** стор идей `ideas/<slug>.md`; raw-capture-first durability + токен-эффективный разбор; дополнения `/inbox` (`#idea`, 4-й вариант классификации, park/promote/drop); CLI `hub capture` и `hub inbox --pending`; небольшой `lib/ideas.ts`.

**Отложено (YAGNI):** авто-запуск research-сессий из идеи (пока логируем вручную/через `/deep-research`); авто-связность идей через scope; мониторинг агентов (#3 из v1); конвейер артефактов (#4). Гейт `creation-gate` НЕ меняется.

## 3. Архитектура — что добавляется/меняется

```
~/Developer/hub/
  ideas/<slug>.md        # NEW: одна идея = один файл (гипотеза, вопрос-решение, журнал)
  inbox.archive.md       # NEW: разобранные строки inbox (держим inbox.md ограниченным)
  inbox.md               # CHANGED: write-ahead log; активная часть ≈ размер очереди
  lib/ideas.ts           # NEW: slugify + (де)сериализация/валидация frontmatter идеи
  bin/hub.ts             # CHANGED: + команды `capture` и `inbox --pending`
  .claude/skills/inbox/SKILL.md  # CHANGED: raw-first, #idea, 4-й вариант, park/promote/drop, archive
  CLAUDE.md              # CHANGED: упомянуть дорожку идей + raw-capture-first
```

`registry.md`, `relations.md`, `themes.md`, `notes/`, `creation-gate` — **без изменений**.

## 4. Модель данных идеи — `ideas/<slug>.md`

Минимальная структура (решение из обсуждения):

```markdown
---
slug: quic-newsletter
hypothesis: рассылка про внедрение QUIC в эквайринге может собрать аудиторию
decision: стоит ли вкладываться — проверить за 2-3 research-сессии
status: incubating        # incubating | promoted | dropped
themes: [#payments, #http3]
promoted_to:              # id реестровой сущности после промоушна (иначе пусто)
---

## Research log
- 2026-06-25 — <находка / вывод сессии>
```

- `slug` — kebab-case из `hypothesis` (генерит `lib/ideas.ts`; при коллизии — суффикс `-2`).
- Идея **не** имеет `scope`/`path`/`kind` — она вне реестра.
- Парковка дёшева и **вне `creation-gate`** (`ideas/` — не `registry.md`/`relations.md`).

## 5. Durability + токен-эффективность

**Raw-capture-first (приоритет — не потерять мысль).** Шаг 0 любого `/inbox`: дописать **полный сырой ввод дословно** (с таймстампом) в `inbox.md` ДО любого анализа/вопросов. Делает детерминированный `hub capture "<raw>"` (не LLM). Сбой терминала/сети/машины между захватом и разбором ничего не теряет — сырьё уже на диске.

**Токен-эффективность (два правила).**
1. **pending-only:** LLM никогда не читает весь `inbox.md`. Команда `hub inbox --pending` возвращает только неразобранные строки (без префикса `- [x] `). Токен-стоимость классификации ∝ числу pending, не истории.
2. **inbox.md ограничен:** после успешного разбора строка уже сохранена в `notes/<project>` или `ideas/<slug>.md` (её durable-копия), поэтому `- [x]`-строка переносится в `inbox.archive.md`. Активный `inbox.md` ≈ размер очереди.

Итог: логирование всего ввода **токен-нейтрально** — LLM и так читает классифицируемые захваты; мы лишь гарантируем, что он читает **только их** и что они **сохранены до** обработки. `inbox.archive.md` индексируется `gbrain import` (батч вне основного цикла).

## 6. Изменения CLI (`bin/hub.ts`)

Read-only-инвариант v1 **сужается**: CLI остаётся read-only для `registry.md`/`relations.md`, но получает запись в **незащищённый** `inbox.md`:

- `hub capture "<raw>"` — добавить строку `- [ ] <ISO-ts> <raw>` в `inbox.md`. Записывает ТОЛЬКО в `inbox.md` (никогда в registry/relations — гейт и инвариант сохранены). Печатает `{ok:true, line}`.
- `hub inbox --pending` — напечатать `{pending: string[]}` — строки `inbox.md`, не начинающиеся с `- [x] ` (с исходным текстом и индексом строки для последующей пометки).
- (существующие `route`/`validate-registry`/`suggest` — без изменений.)

`ISO-ts` берётся из CLI-аргумента или `new Date().toISOString()` (CLI — обычный процесс; ограничение воркфлоу на `Date.now()` тут неприменимо).

## 7. Изменения `/inbox`

```
ШАГ 0 (durability): hub capture "<полный сырой ввод>"   # сначала персист, потом думать
РАЗБОР: брать строки из `hub inbox --pending`, по каждой:
  парс @path / #themes / #idea
    #idea присутствует            → ПАРК как идея (без вопроса)
    @path есть                    → маршрут как в v1
    нет @, нет явного попадания, нет #idea:
        сверка scope (как v1) → один/несколько → как v1
        вне рамок ИЛИ неоднозначно → СПРОСИТЬ: «это project / research / deal / idea?»
            idea     → ПАРК
            сущность → предложить создание (ПОД gate, как v1)
  ПАРК идеи: создать ideas/<slug>.md (status: incubating, hypothesis, decision, themes)
  обновить themes.md по #темам (идея тоже участвует в темах)
  пометить строку `- [x]` и перенести в inbox.archive.md
```

**Промоушн (ветка `/inbox`):** по решению «идея созрела» → создать реестровую сущность обычным путём v1 (token `.hub/pending.json` → запись строки в `registry.md` под `creation-gate`) + у идеи проставить `status: promoted`, `promoted_to: <id>`.

**Drop (ветка `/inbox`):** `status: dropped` (кладбище — храним для recall/`find_orphans`, не удаляем).

## 8. Жизненный цикл идеи

```
park (incubating, вне гейта)
  → research-сессии дописывают в ## Research log
  → решение:
       PROMOTE → реестровая сущность ПОД gate + idea.status=promoted, promoted_to=<id>
       DROP    → idea.status=dropped (graveyard)
```

## 9. recall

`ideas/` и `inbox.archive.md` импортируются в gbrain (`scripts/gbrain-import.sh` уже берёт весь `~/Developer/hub/`). `/recall` отвечает: «что в инкубации», «идеи по #payments», «что я отбросил» (через `find_orphans`/status-фильтр).

## 10. Критерии готовности (сценарии)

1. Любой `/inbox` сперва персистит сырьё: после `hub capture` строка видна в `inbox.md` ещё до классификации.
2. `hub inbox --pending` возвращает только строки без `- [x] ` (разобранные не попадают).
3. Ввод с `#idea` → создаётся `ideas/<slug>.md` (status incubating), вопрос «что это?» не задаётся.
4. Ввод без `@`, вне всех scope, без `#idea` → хаб спрашивает project/research/deal/**idea**; выбор «idea» → парк.
5. Промоушн идеи → строка в `registry.md` создаётся под `creation-gate` (с токеном), у идеи `status: promoted`, `promoted_to` заполнен.
6. Drop → `status: dropped`, файл остаётся (не удалён).
7. После разбора строка ушла в `inbox.archive.md`, `inbox.md` не растёт неограниченно.
8. `lib/ideas.ts`: slugify даёт kebab-case; коллизия слага → суффикс.

## 11. Риски и оговорки

- **Slug-коллизии** — `lib/ideas.ts` проверяет существование файла и добавляет суффикс.
- **`hub capture` — единственная запись CLI**; ревью обязано подтвердить, что она пишет ТОЛЬКО в `inbox.md` (не в registry/relations) — иначе обход гейта.
- **Архивация** не должна терять строки: перенос `- [x]` в `inbox.archive.md` атомарен (прочитать → дописать в архив → удалить из inbox), при сбое строка остаётся в `inbox.md` (повторный разбор идемпотентен).
- Идея вне реестра → у неё нет реестровых связей (`relations.md` линкует id сущностей). Связь идея→сущность хранится в `promoted_to`.

## 12. Открытые вопросы / non-goals

- Формат таймстампа в `inbox.md` и где его генерировать (CLI-аргумент vs `new Date()`) — зафиксировать в плане.
- Авто-research из идеи (интеграция `/deep-research`) — **non-goal v1.1** (логируем вручную).
- Авто-связность идей через scope — **non-goal v1.1** (#темы достаточно).

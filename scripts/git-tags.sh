#!/usr/bin/env bash
#
# git-tags.sh — перебирает все git-теги, для каждого делает checkout (detached HEAD),
# собирает и тестирует проект, складывая логи в отдельную папку.
#
# Использование:
#   ./scripts/git-tags.sh [опции] [--] [теги...]
#
# Опции:
#   -l, --log-dir DIR     Каталог для логов (по умолчанию: .git-tags-logs)
#   -i, --install CMD     Команда установки зависимостей (по умолчанию: "npm ci")
#                         Пустая строка "" отключает установку.
#   -b, --build CMD       Команда сборки (по умолчанию: "npm run build:prod")
#   -t, --test CMD        Команда тестов (по умолчанию: "npm run test:ci")
#       --skip-build      Не собирать
#       --skip-test       Не тестировать
#       --skip-install    Не устанавливать зависимости
#       --keep-going      Не останавливаться после первого упавшего тега (по умолчанию вкл.)
#       --fail-fast       Остановиться на первом упавшем теге
#       --pattern GLOB    Обрабатывать только теги, подходящие под GLOB (например 'v1.*')
#   -h, --help            Показать эту справку
#
# Примеры:
#   ./scripts/git-tags.sh
#   ./scripts/git-tags.sh --pattern 'v2.*' --skip-install
#   ./scripts/git-tags.sh v1.0.0 v1.1.0 --fail-fast
#
# Код возврата: 0 — все теги прошли успешно; 1 — были ошибки; 2 — ошибка окружения.

set -u
set -o pipefail

# ---------------------------------------------------------------------------
# Значения по умолчанию
# ---------------------------------------------------------------------------
LOG_DIR=".git-tags-logs"
INSTALL_CMD="npm ci"
BUILD_CMD="npm run build:prod"
TEST_CMD="npm run test:ci"
DO_INSTALL=1
DO_BUILD=1
DO_TEST=1
FAIL_FAST=0
TAG_PATTERN=""
EXPLICIT_TAGS=()

# ---------------------------------------------------------------------------
# Разбор аргументов
# ---------------------------------------------------------------------------
while [[ $# -gt 0 ]]; do
  case "$1" in
    -l|--log-dir)     LOG_DIR="${2:?нужен каталог}"; shift 2 ;;
    -i|--install)     INSTALL_CMD="${2-}"; shift 2 ;;
    -b|--build)       BUILD_CMD="${2-}"; shift 2 ;;
    -t|--test)        TEST_CMD="${2-}"; shift 2 ;;
    --skip-install)   DO_INSTALL=0; shift ;;
    --skip-build)     DO_BUILD=0; shift ;;
    --skip-test)      DO_TEST=0; shift ;;
    --keep-going)     FAIL_FAST=0; shift ;;
    --fail-fast)      FAIL_FAST=1; shift ;;
    --pattern)        TAG_PATTERN="${2:?нужен glob}"; shift 2 ;;
    -h|--help)
      sed -n '2,40p' "$0" | sed 's/^# \{0,1\}//'
      exit 0 ;;
    --)               shift; EXPLICIT_TAGS=("$@"); break ;;
    -*)               echo "Неизвестная опция: $1" >&2; exit 2 ;;
    *)                EXPLICIT_TAGS+=("$1"); shift ;;
  esac
done

# Пустая строка означает «отключить»
[[ -z "$INSTALL_CMD" ]] && DO_INSTALL=0
[[ -z "$BUILD_CMD" ]]   && DO_BUILD=0
[[ -z "$TEST_CMD" ]]    && DO_TEST=0

# ---------------------------------------------------------------------------
# Утилиты
# ---------------------------------------------------------------------------
log()  { printf '%s\n' "$*"; }
warn() { printf '\033[33m%s\033[0m\n' "$*" >&2; }
err()  { printf '\033[31m%s\033[0m\n' "$*" >&2; }
ok()   { printf '\033[32m%s\033[0m\n' "$*"; }

# Безопасное имя файла из тега
safe_name() { printf '%s' "$1" | tr '/\\:*?"<>| ' '_________'; }

# ---------------------------------------------------------------------------
# Проверки окружения
# ---------------------------------------------------------------------------
if ! git rev-parse --git-dir >/dev/null 2>&1; then
  err "Это не git-репозиторий: $(pwd)"
  exit 2
fi

ROOT_DIR="$(git rev-parse --show-toplevel)"
cd "$ROOT_DIR" || { err "Не удалось перейти в $ROOT_DIR"; exit 2; }

# Грязное дерево не позволит безопасно переключаться
if [[ -n "$(git status --porcelain)" ]]; then
  err "Рабочее дерево содержит незакоммиченные изменения. Закоммитьте/спрячьте их (git stash) перед запуском."
  exit 2
fi

# Запоминаем исходное состояние, чтобы вернуться после обхода
ORIG_REF="$(git symbolic-ref --quiet --short HEAD 2>/dev/null || git rev-parse HEAD)"
ORIG_DESCR="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || true)"
[[ "$ORIG_DESCR" == "HEAD" ]] && ORIG_DESCR="detached@$(git rev-parse --short HEAD)"

restore_ref() {
  log ""
  log "↩  Возврат к исходному состоянию: $ORIG_DESCR"
  if git symbolic-ref --quiet HEAD >/dev/null 2>&1; then
    # были на ветке
    git checkout --quiet "$ORIG_REF" || git checkout --quiet - || true
  else
    git checkout --quiet "$ORIG_REF" || true
  fi
}
trap restore_ref EXIT

# ---------------------------------------------------------------------------
# Сбор списка тегов
# ---------------------------------------------------------------------------
TAGS=()
if [[ ${#EXPLICIT_TAGS[@]} -gt 0 ]]; then
  for t in "${EXPLICIT_TAGS[@]}"; do
    if git rev-parse --verify --quiet "refs/tags/$t" >/dev/null; then
      TAGS+=("$t")
    else
      warn "Пропуск: тег '$t' не найден"
    fi
  done
else
  # Сортируем по дате создания (от старых к новым)
  while IFS= read -r t; do
    [[ -z "$t" ]] && continue
    if [[ -n "$TAG_PATTERN" ]]; then
      # shellcheck disable=SC2254
      case "$t" in
        $TAG_PATTERN) TAGS+=("$t") ;;
      esac
    else
      TAGS+=("$t")
    fi
  done < <(git for-each-ref --sort=creatordate --format='%(refname:short)' refs/tags)
fi

if [[ ${#TAGS[@]} -eq 0 ]]; then
  warn "Теги не найдены${TAG_PATTERN:+ (шаблон: $TAG_PATTERN)}."
  exit 0
fi

mkdir -p "$LOG_DIR"
SUMMARY_FILE="$LOG_DIR/summary.tsv"
: > "$SUMMARY_FILE"

log "════════════════════════════════════════════════════════════"
log " Обход git-тегов"
log " Репозиторий : $ROOT_DIR"
log " Тегов       : ${#TAGS[@]}"
log " Логи        : $LOG_DIR"
log " Установка   : $([[ $DO_INSTALL -eq 1 ]] && echo "$INSTALL_CMD" || echo 'отключена')"
log " Сборка      : $([[ $DO_BUILD -eq 1 ]] && echo "$BUILD_CMD" || echo 'отключена')"
log " Тесты       : $([[ $DO_TEST -eq 1 ]] && echo "$TEST_CMD" || echo 'отключена')"
log " Режим       : $([[ $FAIL_FAST -eq 1 ]] && echo 'fail-fast' || echo 'keep-going')"
log "════════════════════════════════════════════════════════════"

# ---------------------------------------------------------------------------
# Основной цикл
# ---------------------------------------------------------------------------
TOTAL=${#TAGS[@]}
IDX=0
FAILED=0
PASSED=0
declare -a FAILED_TAGS=()

for tag in "${TAGS[@]}"; do
  IDX=$((IDX + 1))
  name="$(safe_name "$tag")"
  tag_log_dir="$LOG_DIR/$name"
  mkdir -p "$tag_log_dir"
  combined="$tag_log_dir/run.log"
  : > "$combined"

  printf '\n\033[36m[%d/%d] Тег %s\033[0m\n' "$IDX" "$TOTAL" "$tag" | tee -a "$combined"
  START_TS=$(date +%s)

  # 1) checkout (detached HEAD)
  log "  → git checkout --detach $tag" | tee -a "$combined"
  if ! git checkout --quiet --detach "refs/tags/$tag" >>"$combined" 2>&1; then
    err "  ✗ Не удалось переключиться на $tag"
    printf '%s\t%s\t%s\t%s\n' "$tag" "checkout-failed" "-" "$tag_log_dir" >> "$SUMMARY_FILE"
    FAILED=$((FAILED + 1)); FAILED_TAGS+=("$tag")
    [[ $FAIL_FAST -eq 1 ]] && break
    continue
  fi

  TAG_SHA="$(git rev-parse --short HEAD)"
  log "  → HEAD @ $TAG_SHA" | tee -a "$combined"

  step_failed=0
  failed_step=""

  # 2) установка зависимостей
  if [[ $DO_INSTALL -eq 1 ]]; then
    log "  → установка зависимостей: $INSTALL_CMD" | tee -a "$combined"
    if ! ( eval "$INSTALL_CMD" ) >>"$combined" 2>&1; then
      # npm ci может падать на старых lock-файлах — пробуем npm install
      if [[ "$INSTALL_CMD" == "npm ci" ]]; then
        warn "    npm ci не удался, пробуем npm install --no-audit --no-fund" | tee -a "$combined"
        if ! ( npm install --no-audit --no-fund ) >>"$combined" 2>&1; then
          step_failed=1; failed_step="install"
        fi
      else
        step_failed=1; failed_step="install"
      fi
    fi
  fi

  # 3) сборка
  if [[ $step_failed -eq 0 && $DO_BUILD -eq 1 ]]; then
    log "  → сборка: $BUILD_CMD" | tee -a "$combined"
    if ! ( eval "$BUILD_CMD" ) >>"$combined" 2>&1; then
      step_failed=1; failed_step="build"
    fi
  fi

  # 4) тесты
  if [[ $step_failed -eq 0 && $DO_TEST -eq 1 ]]; then
    log "  → тесты: $TEST_CMD" | tee -a "$combined"
    if ! ( eval "$TEST_CMD" ) >>"$combined" 2>&1; then
      step_failed=1; failed_step="test"
    fi
  fi

  END_TS=$(date +%s)
  DURATION=$((END_TS - START_TS))

  if [[ $step_failed -eq 0 ]]; then
    ok "  ✓ $tag — OK (${DURATION}s)" | tee -a "$combined"
    printf '%s\t%s\t%s\t%s\n' "$tag" "ok" "$DURATION" "$tag_log_dir" >> "$SUMMARY_FILE"
    PASSED=$((PASSED + 1))
  else
    err "  ✗ $tag — FAILED на шаге '$failed_step' (${DURATION}s). Лог: $combined"
    printf '%s\t%s\t%s\t%s\n' "$tag" "failed:$failed_step" "$DURATION" "$tag_log_dir" >> "$SUMMARY_FILE"
    FAILED=$((FAILED + 1)); FAILED_TAGS+=("$tag")
    if [[ $FAIL_FAST -eq 1 ]]; then
      warn "Остановка (--fail-fast) на теге $tag"
      break
    fi
  fi
done

# ---------------------------------------------------------------------------
# Итоги
# ---------------------------------------------------------------------------
log ""
log "════════════════════════════════════════════════════════════"
log " Итоги обхода"
log "   Всего тегов : $TOTAL"
log "   Успешно     : $PASSED"
log "   С ошибками  : $FAILED"
log "   Логи        : $LOG_DIR"
log "   Сводка      : $SUMMARY_FILE"
if [[ $FAILED -gt 0 ]]; then
  log "   Упавшие теги: ${FAILED_TAGS[*]}"
fi
log "════════════════════════════════════════════════════════════"

# Сводная таблица
if [[ -s "$SUMMARY_FILE" ]]; then
  log ""
  printf '%-24s %-20s %s\n' "TAG" "STATUS" "DURATION(s)"
  while IFS=$'\t' read -r t status dur _dir; do
    printf '%-24s %-20s %s\n' "$t" "$status" "$dur"
  done < "$SUMMARY_FILE"
fi

[[ $FAILED -eq 0 ]] && exit 0 || exit 1

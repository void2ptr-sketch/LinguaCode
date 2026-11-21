#!/usr/bin/env python3
"""Генерация SQL INSERT для app_data из public/data/ JSON.

Поддерживаемые источники:
- CourseBundle v4 (``formatVersion: 4``, ID-less nested tree);
- nested seed (``{ id, programs: [{ lessons: [{ scenarios: [{ cards }] }] }] }``);
- flat seed (``{ courses, lessons }`` + отдельные ``scenarios``/``cards``).

ID из файла не используются как PK: ``s2id()`` выдаёт новые последовательные
BIGINT, а FK (``course_id``/``program_id``/``lesson_id``/``scenario_id``)
строятся по этому маппингу.
"""

import json
import os
from datetime import datetime, timezone

ROOT = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    'public',
    'data',
)
DATA_DIR = os.path.abspath(os.environ.get('LINGUACODE_DATA_DIR', ROOT))

# Language pair ID mapping из БД (Liquibase)
LP_IDS = {
    'ru-en': 39, 'ru-zh': 40, 'ru-ja': 41, 'ru-ko': 42, 'ru-es': 43,
    'ru-perl': 44, 'ru-cplus': 45, 'ru-java': 46, 'ru-haskell': 47,
    'en-ru': 48, 'en-zh': 49, 'en-ja': 50, 'en-ko': 51, 'en-es': 52,
    'zh-ru': 53, 'zh-en': 54, 'zh-ja': 55, 'zh-ko': 56, 'zh-es': 57,
    'ja-ru': 58, 'ja-en': 59, 'ja-zh': 60, 'ja-ko': 61, 'ja-es': 62,
    'ko-ru': 63, 'ko-en': 64, 'ko-zh': 65, 'ko-ja': 66, 'ko-es': 67,
    'es-ru': 68, 'es-en': 69, 'es-zh': 70, 'es-ja': 71, 'es-ko': 72,
    'perl-ru': 73, 'cplus-ru': 74, 'java-ru': 75, 'haskell-ru': 76,
}

CODE_MAP = {'cpp': 'cplus'}

id_counter = 0
id_cache = {}


def s2id(value):
    """Выдаёт новый BIGINT для строкового ключа (идемпотентно)."""
    global id_counter
    key = str(value)
    if key not in id_cache:
        id_counter += 1
        id_cache[key] = id_counter
    return id_cache[key]


def sb(n):
    return str(n) if n is not None else 'NULL'


def ss(s):
    if s is None:
        return 'NULL'
    return "'" + str(s).replace("'", "''") + "'"


def sj(value):
    if value is None:
        return 'NULL'
    return "'" + json.dumps(value, ensure_ascii=False).replace("'", "''") + "'::jsonb"


def lp_id(known, learning):
    if not known or not learning:
        return None
    k = CODE_MAP.get(known, known)
    l = CODE_MAP.get(learning, learning)
    return LP_IDS.get(f'{k}-{l}')


def normalize_language_pair(value):
    if not isinstance(value, dict):
        return None
    return {
        'known': value.get('known', value.get('source')),
        'learning': value.get('learning', value.get('target')),
    }


# ─── Deterministic v4 seed IDs ─────────────────────────────────────────────


def id_part(value, fallback):
    import re

    normalized = re.sub(r'[^A-Za-z0-9._~-]+', '-', str(value or '').strip())
    normalized = normalized.strip('-')
    return normalized if normalized else fallback


def short_hash(value):
    h = 2166136261
    for ch in str(value or ''):
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    # base36
    digits = '0123456789abcdefghijklmnopqrstuvwxyz'
    if h == 0:
        return '0'
    out = ''
    while h > 0:
        out = digits[h % 36] + out
        h //= 36
    return out


def v4_base_key(data):
    course = data.get('course') or {}
    fallback = f"bundle-{short_hash(data.get('exportedAt', ''))}"
    return id_part(course.get('slug') or course.get('naturalKey') or fallback, fallback)


def v4_ref_id(base, ref):
    return f'{base}-{id_part(ref, "node")}'


def node_ref(node, fallback):
    ref = node.get('ref') if isinstance(node, dict) else None
    return ref if isinstance(ref, str) and ref else fallback


def sanitize_criteria(value):
    source = value if isinstance(value, dict) else {}
    result = {}
    for key in ('query', 'knownLanguage', 'learningLanguage', 'difficulty',
                'kinds', 'tags', 'published'):
        if key in source:
            result[key] = source[key]
    return result


def build_v4_card_source(source, card_ids, context):
    source = source if isinstance(source, dict) else {}
    mode = source.get('mode')

    if mode == 'criteria':
        result = {
            'mode': 'criteria',
            'criteria': {**sanitize_criteria(source.get('criteria')), **context},
        }
        for key in ('limit', 'sort', 'seed'):
            if key in source:
                result[key] = source[key]
        return result

    if mode == 'snapshot':
        result = {
            'mode': 'snapshot',
            'cardIds': card_ids,
            'criteria': {**sanitize_criteria(source.get('criteria')), **context},
            'frozenAt': source.get('frozenAt'),
        }
        if 'limit' in source:
            result['limit'] = source['limit']
        return result

    return {'mode': 'fixed', 'cardIds': card_ids}


def build_v4_card(node, card_id, parents):
    node = node if isinstance(node, dict) else {}
    card = {
        key: value
        for key, value in node.items()
        if key not in ('ref', 'naturalKey', 'placeholder', 'order', 'meta')
    }
    card['id'] = card_id
    card.update(parents)
    meta = dict(node.get('meta') or {})
    if 'pinyin' not in meta:
        meta['pinyin'] = None
    if 'tones' not in meta:
        meta['tones'] = None
    card['meta'] = meta
    return card


def flatten_v4_bundle(data):
    base = v4_base_key(data)
    ref_to_id = {}
    course_node = data.get('course') or {}
    language_pair = normalize_language_pair(course_node.get('languagePair'))

    course = {
        'id': base,
        'title': course_node.get('title', ''),
        'description': course_node.get('description', ''),
        'languagePair': language_pair,
        'published': course_node.get('published', True),
        'order': course_node.get('order', 0),
        'programIds': [],
    }

    programs, lessons, scenarios, cards = [], [], [], []
    program_entries, lesson_entries = [], []

    for pi, program_node in enumerate(course_node.get('programs') or []):
        program_ref = node_ref(program_node, f'p{pi}')
        program_id = v4_ref_id(base, program_ref)
        ref_to_id[program_ref] = program_id

        program = {
            'id': program_id,
            'title': program_node.get('title', ''),
            'description': program_node.get('description', ''),
            'courseId': base,
            'order': pi,
            'published': program_node.get('published', True),
            'lessonIds': [],
            'prerequisiteProgramIds': [],
        }
        programs.append(program)
        program_entries.append((program_node, program))

        for li, lesson_node in enumerate(program_node.get('lessons') or []):
            lesson_ref = node_ref(lesson_node, f'{program_ref}/l{li}')
            lesson_id = v4_ref_id(base, lesson_ref)
            ref_to_id[lesson_ref] = lesson_id

            lesson = {
                'id': lesson_id,
                'title': lesson_node.get('title', ''),
                'description': lesson_node.get('description', ''),
                'programId': program_id,
                'courseId': base,
                'order': li,
                'published': lesson_node.get('published', True),
                'scenarioIds': [],
                'prerequisiteLessonIds': [],
                'languagePair': language_pair,
            }
            lessons.append(lesson)
            lesson_entries.append((lesson_node, lesson))
            program['lessonIds'].append(lesson_id)

            for si, scenario_node in enumerate(lesson_node.get('scenarios') or []):
                scenario_ref = node_ref(scenario_node, f'{lesson_ref}/s{si}')
                scenario_id = v4_ref_id(base, scenario_ref)
                ref_to_id[scenario_ref] = scenario_id

                card_ids = []
                for ci, card_node in enumerate(scenario_node.get('cards') or []):
                    card_ref = node_ref(card_node, f'{scenario_ref}/c{ci}')
                    card_id = v4_ref_id(base, card_ref)
                    ref_to_id[card_ref] = card_id
                    cards.append(build_v4_card(card_node, card_id, {
                        'courseId': base,
                        'programId': program_id,
                        'lessonId': lesson_id,
                        'scenarioId': scenario_id,
                    }))
                    card_ids.append(card_id)

                context = {
                    'courseId': base,
                    'programId': program_id,
                    'lessonId': lesson_id,
                    'scenarioId': scenario_id,
                }
                scenarios.append({
                    'id': scenario_id,
                    'title': scenario_node.get('title', ''),
                    'description': scenario_node.get('description', ''),
                    'lessonId': lesson_id,
                    'programId': program_id,
                    'courseId': base,
                    'order': si,
                    'published': scenario_node.get('published', True),
                    'languagePair': language_pair,
                    'cardSource': build_v4_card_source(
                        scenario_node.get('cardSource'), card_ids, context
                    ),
                })
                lesson['scenarioIds'].append(scenario_id)

    # Detached cards (card-root под criteria-сценарием).
    detached = data.get('detachedCards') or []
    if detached:
        scope_path = (data.get('scope') or {}).get('path') or []
        scenario_entry = next(
            (entry for entry in reversed(scope_path) if entry.get('kind') == 'scenario'),
            None,
        )
        scenario_ref = scenario_entry.get('ref') if scenario_entry else None
        scenario_id = ref_to_id.get(scenario_ref) if scenario_ref else None
        scenario = next((item for item in scenarios if item['id'] == scenario_id), None)

        if scenario:
            for di, card_node in enumerate(detached):
                card_ref = node_ref(card_node, f'{scenario_ref}/d{di}')
                card_id = v4_ref_id(base, card_ref)
                ref_to_id[card_ref] = card_id
                cards.append(build_v4_card(card_node, card_id, {
                    'courseId': scenario['courseId'],
                    'programId': scenario['programId'],
                    'lessonId': scenario['lessonId'],
                    'scenarioId': scenario['id'],
                }))

    # Проход 2: prerequisites по ref.
    for node, program in program_entries:
        program['prerequisiteProgramIds'] = [
            ref_to_id[ref]
            for ref in (node.get('prerequisiteRefs') or [])
            if ref in ref_to_id
        ]
    for node, lesson in lesson_entries:
        lesson['prerequisiteLessonIds'] = [
            ref_to_id[ref]
            for ref in (node.get('prerequisiteRefs') or [])
            if ref in ref_to_id
        ]

    course['programIds'] = [program['id'] for program in programs]

    return {
        'courses': [course],
        'programs': programs,
        'lessons': lessons,
        'scenarios': scenarios,
        'cards': cards,
    }


def flatten_nested_seed(data):
    course = {
        'id': data.get('id'),
        'title': data.get('title', ''),
        'description': data.get('description', ''),
        'languagePair': normalize_language_pair(data.get('languagePair')),
        'published': data.get('published', True),
        'order': data.get('order', 0),
        'programIds': [],
    }

    programs, lessons, scenarios, cards = [], [], [], []

    for pi, program_node in enumerate(data.get('programs') or []):
        program_id = program_node.get('id') or f"{course['id']}-program-{pi}"
        program = {
            'id': program_id,
            'title': program_node.get('title', f"{course['title']} — Программа"),
            'description': program_node.get('description', ''),
            'courseId': course['id'],
            'order': program_node.get('order', pi),
            'published': program_node.get('published', True),
            'lessonIds': [],
            'prerequisiteProgramIds': program_node.get('prerequisiteProgramIds') or [],
        }
        programs.append(program)
        course['programIds'].append(program_id)

        for li, lesson_node in enumerate(program_node.get('lessons') or []):
            lesson_id = lesson_node.get('id') or f'{program_id}-lesson-{li}'
            lesson = {
                'id': lesson_id,
                'title': lesson_node.get('title', ''),
                'description': lesson_node.get('description', ''),
                'programId': program_id,
                'courseId': course['id'],
                'order': lesson_node.get('order', li),
                'published': lesson_node.get('published', True),
                'scenarioIds': [],
                'prerequisiteLessonIds': lesson_node.get('prerequisiteLessonIds') or [],
                'languagePair': (
                    normalize_language_pair(lesson_node.get('languagePair'))
                    or course['languagePair']
                ),
            }
            lessons.append(lesson)
            program['lessonIds'].append(lesson_id)

            for si, scenario_node in enumerate(lesson_node.get('scenarios') or []):
                scenario_id = scenario_node.get('id') or f'{lesson_id}-scenario-{si}'
                scenario_cards = []
                for ci, card_node in enumerate(scenario_node.get('cards') or []):
                    card = dict(card_node)
                    card.setdefault('id', f'{scenario_id}-card-{ci}')
                    card['courseId'] = course['id']
                    card['programId'] = program_id
                    card['lessonId'] = lesson_id
                    card['scenarioId'] = scenario_id
                    scenario_cards.append(card)
                cards.extend(scenario_cards)

                card_source = scenario_node.get('cardSource')
                if not isinstance(card_source, dict):
                    card_source = {
                        'mode': 'fixed',
                        'cardIds': [card['id'] for card in scenario_cards],
                    }

                scenarios.append({
                    'id': scenario_id,
                    'title': scenario_node.get('title', ''),
                    'description': scenario_node.get('description', ''),
                    'lessonId': lesson_id,
                    'programId': program_id,
                    'courseId': course['id'],
                    'order': scenario_node.get('order', si),
                    'published': scenario_node.get('published', True),
                    'languagePair': (
                        normalize_language_pair(scenario_node.get('languagePair'))
                        or course['languagePair']
                    ),
                    'cardSource': card_source,
                })
                lesson['scenarioIds'].append(scenario_id)

    return {
        'courses': [course],
        'programs': programs,
        'lessons': lessons,
        'scenarios': scenarios,
        'cards': cards,
    }


def flatten_v2_bundle(data):
    course_node = data.get('course') or {}
    language_pair = normalize_language_pair(course_node.get('languagePair'))

    course = {
        'id': course_node.get('id'),
        'title': course_node.get('title', ''),
        'description': course_node.get('description', ''),
        'languagePair': language_pair,
        'published': course_node.get('published', True),
        'order': course_node.get('order', 0),
        'programIds': [],
    }

    programs, lessons, scenarios, cards = [], [], [], []

    for pi, program_bundle in enumerate(data.get('programs') or []):
        program_node = program_bundle.get('program') or {}
        program_id = program_node.get('id') or f"{course['id']}-program-{pi}"
        programs.append({
            'id': program_id,
            'title': program_node.get('title', ''),
            'description': program_node.get('description', ''),
            'courseId': course['id'],
            'order': program_bundle.get('order', pi),
            'published': program_node.get('published', True),
            'lessonIds': [],
            'prerequisiteProgramIds': program_node.get('prerequisiteProgramIds') or [],
        })
        course['programIds'].append(program_id)

        for li, lesson_bundle in enumerate(program_bundle.get('lessons') or []):
            lesson_node = lesson_bundle.get('lesson') or {}
            lesson_id = lesson_node.get('id') or f'{program_id}-lesson-{li}'
            lessons.append({
                'id': lesson_id,
                'title': lesson_node.get('title', ''),
                'description': lesson_node.get('description', ''),
                'programId': program_id,
                'courseId': course['id'],
                'order': lesson_bundle.get('order', li),
                'published': lesson_node.get('published', True),
                'scenarioIds': [],
                'prerequisiteLessonIds': lesson_node.get('prerequisiteLessonIds') or [],
                'languagePair': (
                    normalize_language_pair(lesson_node.get('languagePair'))
                    or language_pair
                ),
            })

            for si, scenario_bundle in enumerate(lesson_bundle.get('scenarios') or []):
                scenario_node = scenario_bundle.get('scenario') or {}
                scenario_id = scenario_node.get('id') or f'{lesson_id}-scenario-{si}'
                scenario_cards = []
                for ci, card_bundle in enumerate(scenario_bundle.get('cards') or []):
                    card_node = card_bundle.get('card') or {}
                    card = dict(card_node)
                    card['meta'] = {
                        **(card_node.get('meta') or {}),
                        **(card_bundle.get('meta') or {}),
                    }
                    card['id'] = card_node.get('id') or f'{scenario_id}-card-{ci}'
                    card['courseId'] = course['id']
                    card['programId'] = program_id
                    card['lessonId'] = lesson_id
                    card['scenarioId'] = scenario_id
                    scenario_cards.append(card)
                cards.extend(scenario_cards)

                card_source = scenario_node.get('cardSource')
                if not isinstance(card_source, dict):
                    card_source = {
                        'mode': 'fixed',
                        'cardIds': [card['id'] for card in scenario_cards],
                    }

                scenarios.append({
                    'id': scenario_id,
                    'title': scenario_node.get('title', ''),
                    'description': scenario_node.get('description', ''),
                    'lessonId': lesson_id,
                    'programId': program_id,
                    'courseId': course['id'],
                    'order': scenario_bundle.get('order', si),
                    'published': scenario_node.get('published', True),
                    'languagePair': (
                        normalize_language_pair(scenario_node.get('languagePair'))
                        or language_pair
                    ),
                    'cardSource': card_source,
                })

    return {
        'courses': [course],
        'programs': programs,
        'lessons': lessons,
        'scenarios': scenarios,
        'cards': cards,
    }


def flatten_flat_seed(data):
    course_list = data.get('courses') or []
    lesson_list = data.get('lessons') or (data.get('course') or {}).get('lessons') or []

    courses, programs, lessons = [], [], []

    for course_node in course_list:
        course_id = course_node.get('id')
        course = dict(course_node)
        course['id'] = course_id
        course['languagePair'] = normalize_language_pair(course_node.get('languagePair'))
        course['programIds'] = []
        courses.append(course)

        program_ids = course_node.get('programIds') or [f'{course_id}-program']
        for index, program_id in enumerate(program_ids):
            programs.append({
                'id': program_id,
                'title': f"{course.get('title', course_id)} — Программа",
                'description': 'Автоматически созданная программа',
                'courseId': course_id,
                'order': index,
                'published': True,
                'lessonIds': [],
                'prerequisiteProgramIds': [],
            })
            course['programIds'].append(program_id)

        for index, lesson_node in enumerate(lesson_list):
            if lesson_node.get('courseId') and lesson_node.get('courseId') != course_id:
                continue
            program_id = (
                lesson_node.get('programId')
                or (course['programIds'][0] if course['programIds'] else f'{course_id}-program')
            )
            lesson = dict(lesson_node)
            lesson['courseId'] = course_id
            lesson['programId'] = program_id
            lesson.setdefault('order', index)
            lesson['languagePair'] = (
                normalize_language_pair(lesson_node.get('languagePair'))
                or course['languagePair']
            )
            lessons.append(lesson)

    return {
        'courses': courses,
        'programs': programs,
        'lessons': lessons,
        'scenarios': [],
        'cards': [],
    }


def parse_course_file(data):
    if data.get('formatVersion') == 4:
        return flatten_v4_bundle(data)
    programs = data.get('programs')
    if data.get('formatVersion') == 2 and isinstance(programs, list) and programs and programs[0].get('program'):
        return flatten_v2_bundle(data)
    if isinstance(data.get('courses'), list):
        return flatten_flat_seed(data)
    if data.get('id') and isinstance(data.get('programs'), list):
        return flatten_nested_seed(data)
    return {'courses': [], 'programs': [], 'lessons': [], 'scenarios': [], 'cards': []}


# ─── Сбор сущностей ────────────────────────────────────────────────────────


def read_json(relative_path):
    clean = relative_path.lstrip('/')
    with open(os.path.join(DATA_DIR, clean), encoding='utf-8') as handle:
        return json.load(handle)


def collect_entities(manifest):
    entities = {'courses': [], 'programs': [], 'lessons': [], 'scenarios': [], 'cards': []}
    seen = set()

    def add(kind, entity):
        if not isinstance(entity, dict) or entity.get('id') is None:
            return
        key = f"{kind}:{entity['id']}"
        if key in seen:
            return
        seen.add(key)
        entities[kind].append(entity)

    for file in manifest.get('courseFiles', []):
        try:
            data = read_json(file)
        except Exception:
            continue
        parsed = parse_course_file(data)
        for kind in ('courses', 'programs', 'lessons', 'scenarios', 'cards'):
            for entity in parsed[kind]:
                add(kind, entity)

    for file in manifest.get('scenarioFiles', []):
        try:
            data = read_json(file)
        except Exception:
            continue
        for scenario in data.get('scenarios') or []:
            add('scenarios', scenario)

    for file in manifest.get('cardFiles', []):
        try:
            data = read_json(file)
        except Exception:
            continue
        for card in data.get('cards') or []:
            add('cards', card)

    return entities


# ─── Трансформация в SQL-значения ──────────────────────────────────────────

CARD_SYSTEM_FIELDS = {
    'id', 'kind', 'title', 'meta', 'courseId', 'programId', 'lessonId', 'scenarioId',
    'ref', 'naturalKey', 'placeholder', 'order',
}

DIFFICULTY_MAP = {
    'beginner': 'BEGINNER',
    'intermediate': 'INTERMEDIATE',
    'advanced': 'ADVANCED',
}


def map_card_source(source):
    if not isinstance(source, dict):
        return None
    mapped = dict(source)

    if isinstance(mapped.get('cardIds'), list):
        mapped['cardIds'] = [s2id(card_id) for card_id in mapped['cardIds']]

    criteria = mapped.get('criteria')
    if isinstance(criteria, dict):
        criteria = dict(criteria)
        for key in ('courseId', 'programId', 'lessonId', 'scenarioId'):
            if criteria.get(key) is not None:
                criteria[key] = s2id(criteria[key])
        mapped['criteria'] = criteria

    return mapped


def transform_card(card):
    meta = card.get('meta') if isinstance(card.get('meta'), dict) else {}
    data_obj = {
        key: value for key, value in card.items() if key not in CARD_SYSTEM_FIELDS
    }
    kind = str(card.get('kind', 'select')).upper().replace('-', '_')
    difficulty = DIFFICULTY_MAP.get(meta.get('difficulty'))

    return {
        'id': s2id(card['id']),
        'kind': kind,
        'title': card.get('title', ''),
        'dataJson': data_obj,
        'tags': meta.get('tags') or [],
        'difficulty': difficulty,
        'languagePairId': lp_id(meta.get('knownLanguage'), meta.get('learningLanguage')),
        'courseId': s2id(card['courseId']) if card.get('courseId') else None,
        'programId': s2id(card['programId']) if card.get('programId') else None,
        'lessonId': s2id(card['lessonId']) if card.get('lessonId') else None,
        'scenarioId': s2id(card['scenarioId']) if card.get('scenarioId') else None,
    }


def transform_scenario(scenario):
    language_pair = normalize_language_pair(scenario.get('languagePair')) or {}
    return {
        'id': s2id(scenario['id']),
        'title': scenario.get('title', ''),
        'description': scenario.get('description', ''),
        'cardSource': map_card_source(scenario.get('cardSource')),
        'published': scenario.get('published', True),
        'languagePairId': lp_id(language_pair.get('known'), language_pair.get('learning')),
        'courseId': s2id(scenario['courseId']) if scenario.get('courseId') else None,
        'programId': s2id(scenario['programId']) if scenario.get('programId') else None,
        'lessonId': s2id(scenario['lessonId']) if scenario.get('lessonId') else None,
    }


def transform_course(course):
    language_pair = normalize_language_pair(course.get('languagePair')) or {}
    return {
        'id': s2id(course['id']),
        'title': course.get('title', ''),
        'description': course.get('description', ''),
        'published': course.get('published', True),
        'languagePairId': lp_id(language_pair.get('known'), language_pair.get('learning')),
    }


def transform_program(program):
    return {
        'id': s2id(program['id']),
        'title': program.get('title', ''),
        'description': program.get('description', ''),
        'courseId': s2id(program['courseId']),
        'order': program.get('order', 0),
        'published': program.get('published', True),
    }


def transform_lesson(lesson):
    prereqs = lesson.get('prerequisiteLessonIds') or []
    if isinstance(prereqs, str):
        prereqs = [prereqs]
    language_pair = normalize_language_pair(lesson.get('languagePair')) or {}
    return {
        'id': s2id(lesson['id']),
        'programId': s2id(lesson['programId']),
        'courseId': s2id(lesson['courseId']),
        'title': lesson.get('title', ''),
        'description': lesson.get('description', ''),
        'prerequisiteLessonIds': [s2id(item) for item in prereqs],
        'order': lesson.get('order', 0),
        'languagePairId': lp_id(language_pair.get('known'), language_pair.get('learning')),
    }


def main():
    manifest = read_json('content-manifest.json')
    entities = collect_entities(manifest)

    # Pre-scan: parent-first, чтобы FK и prerequisites были разрешены.
    for course in entities['courses']:
        s2id(course['id'])
    for program in entities['programs']:
        s2id(program['id'])
    for lesson in entities['lessons']:
        s2id(lesson['id'])
    for scenario in entities['scenarios']:
        s2id(scenario['id'])
    for card in entities['cards']:
        s2id(card['id'])

    print('-- LinguaCode: Data Import (app_data schema)')
    print(f'-- Generated: {datetime.now(timezone.utc).isoformat()}')
    print()

    print('-- ── 1. SYSTEM USER ──')
    print("""INSERT INTO app_data.users (id, display_name, email, password_hash, preferences, created_at, updated_at)
VALUES (1, 'System', 'system@linguacode.local',
  '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '{}'::jsonb, NOW(), NOW())
ON CONFLICT (id) DO UPDATE SET password_hash = EXCLUDED.password_hash;
""")

    print('-- ── 2. CLEAR EXISTING DATA ──')
    print('TRUNCATE app_data.cards, app_data.scenarios, app_data.lessons, app_data.programs, app_data.courses RESTART IDENTITY CASCADE;')
    print()

    print('-- ── 3. IMPORT COURSES ──')
    for course in entities['courses']:
        t = transform_course(course)
        print('INSERT INTO app_data.courses (id, title, course_description, author_id, language_pair_id, published, created_at, updated_at)')
        print(f'VALUES ({t["id"]}, {ss(t["title"])}, {ss(t["description"])}, 1, {sb(t["languagePairId"])}, {t["published"]}, NOW(), NOW());')
    print()

    print('-- ── 4. IMPORT PROGRAMS ──')
    for program in entities['programs']:
        t = transform_program(program)
        print('INSERT INTO app_data.programs (id, title, course_id, author_id, published, program_description, program_order, created_at, updated_at)')
        print(f'VALUES ({t["id"]}, {ss(t["title"])}, {t["courseId"]}, 1, {t["published"]}, {ss(t["description"])}, {t["order"]}, NOW(), NOW());')
    print()

    print('-- ── 5. IMPORT LESSONS ──')
    for lesson in entities['lessons']:
        t = transform_lesson(lesson)
        prereq_json = json.dumps(t['prerequisiteLessonIds'])
        print('INSERT INTO app_data.lessons (id, program_id, title, lesson_description, prerequisite_lesson_ids, lesson_order, language_pair_id, course_id, created_at, updated_at)')
        print(f'VALUES ({t["id"]}, {t["programId"]}, {ss(t["title"])}, {ss(t["description"])}, \'{prereq_json}\'::jsonb, {t["order"]}, {sb(t["languagePairId"])}, {t["courseId"]}, NOW(), NOW());')
    print()

    print('-- ── 6. IMPORT SCENARIOS ──')
    for scenario in entities['scenarios']:
        t = transform_scenario(scenario)
        print('INSERT INTO app_data.scenarios (id, title, scenario_description, author_id, card_source, published, language_pair_id, course_id, program_id, lesson_id, created_at, updated_at)')
        print(f'VALUES ({t["id"]}, {ss(t["title"])}, {ss(t["description"])}, 1, {sj(t["cardSource"])}, {t["published"]}, {sb(t["languagePairId"])}, {sb(t["courseId"])}, {sb(t["programId"])}, {sb(t["lessonId"])}, NOW(), NOW());')
    print()

    print('-- ── 7. IMPORT CARDS ──')
    for card in entities['cards']:
        t = transform_card(card)
        print('INSERT INTO app_data.cards (id, kind, title, data_json, tags, difficulty, language_pair_id, course_id, program_id, lesson_id, scenario_id, created_at, updated_at)')
        print(f'VALUES ({t["id"]}, {ss(t["kind"])}, {ss(t["title"])}, {sj(t["dataJson"])}, {sj(t["tags"])}, {ss(t["difficulty"])}, {sb(t["languagePairId"])}, {sb(t["courseId"])}, {sb(t["programId"])}, {sb(t["lessonId"])}, {sb(t["scenarioId"])}, NOW(), NOW());')
    print()

    print('-- Import complete')
    print(f'-- Total IDs assigned: {id_counter}')


if __name__ == '__main__':
    main()

import type {
  HanziAudioDto,
  HanziComponentDto,
  HanziEntryDto,
  HanziLevelDto,
  HanziLexemeDto,
  HanziLicenseSource,
  HanziRelationDto,
  HanziSenseDto,
  HanziSenseExampleDto,
  HanziVariantDto,
} from '../../../entities/chinese/model';

/** Контекст, из которого пользователь пришёл в статью. */
export type DictionaryArticleOrigin =
  | 'search-glyph'
  | 'search-pinyin'
  | 'search-definition'
  | 'radical'
  | 'component-link'
  | 'phrase-token'
  | 'history';

/** Контекст статьи (влияет на порядок карточек). */
export type DictionaryArticleContext = {
  origin: DictionaryArticleOrigin;
  query?: string;
};

/** Динамическая карточка статьи. */
export type DictionaryCard =
  | { kind: 'meanings'; senses: HanziSenseDto[] }
  | { kind: 'frequency'; rank: number }
  | { kind: 'examples'; examples: HanziSenseExampleDto[] }
  | { kind: 'composition'; components: HanziComponentDto[] }
  | { kind: 'glyph'; entry: HanziEntryDto }
  | { kind: 'variants'; variants: HanziVariantDto[] }
  | { kind: 'relations'; relations: HanziRelationDto[] }
  | { kind: 'levels'; levels: HanziLevelDto[] }
  | { kind: 'audio'; audio: HanziAudioDto[] }
  | { kind: 'license'; sources: HanziLicenseSource[] }
  | { kind: 'history'; visitedAt: string };

/** Субъект статьи. */
export type DictionarySubject =
  { kind: 'glyph'; entry: HanziEntryDto } | { kind: 'lexeme'; lexeme: HanziLexemeDto };

/** Вкладки статьи (Pleco-парадигма). */
export type DictionaryArticleTab = 'dict' | 'stroke' | 'chars' | 'sents';

/** Состояние загрузки статьи. */
export type DictionaryArticleStatus = 'idle' | 'loading' | 'ready' | 'not-found' | 'error';

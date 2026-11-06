export const DOCUMENTATION_SECTIONS = [
  'title-page',
  'table-of-contents',
  'abstract',
  'introduction',
  'problem-statement',
  'objectives',
  'system-overview',
  'technology-stack',
  'architecture',
  'project-structure',
  'data-structures',
  'algorithms',
  'classes',
  'functions',
  'modules',
  'implementation-details',
  'complexity-analysis',
  'ui-screenshots',
  'testing',
  'results',
  'limitations',
  'future-improvements',
  'conclusion',
  'references',
] as const;

export const ALLOWED_ARCHIVE_EXTENSIONS = ['.zip'] as const;

export const ALLOWED_IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'] as const;

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

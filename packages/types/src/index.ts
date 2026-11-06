export type ProjectSource = 'zip' | 'github';

export type AnalysisStatus = 'pending' | 'scanning' | 'analyzing' | 'complete' | 'error';

export type ExportFormat = 'pdf' | 'html';

export type DocumentationSectionType =
  | 'title-page'
  | 'table-of-contents'
  | 'abstract'
  | 'introduction'
  | 'problem-statement'
  | 'objectives'
  | 'system-overview'
  | 'technology-stack'
  | 'architecture'
  | 'project-structure'
  | 'data-structures'
  | 'algorithms'
  | 'classes'
  | 'functions'
  | 'modules'
  | 'implementation-details'
  | 'complexity-analysis'
  | 'ui-screenshots'
  | 'testing'
  | 'results'
  | 'limitations'
  | 'future-improvements'
  | 'conclusion'
  | 'references';

export interface ProjectFile {
  path: string;
  name: string;
  extension: string;
  size: number;
  content?: string;
}

export interface ProjectDirectory {
  path: string;
  name: string;
  children: Array<ProjectFile | ProjectDirectory>;
}

export interface ProjectStructure {
  root: ProjectDirectory;
  files: ProjectFile[];
  directories: ProjectDirectory[];
}

export interface ProjectDependency {
  name: string;
  version: string;
  type: 'production' | 'development';
}

export interface SourceSymbol {
  name: string;
  kind: 'class' | 'function' | 'interface' | 'type' | 'variable' | 'constant' | 'enum';
  filePath: string;
  lineStart?: number;
  lineEnd?: number;
  signature?: string;
  documentation?: string;
}

export interface ProjectSession {
  id: string;
  name: string;
  source: ProjectSource;
  status: AnalysisStatus;
  createdAt: string;
  updatedAt: string;
  structure?: ProjectStructure;
}

export interface DocumentationSection {
  id: string;
  type: DocumentationSectionType;
  title: string;
  content: string;
  order: number;
  imagePlaceholders?: ImagePlaceholder[];
}

export interface ImagePlaceholder {
  id: string;
  description: string;
  uploadedImageUrl?: string;
  status: 'placeholder' | 'uploaded';
}

export interface Documentation {
  id: string;
  projectId: string;
  title: string;
  sections: DocumentationSection[];
  createdAt: string;
  updatedAt: string;
}

export interface ExportResult {
  id: string;
  documentationId: string;
  format: ExportFormat;
  filePath: string;
  createdAt: string;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

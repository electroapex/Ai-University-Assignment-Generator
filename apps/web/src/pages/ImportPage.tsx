import { ProjectImport } from '../features/project-import';

export function ImportPage() {
  return (
    <div className="page-import">
      <div className="container">
        <div className="page-header">
          <div>
            <h1>Import Project</h1>
            <p className="page-subtitle">
              Upload a project ZIP file or import from a GitHub repository to get started.
            </p>
          </div>
        </div>
        <ProjectImport />
      </div>
    </div>
  );
}

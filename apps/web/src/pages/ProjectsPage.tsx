import { Card, Button, EmptyState } from '../components';

export function ProjectsPage() {
  return (
    <div className="page-projects">
      <div className="container">
        <div className="page-header">
          <div>
            <h1>Projects</h1>
            <p className="page-subtitle">Manage your imported projects and their documentation.</p>
          </div>
          <Button variant="primary">Import New Project</Button>
        </div>

        <Card>
          <EmptyState
            title="No projects found"
            description="Import a project ZIP file or connect a GitHub repository to start generating documentation."
          >
            <div style={{ marginTop: '16px' }}>
              <Button variant="secondary">Browse Documentation</Button>
            </div>
          </EmptyState>
        </Card>
      </div>
    </div>
  );
}

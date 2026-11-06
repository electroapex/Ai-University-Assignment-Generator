import { useNavigate } from 'react-router-dom';
import { Card, Button, EmptyState } from '../components';

export function HomePage() {
  const navigate = useNavigate();

  return (
    <div className="page-home">
      <section className="hero-section">
        <div className="container">
          <h1>Project Documentation Generator</h1>
          <p className="hero-subtitle">
            Transform any software project into professional, structured documentation using AI-powered analysis.
          </p>
          <div className="hero-actions">
            <Button variant="primary" size="lg" onClick={() => navigate('/import')}>
              Import Project
            </Button>
            <Button variant="secondary" size="lg" onClick={() => navigate('/projects')}>
              View Projects
            </Button>
          </div>
        </div>
      </section>

      <section className="features-section">
        <div className="container">
          <div className="features-grid">
            <Card title="Smart Analysis">
              Automatically scan project structure, dependencies, and source code to understand how your project works.
            </Card>
            <Card title="AI-Powered Documentation">
              Generate comprehensive documentation with architecture explanations, algorithm analysis, and implementation details.
            </Card>
            <Card title="Professional Output">
              Export to beautifully formatted PDF or structured HTML with consistent typography and layout.
            </Card>
          </div>
        </div>
      </section>

      <section className="recent-section">
        <div className="container">
          <Card title="Recent Projects">
            <EmptyState
              title="No projects yet"
              description="Import your first project to get started with AI-powered documentation generation."
            >
              <div style={{ marginTop: '16px' }}>
                <Button variant="primary" onClick={() => navigate('/import')}>
                  Import Your First Project
                </Button>
              </div>
            </EmptyState>
          </Card>
        </div>
      </section>
    </div>
  );
}

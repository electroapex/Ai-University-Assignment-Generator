import { useParams, Navigate } from 'react-router-dom';
import { ProjectScan } from '../features/project-scan';

export function ScanPage() {
  const { projectId } = useParams<{ projectId: string }>();

  if (!projectId) {
    return <Navigate to="/projects" replace />;
  }

  return (
    <div className="page-scan">
      <ProjectScan projectId={projectId} projectName={projectId.slice(0, 8)} />
    </div>
  );
}

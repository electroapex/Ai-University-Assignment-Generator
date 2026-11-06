import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from '../layouts';
import { HomePage, ProjectsPage, ImportPage, ScanPage, NotFoundPage } from '../pages';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      {
        index: true,
        element: <HomePage />,
      },
      {
        path: 'projects',
        element: <ProjectsPage />,
      },
      {
        path: 'import',
        element: <ImportPage />,
      },
      {
        path: 'scan/:projectId',
        element: <ScanPage />,
      },
      {
        path: '*',
        element: <NotFoundPage />,
      },
    ],
  },
]);

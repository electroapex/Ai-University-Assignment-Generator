import { useEffect, useState } from 'react';
import { Home } from './pages/Home';
import { Progress } from './pages/Progress';
import { Workspace } from './pages/Workspace';

export function useRoute(): [string[], (to: string) => void] {
  const parse = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [route, setRoute] = useState<string[]>(parse());
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return [route, (to: string) => { window.location.hash = to; }];
}

export function App() {
  const [route, go] = useRoute();
  if (route[0] === 'job' && route[1]) return <Progress jobId={route[1]} go={go} />;
  if (route[0] === 'doc' && route[1]) return <Workspace docId={route[1]} go={go} />;
  return <Home go={go} />;
}

import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from './App';
import './index.css';

import { useAuth } from './stores/auth';

function SessionRoot() {
  const scope = useAuth(s => JSON.stringify([s.user?.id, s.user?.organizationId, s.user?.role]));
  const client = React.useMemo(() => new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 } },
  }), [scope]);
  React.useEffect(() => () => client.clear(), [client]);
  return <QueryClientProvider client={client}><App /></QueryClientProvider>;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SessionRoot />
  </React.StrictMode>,
);

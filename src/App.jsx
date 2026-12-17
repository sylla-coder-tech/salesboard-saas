import { Suspense } from 'react';
import { RouterProvider } from 'react-router-dom';
import { PageLoader } from './components/PageLoader';
import PWAUpdatePrompt from './components/PWAUpdatePrompt';
import { router } from './app/router';

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <RouterProvider router={router} />
      <PWAUpdatePrompt />
    </Suspense>
  );
}
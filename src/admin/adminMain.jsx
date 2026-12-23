import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import './admin.css';
import ErrorBoundary from '../components/ErrorBoundary.jsx';
import AdminApp from './AdminApp.jsx';

createRoot(document.getElementById('admin-root')).render(
  <StrictMode>
    <ErrorBoundary>
      <AdminApp />
    </ErrorBoundary>
  </StrictMode>
);

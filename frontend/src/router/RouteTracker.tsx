import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { LAST_PATH_KEY } from './constants';

/** Persists the current URL so refresh/login can restore it */
export default function RouteTracker() {
  const location = useLocation();
  useEffect(() => {
    if (location.pathname !== '/login' && location.pathname !== '/') {
      localStorage.setItem(LAST_PATH_KEY, location.pathname + location.search);
    }
  }, [location]);
  return null;
}

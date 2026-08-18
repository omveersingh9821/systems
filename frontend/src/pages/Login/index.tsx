import { GoogleLogin } from '@react-oauth/google';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function LoginPage() {
  const { login, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from =
    (location.state as { from?: Location })?.from?.pathname ||
    localStorage.getItem('app_last_path') ||
    '/';

  const handleLogin = async (credential: string) => {
    await login(credential);
    navigate(from, { replace: true });
  };

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <div className="w-full max-w-sm">
        {/* Logo / title */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-600 mb-5">
            <svg viewBox="0 0 24 24" fill="white" className="w-8 h-8">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="white" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-100">System Design Platform</h1>
          <p className="text-gray-500 text-sm mt-2">Sign in to access your files</p>
        </div>

        {/* Sign-in card */}
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8">
          <h2 className="text-base font-semibold text-gray-200 mb-6 text-center">
            Sign in to continue
          </h2>

          <div className="flex justify-center">
            {loading ? (
              <div className="h-10 flex items-center">
                <span className="text-sm text-gray-400">Signing in…</span>
              </div>
            ) : (
              <GoogleLogin
                onSuccess={(res) => {
                  if (res.credential) handleLogin(res.credential);
                }}
                onError={() => {
                  console.error('Google sign-in failed');
                }}
                theme="filled_black"
                shape="pill"
                size="large"
                text="signin_with"
              />
            )}
          </div>

          <p className="text-xs text-gray-600 text-center mt-6">
            Only authorized Google accounts can sign in.
          </p>
        </div>
      </div>
    </div>
  );
}

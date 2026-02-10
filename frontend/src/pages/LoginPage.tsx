import { useState } from 'react';
import { authApi } from '@frontend/lib/api';

interface LoginPageProps {
  onLoginSuccess: () => void;
  error?: string;
}

export function LoginPage({ onLoginSuccess, error: externalError }: LoginPageProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState(externalError || '');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;

    setIsLoading(true);
    setError('');

    try {
      const result = await authApi.login(password);

      if (!result.success) {
        setError(result.error || 'Login failed');
        return;
      }

      onLoginSuccess();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-black flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="bg-zinc-900 rounded-xl p-8 border border-zinc-800 shadow-2xl">
          <div className="text-center mb-10">
            <h1 className="text-3xl font-bold text-white mb-3 font-mono tracking-tight">Folo-Next</h1>
            <p className="text-zinc-500 text-sm font-mono uppercase tracking-wider">Access Restricted</p>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="mb-6">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password..."
                autoFocus
                className="w-full bg-black border border-zinc-700 rounded-lg px-4 py-3 text-white placeholder-zinc-600 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors font-mono text-sm text-center tracking-widest"
              />
            </div>

            {error && (
              <div className="mb-6 p-3 bg-red-900/20 border border-red-900/50 rounded-lg">
                <p className="text-red-400 text-xs text-center font-mono">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading || !password}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold uppercase tracking-widest py-3 rounded-lg transition-colors shadow-lg shadow-blue-900/20 text-sm"
            >
              {isLoading ? 'Verifying...' : 'Authenticate'}
            </button>
          </form>
        </div>

        <p className="text-center text-zinc-700 text-[10px] mt-8 font-mono uppercase tracking-wider">
          Folo-Next • Secure Access
        </p>
      </div>
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { LoginSchema, RegisterSchema } from '@musee/shared';
import { useAuth } from '../../../state/auth';
import { MenuShell } from './MenuShell';

type Tab = 'login' | 'register';

/**
 * Écran d'accueil obligatoire : connexion ou création de compte (pseudo, e-mail facultatif, mot de
 * passe). Le compte garde les scores du mini-jeu. Validation avec les schémas partagés, puis par l'API.
 */
export function AuthScreen({ checking }: { checking: boolean }) {
  const [tab, setTab] = useState<Tab>('login');
  const [form, setForm] = useState({
    login: '',
    pseudo: '',
    email: '',
    password: '',
    confirm: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = (k: keyof typeof form) => ({
    value: form[k],
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value })),
  });

  const switchTo = (t: Tab) => {
    setTab(t);
    setError('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const auth = useAuth.getState();
    const parsed =
      tab === 'login'
        ? LoginSchema.safeParse({ login: form.login, password: form.password })
        : RegisterSchema.safeParse({
            pseudo: form.pseudo,
            email: form.email.trim() || undefined,
            password: form.password,
          });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Formulaire incomplet');
    if (tab === 'register' && form.password !== form.confirm) return setError('Les deux mots de passe ne correspondent pas');
    setBusy(true);
    try {
      if (tab === 'login') await auth.login(parsed.data as { login: string; password: string });
      else await auth.register(parsed.data as { pseudo: string; email?: string; password: string });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connexion impossible');
    } finally {
      setBusy(false);
    }
  };

  return (
    <MenuShell variant="main" eyebrow="2006 — 2046" title="Musée des réussites de l’Humanité" footer={<p className="menu-credit">Nuit de l’Info 2026</p>}>
      <p className="menu-lead">Identifiez-vous pour entrer dans le musée : vos scores au mini-jeu de Tux sont gardés sur votre compte.</p>
      {checking ? (
        <p className="auth-wait">Vérification de la session…</p>
      ) : (
        <>
          <div className="auth-tabs" role="group" aria-label="Choix du formulaire">
            <button type="button" data-nav className={tab === 'login' ? 'active' : ''} aria-pressed={tab === 'login'} onClick={() => switchTo('login')}>
              Connexion
            </button>
            <button
              type="button"
              data-nav
              className={tab === 'register' ? 'active' : ''}
              aria-pressed={tab === 'register'}
              onClick={() => switchTo('register')}
            >
              Créer un compte
            </button>
          </div>
          <form className="auth-form" onSubmit={submit} noValidate aria-label={tab === 'login' ? 'Connexion' : 'Création de compte'}>
            {tab === 'login' ? (
              <label>
                <span>Pseudo ou e-mail</span>
                <input {...field('login')} autoComplete="username" autoFocus required />
              </label>
            ) : (
              <>
                <label>
                  <span>Pseudo</span>
                  <input {...field('pseudo')} autoComplete="username" autoFocus required minLength={3} maxLength={20} aria-describedby="pseudo-help" />
                  <small id="pseudo-help">3 à 20 caractères : lettres, chiffres, « _ », « . », « - ».</small>
                </label>
                <label>
                  <span>E-mail (facultatif)</span>
                  <input {...field('email')} type="email" autoComplete="email" />
                </label>
              </>
            )}
            <label>
              <span>Mot de passe</span>
              <input
                {...field('password')}
                type="password"
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                required
                aria-describedby={tab === 'register' ? 'password-help' : undefined}
              />
              {tab === 'register' && <small id="password-help">8 caractères minimum.</small>}
            </label>
            {tab === 'register' && (
              <label>
                <span>Confirmer le mot de passe</span>
                <input {...field('confirm')} type="password" autoComplete="new-password" required />
              </label>
            )}
            <p className="menu-error auth-error" role="alert">
              {error}
            </p>
            <button type="submit" data-nav className="menu-btn primary" disabled={busy}>
              {busy ? 'Un instant…' : tab === 'login' ? 'Se connecter' : 'Créer mon compte'}
            </button>
          </form>
        </>
      )}
    </MenuShell>
  );
}

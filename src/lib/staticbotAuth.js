import { base44 } from '../api/base44Client';
// Staticbot TanStack auth bridge v1. Uses the migrated app's existing Supabase client.
// Base44 factor secrets, challenges and remembered-device grants do not move to Supabase.
export function createAuthBridge(base44, config, browser = () => window) {
  const auth = base44.supabase.auth;
  const contexts = new WeakSet();

  class MfaError extends Error {
    constructor(message, status = 400, retryAfter = null) {
      super(message);
      this.status = status;
      this.retryAfter = retryAfter;
    }
    get mustSignInAgain() { return this.status === 401; }
  }

  const unwrap = async (operation) => {
    const { data, error } = await operation;
    if (error) throw new MfaError(error.message, error.status || 400);
    return data;
  };
  const returnPath = (value) => {
    try {
      const origin = browser().location.origin;
      const url = new URL(value || '/', origin);
      if (url.origin !== origin || /^\/(?:login(?:-code|-password)?|register|forgot-password|reset-password|mfa)\/*$/.test(url.pathname)) return '/';
      for (const key of ['access_token', 'clear_access_token', 'app_id', 'app_base_url', 'functions_version', 'from_url', 'returnTo']) {
        url.searchParams.delete(key);
      }
      const path = url.pathname + url.search;
      return path.startsWith('/') && !path.startsWith('//') && !path.includes('\\') ? path : '/';
    } catch { return '/'; }
  };
  const factors = async () => {
    const enrolled = (await unwrap(auth.mfa.listFactors())).all.filter((factor) => factor.status === 'verified');
    if (enrolled.some((factor) => !['totp', 'phone'].includes(factor.factor_type))) {
      throw new MfaError('This app supports authenticator and SMS factors. Review your other Supabase factors before signing in here.');
    }
    return enrolled;
  };
  const method = (factor) => factor.factor_type === 'phone' ? 'sms' : 'totp';
  const userSession = async () => {
    const data = await unwrap(auth.getSession());
    if (!data.session) throw new MfaError('Sign in again to continue.', 401);
    return data.session;
  };

  async function challenge(manage = false) {
    const session = await userSession();
    const enrolled = await factors();
    const level = await unwrap(auth.mfa.getAuthenticatorAssuranceLevel());
    if (!manage && !enrolled.length && level.nextLevel !== 'aal2') return { access_token: session.access_token };
    if (!manage && level.currentLevel === 'aal2') return { access_token: session.access_token };
    const context = { userId: session.user.id, manage };
    contexts.add(context);
    return {
      mfa_required: true, next_step: enrolled.length ? 'verify' : 'enroll',
      mfa_methods: [...new Set(enrolled.map(method))], mfa_session_token: context,
      phone_hint: enrolled.find((factor) => factor.factor_type === 'phone')?.phone?.replace(/.(?=.{4})/g, '•'),
    };
  }

  async function password(email, value, manage = false) {
    // Reuse the shim's moved-app password guidance and session persistence.
    await base44.auth.loginViaEmailPassword(email, value);
    try { return await challenge(manage); }
    catch (error) {
      // A successful password check followed by an unavailable MFA check is not a successful login.
      await auth.signOut({ scope: 'local' });
      throw error;
    }
  }

  function mfaSession(challengeResult) {
    const context = challengeResult?.mfa_session_token;
    let pendingTotp, pendingPhone, phoneChallenge, previousTotp, previousPhone, totpSetup;
    const check = async () => {
      if (!contexts.has(context) || (await userSession()).user.id !== context.userId) {
        throw new MfaError('Sign in again to continue.', 401);
      }
    };
    const factorFor = async (name) => {
      const factor = (await factors()).find((item) => method(item) === name);
      if (!factor) throw new MfaError('That authentication method is not enrolled.');
      return factor;
    };
    const start = async (factor) => unwrap(auth.mfa.challenge({ factorId: factor.id,
      ...(factor.factor_type === 'phone' ? { channel: 'sms' } : {}) }));
    const verify = async (factor, code, existingChallenge) => {
      await check();
      const started = existingChallenge || await start(factor);
      await unwrap(auth.mfa.verify({ factorId: factor.id, challengeId: started.id, code }));
      const level = await unwrap(auth.mfa.getAuthenticatorAssuranceLevel());
      if (level.currentLevel !== 'aal2') throw new MfaError('The second sign-in step was not completed.');
      const session = await userSession();
      return context.manage ? { mfa_management_token: true } : { access_token: session.access_token };
    };
    return {
      async verify(code, name) {
        const factor = await factorFor(name);
        return verify(factor, code, name === 'sms' ? phoneChallenge : null);
      },
      async sendSignInCode() {
        await check();
        phoneChallenge = await start(await factorFor('sms'));
        return { sent: true };
      },
      async setupAuthenticator() {
        await check();
        if (!pendingTotp) {
          totpSetup ||= (async () => {
            previousTotp = (await factors()).find((factor) => method(factor) === 'totp');
            return unwrap(auth.mfa.enroll({ factorType: 'totp' }));
          })();
          try { pendingTotp = await totpSetup; }
          catch (error) { totpSetup = undefined; throw error; }
        }
        const qr = pendingTotp.totp.qr_code;
        return { qr_code: qr.startsWith('<svg') ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qr) : qr,
          secret_formatted: pendingTotp.totp.secret.match(/.{1,4}/g).join(' ') };
      },
      async confirmAuthenticator(code) {
        if (!pendingTotp) throw new MfaError('Start authenticator setup again.');
        const result = await verify({ id: pendingTotp.id, factor_type: 'totp' }, code);
        if (previousTotp) await unwrap(auth.mfa.unenroll({ factorId: previousTotp.id }));
        pendingTotp = previousTotp = totpSetup = undefined;
        return result;
      },
      async sendPhoneCode(phone) {
        await check();
        if (!pendingPhone || pendingPhone.phone !== phone) {
          previousPhone = (await factors()).find((factor) => method(factor) === 'sms');
          pendingPhone = previousPhone?.phone === phone ? previousPhone
            : { ...await unwrap(auth.mfa.enroll({ factorType: 'phone', phone })), phone };
        }
        phoneChallenge = await start({ id: pendingPhone.id, factor_type: 'phone' });
        return { sent: true };
      },
      async confirmPhone(code) {
        if (!pendingPhone || !phoneChallenge) throw new MfaError('Start phone setup again.');
        const result = await verify({ id: pendingPhone.id, factor_type: 'phone' }, code, phoneChallenge);
        if (previousPhone && previousPhone.id !== pendingPhone.id) {
          await unwrap(auth.mfa.unenroll({ factorId: previousPhone.id }));
        }
        pendingPhone = previousPhone = phoneChallenge = undefined;
        return result;
      },
      async status() {
        await check();
        const enrolled = await factors();
        return { methods: [...new Set(enrolled.map(method))],
          phone_hint: enrolled.find((factor) => factor.factor_type === 'phone')?.phone?.replace(/.(?=.{4})/g, '•') };
      },
      async sendProofCode() {
        await check();
        phoneChallenge = await start(await factorFor('sms'));
        return { sent: true };
      },
      async removeMethod(name, code, proofMethod) {
        await check();
        const factor = await factorFor(name);
        await verify(await factorFor(proofMethod), code, proofMethod === 'sms' ? phoneChallenge : null);
        await unwrap(auth.mfa.unenroll({ factorId: factor.id }));
        await unwrap(auth.refreshSession());
        return { success: true };
      },
      async forgetDevices() {
        throw new MfaError('Remembered Base44 devices do not transfer. Supabase asks for your second factor on a new sign-in.');
      },
    };
  }

  async function loadSignInOptions() {
    if (!config.url || !config.key) throw new MfaError('The migrated sign-in configuration is missing.');
    const response = await fetch(config.url.replace(/\/$/, '') + '/auth/v1/settings', {
      headers: { apikey: config.key },
    });
    if (!response.ok) throw new MfaError('Unable to load sign-in options.', response.status);
    const { external = {} } = await response.json();
    return { name: typeof document === 'undefined' ? 'This app' : document.title,
      auth_config: { enable_username_password: external.email === true,
        enable_google_login: external.google === true, enable_microsoft_login: external.azure === true,
        enable_facebook_login: external.facebook === true, enable_apple_login: external.apple === true,
        enable_sso_login: false, mfa_policy: 'optional' } };
  }

  async function signInWithProvider(provider, next, { manage = false } = {}) {
    const mapped = { google: 'google', microsoft: 'azure', facebook: 'facebook', apple: 'apple' }[provider];
    if (!mapped) throw new MfaError('This sign-in provider needs a configured Supabase integration.');
    const destination = new URL('/mfa', browser().location.origin);
    destination.searchParams.set('returnTo', returnPath(next));
    destination.searchParams.set('staticbot_mfa', manage ? 'manage' : 'login');
    // The MFA route resumes the Supabase session after OAuth before allowing the final return.
    return unwrap(auth.signInWithOAuth({ provider: mapped, options: { redirectTo: destination.href,
      ...(mapped === 'azure' ? { scopes: 'email' } : {}) } }));
  }

  let resumed;
  function resumeMfa() {
    if (resumed) return resumed;
    const url = new URL(browser().location.href);
    if (url.searchParams.has('mfa_code')) {
      return Promise.reject(new MfaError('That Base44 authentication challenge cannot be used here. Sign in again.', 401));
    }
    const action = url.searchParams.get('staticbot_mfa');
    if (!['login', 'manage'].includes(action)) return Promise.resolve(null);
    resumed = (async () => {
      await unwrap(auth.initialize());
      let result;
      try { result = await challenge(action === 'manage'); }
      catch (error) {
        await auth.signOut({ scope: 'local' });
        throw error;
      }
      // Initialization consumes OAuth tokens/codes from the URL. Never restore the pre-init URL.
      const current = new URL(browser().location.href);
      current.searchParams.delete('staticbot_mfa');
      browser().history.replaceState(null, '', current.pathname + current.search + current.hash);
      return result;
    })();
    return resumed;
  }

  function finishSignIn(accessToken, next) {
    if (!accessToken) throw new MfaError('Sign in again to continue.', 401);
    const target = browser();
    if (new URLSearchParams(target.location.search).get('popup') === '1' && target.opener) {
      target.opener.postMessage({ access_token: accessToken }, target.location.origin);
      target.close();
    } else target.location.href = returnPath(next);
  }

  return { MfaError, mfaSession, loadSignInOptions, signInWithProvider, resumeMfa, finishSignIn,
    loginWithMfa: (email, value) => password(email, value),
    signInToManageMfa: (email, value) => password(email, value, true),
    loginWithSocial: (provider, next) => signInWithProvider(provider, next),
    loginWithGoogle: (next) => signInWithProvider('google', next),
    continueMfa(_result, next) {
      const target = new URL('/mfa', browser().location.origin);
      target.searchParams.set('returnTo', returnPath(next));
      target.searchParams.set('staticbot_mfa', 'login');
      browser().location.href = target.href;
    },
  };
}

const bridge = createAuthBridge(base44, {
  url: import.meta.env.VITE_SUPABASE_URL, key: import.meta.env.VITE_SUPABASE_ANON_KEY,
});
export const { MfaError, continueMfa, finishSignIn, loadSignInOptions, loginWithGoogle, loginWithMfa, loginWithSocial, mfaSession, resumeMfa, signInToManageMfa, signInWithProvider } = bridge;

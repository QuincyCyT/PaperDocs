import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  FolderLock,
  FolderTree,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  Network,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { SignInResult } from '../types/auth';
import type { UserAccount } from '../types/dms';
import { BrandMark } from './BrandMark';
import { Modal } from './Modal';

interface SignInScreenProps {
  users: UserAccount[];
  onSignIn: (email: string, password: string, remember: boolean) => Promise<SignInResult>;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STATUS_ITEMS = [
  { icon: ShieldCheck, label: 'Secure Document Storage' },
  { icon: Network, label: 'Centralized Access' },
  { icon: FolderTree, label: 'Organized Records' },
];

function friendlyAuthError(message: string): string {
  const normalized = message.toLowerCase();
  if (normalized.includes('invalid work email or password')) {
    return 'The email address or password you entered is incorrect.';
  }
  if (normalized.includes('suspended')) {
    return 'This account has been suspended. Contact your Records Administrator.';
  }
  if (normalized.includes('too many')) {
    return 'Too many sign-in attempts. Please wait a minute and try again.';
  }
  if (normalized.includes('cannot reach')) {
    return 'We couldn’t reach the document repository. Check your connection and try again.';
  }
  return message || 'We couldn’t sign you in. Please try again.';
}

function DocumentPreviewCard({
  fileName,
  department,
  tag,
  className,
}: {
  fileName: string;
  department: string;
  tag: string;
  className: string;
}) {
  return (
    <div
      className={`absolute z-20 rounded-xl border border-white/10 bg-[#151f35] p-3 shadow-[0_18px_44px_-24px_rgba(0,0,0,0.9)] ${className}`}
    >
      <div className="flex items-start gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-300 ring-1 ring-blue-400/15">
          <FileText className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[11px] font-semibold leading-snug text-slate-100">
            {fileName}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-slate-400">{department}</p>
        </div>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="truncate text-[9px] font-medium uppercase tracking-[0.12em] text-slate-500">
          {tag}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-[9px] text-emerald-400">
          <span className="h-1 w-1 rounded-full bg-emerald-400" aria-hidden="true" />
          Synced
        </span>
      </div>
    </div>
  );
}

export function SignInScreen({ users, onSignIn }: SignInScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isForgotOpen, setIsForgotOpen] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const administrator = users.find(
    (user) => user.role === 'Administrator' && user.status === 'Active'
  );
  const repositoryAvailable = users.length > 0;

  function validateFields(): boolean {
    const trimmedEmail = email.trim();
    const nextEmailError = !trimmedEmail
      ? 'Email address is required.'
      : !EMAIL_PATTERN.test(trimmedEmail)
        ? 'Enter a valid email address.'
        : '';
    const nextPasswordError = !password ? 'Password is required.' : '';

    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);

    if (nextEmailError) {
      emailRef.current?.focus();
      return false;
    }
    if (nextPasswordError) {
      passwordRef.current?.focus();
      return false;
    }
    return true;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError('');
    if (!validateFields()) return;

    setIsSubmitting(true);
    try {
      const result = await onSignIn(email.trim(), password, remember);
      if (!result.success) {
        setFormError(friendlyAuthError(result.error ?? ''));
      }
    } catch {
      setFormError('We couldn’t sign you in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-[100dvh] bg-slate-50 lg:grid lg:grid-cols-[55%_45%]">
      {/* Brand panel */}
      <section className="relative hidden overflow-hidden bg-[#101828] lg:flex lg:min-h-[100dvh] lg:flex-col lg:justify-between lg:px-10 lg:py-8 xl:px-16 xl:py-12">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div
            className="absolute inset-0 opacity-[0.32]"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(148,163,184,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.09) 1px, transparent 1px)',
              backgroundSize: '52px 52px',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 18% 12%, rgba(37,99,235,0.22), transparent 34%), radial-gradient(circle at 88% 72%, rgba(37,99,235,0.14), transparent 32%)',
            }}
          />
          <div className="absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-[#0b1220] to-transparent" />
        </div>

        <div className="relative flex items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <BrandMark className="h-9 w-9 rounded-xl shadow-lg shadow-black/30" />
            <div>
              <div className="font-display text-[17px] font-bold tracking-tight text-white">
                PaperlessLink
              </div>
              <div className="text-[9.5px] font-medium uppercase tracking-[0.2em] text-slate-500">
                Central document repository
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10.5px] font-medium text-slate-300">
            <span className="relative flex h-1.5 w-1.5">
              {repositoryAvailable && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              )}
              <span
                className={`relative inline-flex h-1.5 w-1.5 rounded-full ${
                  repositoryAvailable ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
            </span>
            {repositoryAvailable ? 'Repository online' : 'Status unavailable'}
          </span>
        </div>

        <div className="relative my-auto max-w-[580px] py-6 xl:py-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/20 bg-blue-400/[0.08] px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-blue-200">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-400" aria-hidden="true" />
            Centralized document management
          </div>

          <h1 className="mt-5 font-display text-[3rem] font-bold leading-[1.04] tracking-[-0.035em] text-white xl:text-[4.1rem] xl:leading-[1.02]">
            Your Documents.
            <br />
            <span className="text-blue-400">One Secure Space.</span>
          </h1>

          <p className="mt-5 max-w-[500px] text-[14px] leading-7 text-slate-400">
            A centralized document repository designed to simplify document storage, organization,
            access, and collaboration.
          </p>

          {/* Abstract document ecosystem */}
          <div className="relative mt-7 h-[250px] w-full max-w-[560px] xl:h-[318px]">
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 z-0 h-full w-full"
              aria-hidden="true"
            >
              <path
                d="M50 50 C38 43 27 32 18 23"
                stroke="rgba(96,165,250,0.42)"
                strokeWidth="1.2"
                strokeDasharray="3 5"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d="M50 50 C62 43 74 32 82 23"
                stroke="rgba(96,165,250,0.3)"
                strokeWidth="1.2"
                strokeDasharray="3 5"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d="M50 50 C38 60 29 71 22 80"
                stroke="rgba(96,165,250,0.28)"
                strokeWidth="1.2"
                strokeDasharray="3 5"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d="M50 50 C64 62 75 73 84 82"
                stroke="rgba(96,165,250,0.22)"
                strokeWidth="1.2"
                strokeDasharray="3 5"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
            </svg>

            <DocumentPreviewCard
              fileName="Q4 Financial Report.pdf"
              department="Finance & Payroll · 2.4 MB"
              tag="Approved"
              className="left-0 top-0 w-[30%] max-w-[180px]"
            />
            <DocumentPreviewCard
              fileName="Employee Handbook.pdf"
              department="Human Resources · 4.8 MB"
              tag="Policy 2026"
              className="right-0 top-[3%] w-[30%] max-w-[180px]"
            />
            <DocumentPreviewCard
              fileName="Vendor Agreement.pdf"
              department="Legal & Compliance · 6.2 MB"
              tag="Restricted"
              className="bottom-0 left-0 w-[30%] max-w-[180px]"
            />

            <div className="absolute left-1/2 top-1/2 z-30 w-[38%] max-w-[220px] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-blue-400/20 bg-[#13213d] p-4 shadow-[0_30px_70px_-28px_rgba(0,0,0,0.95)]">
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-600/30">
                  <FolderLock className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-1 text-[9px] font-medium text-emerald-300">
                  <span className="h-1 w-1 rounded-full bg-emerald-400" aria-hidden="true" />
                  Indexed
                </span>
              </div>
              <p className="mt-3 font-display text-[13px] font-semibold text-white">
                Central Repository
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">All department records</p>
              <div className="mt-3 space-y-1.5">
                <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[9.5px] text-slate-300">
                  <span>Documents</span>
                  <span className="font-mono text-white">1,248</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[9.5px] text-slate-300">
                  <span>Workstations</span>
                  <span className="font-mono text-white">68</span>
                </div>
              </div>
            </div>

            <div className="absolute bottom-[7%] right-0 z-20 hidden items-center gap-1.5 rounded-full border border-white/10 bg-[#151f35] px-2.5 py-1 text-[9.5px] text-slate-300 sm:inline-flex">
              <LockKeyhole className="h-3 w-3 text-blue-300" aria-hidden="true" />
              Read-only retrieval
            </div>
          </div>
        </div>

        <div className="relative grid grid-cols-3 divide-x divide-white/10 rounded-xl border border-white/10 bg-white/[0.025]">
          {STATUS_ITEMS.map(({ icon: Icon, label }) => (
            <div key={label} className="flex items-center gap-2.5 px-3.5 py-3">
              <Icon className="h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" />
              <span className="text-[10px] font-medium leading-tight text-slate-400">{label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Sign-in panel */}
      <section className="relative flex min-h-[100dvh] flex-col bg-slate-50">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_100%_0%,rgba(37,99,235,0.07),transparent_46%)]"
        />

        <div className="relative flex flex-1 items-center justify-center px-5 py-10 sm:px-8 lg:px-8 xl:px-12">
          <div className="w-full max-w-[420px] animate-auth-in">
            <div className="mb-7 flex items-center justify-center gap-2.5 lg:hidden">
              <BrandMark className="h-9 w-9 rounded-xl" />
              <div>
                <div className="font-display text-[17px] font-bold tracking-tight text-slate-900">
                  PaperlessLink
                </div>
                <div className="text-[9px] font-medium uppercase tracking-[0.2em] text-slate-500">
                  Central document repository
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_24px_64px_-36px_rgba(16,24,40,0.26)] sm:p-8">
              <div>
                <h1 className="font-display text-[30px] font-bold leading-tight tracking-tight text-slate-900">
                  Welcome Back
                </h1>
                <p className="mt-2 text-[13.5px] leading-6 text-slate-500">
                  Sign in to access your centralized document repository.
                </p>
              </div>

              <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="login-email"
                    className="block text-[12.5px] font-semibold text-slate-800"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      ref={emailRef}
                      id="login-email"
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={email}
                      disabled={isSubmitting}
                      aria-invalid={Boolean(emailError)}
                      aria-describedby={emailError ? 'login-email-error' : undefined}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        setEmailError('');
                        setFormError('');
                      }}
                      onBlur={() => {
                        const trimmed = email.trim();
                        if (trimmed && !EMAIL_PATTERN.test(trimmed)) {
                          setEmailError('Enter a valid email address.');
                        }
                      }}
                      placeholder="Enter your email address"
                      className={`h-12 w-full rounded-xl border bg-white pl-10 pr-3.5 text-[13.5px] text-slate-900 placeholder:text-slate-400 transition-all focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 ${
                        emailError
                          ? 'border-red-300 focus:border-red-400 focus:ring-red-500/10'
                          : 'border-slate-200 focus:border-blue-600 focus:ring-blue-600/10'
                      }`}
                    />
                  </div>
                  {emailError && (
                    <p
                      id="login-email-error"
                      role="alert"
                      className="flex items-center gap-1.5 text-[11.5px] font-medium text-red-600"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {emailError}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-[12.5px] font-semibold text-slate-800"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <LockKeyhole
                      className="pointer-events-none absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      ref={passwordRef}
                      id="login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      disabled={isSubmitting}
                      aria-invalid={Boolean(passwordError)}
                      aria-describedby={passwordError ? 'login-password-error' : undefined}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setPasswordError('');
                        setFormError('');
                      }}
                      placeholder="Enter your password"
                      className={`h-12 w-full rounded-xl border bg-white pl-10 pr-12 text-[13.5px] text-slate-900 placeholder:text-slate-400 transition-all focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 ${
                        passwordError
                          ? 'border-red-300 focus:border-red-400 focus:ring-red-500/10'
                          : 'border-slate-200 focus:border-blue-600 focus:ring-blue-600/10'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((previous) => !previous)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-blue-600"
                    >
                      {showPassword ? (
                        <EyeOff className="h-[17px] w-[17px]" aria-hidden="true" />
                      ) : (
                        <Eye className="h-[17px] w-[17px]" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {passwordError && (
                    <p
                      id="login-password-error"
                      role="alert"
                      className="flex items-center gap-1.5 text-[11.5px] font-medium text-red-600"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {passwordError}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-4">
                  <label
                    htmlFor="remember-me"
                    className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-slate-600"
                  >
                    <input
                      id="remember-me"
                      name="remember"
                      type="checkbox"
                      checked={remember}
                      disabled={isSubmitting}
                      onChange={(event) => setRemember(event.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-blue-600 focus-visible:outline-blue-600"
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsForgotOpen(true)}
                    className="text-[12.5px] font-medium text-blue-600 transition-colors hover:text-blue-700 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-[11.5px] font-medium leading-relaxed text-red-700"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{formError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  aria-busy={isSubmitting}
                  className="group inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-[13.5px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(37,99,235,0.65)] transition-all hover:bg-blue-700 hover:shadow-[0_10px_24px_-8px_rgba(37,99,235,0.7)] active:scale-[0.995] disabled:cursor-not-allowed disabled:bg-blue-400 disabled:shadow-none"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In</span>
                      <ArrowRight
                        className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-6 flex items-center justify-center gap-2 border-t border-slate-100 pt-5 text-[11px] text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span>Secure access to your organization&apos;s documents.</span>
              </div>
            </div>

            <p className="mt-6 text-center text-[10.5px] text-slate-400">
              Authorized personnel only · PaperlessLink
            </p>
          </div>
        </div>
      </section>

      <Modal
        isOpen={isForgotOpen}
        onClose={() => setIsForgotOpen(false)}
        labelledBy="forgot-password-title"
        maxWidthClassName="max-w-[440px]"
        className="rounded-2xl"
      >
        <div className="p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <KeyRound className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2
                  id="forgot-password-title"
                  className="font-display text-lg font-bold tracking-tight text-slate-900"
                >
                  Forgot your password?
                </h2>
                <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">
                  Password resets are managed by your organization&apos;s Records Administrator.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsForgotOpen(false)}
              aria-label="Close password help"
              className="-mr-1 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
            {administrator ? (
              <>
                <p className="text-[12.5px] leading-relaxed text-slate-600">
                  Contact{' '}
                  <span className="font-semibold text-slate-800">{administrator.fullName}</span> to
                  request a credential reset for your workstation account.
                </p>
                <a
                  href={`mailto:${administrator.email}?subject=${encodeURIComponent(
                    'PaperlessLink password reset request'
                  )}`}
                  className="mt-3 inline-flex items-center gap-2 text-[12.5px] font-medium text-blue-600 hover:text-blue-700 hover:underline"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  {administrator.email}
                </a>
              </>
            ) : (
              <p className="text-[12.5px] leading-relaxed text-slate-600">
                Contact your Records Administrator or IT help desk and request a credential reset
                for your workstation account.
              </p>
            )}
          </div>

          <div className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-slate-400">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              For security, passwords are never sent by email or displayed in the repository.
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsForgotOpen(false)}
            className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-xl bg-slate-900 text-[12.5px] font-semibold text-white transition-colors hover:bg-slate-800"
          >
            Back to sign in
          </button>
        </div>
      </Modal>
    </div>
  );
}

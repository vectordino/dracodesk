import { useEffect, useMemo, useState, type FormEvent } from 'react';
import ModalShell from './ModalShell';
import {EyeIcon, EyeOffIcon, PencilIcon, CheckIcon, LockIcon, LogoutIcon, TrashIcon, MailIcon, PhoneIcon, CalendarIcon, ChevronRightIcon } from './icons';
import { usePasswordPolicy } from '../../hooks/usePasswordPolicy';
import { buildPasswordPolicyHint, buildPasswordRequirements, isPasswordValid } from '../../../shared/passwordPolicy';
import { t } from '../../../shared/i18n';
import { formatDate } from '../../../shared/datetime';

interface Props {
  toast: string | null;
  openPassword: () => void;
  openLogout: () => void;
  openDelete: () => void;
  onSaveName: (name: string) => Promise<{ ok: boolean; error?: string }>;
  user: { name: string; email: string; phone: string; registered_at: string; initials?: string };
}

export default function ProfileTab({ toast, openPassword, openLogout, openDelete, onSaveName, user }: Props) {
  const [name, setName] = useState(user.name);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(user.name);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameNotice, setNameNotice] = useState<string | null>(null);

  // مزامنة محلية عند تغيّر المستخدم القادم من اللوحة (إعادة جلب الملف بعد الحفظ)
  useEffect(() => {
    if (!editing) setName(user.name);
  }, [user.name, editing]);

  async function saveName() {
    const trimmed = draft.trim();
    if (!trimmed || savingName) return;
    setSavingName(true);
    setNameError(null);
    setNameNotice(null);
    const res = await onSaveName(trimmed);
    setSavingName(false);
    if (!res.ok) {
      setNameError(res.error === 'name_too_short'
        ? t('auth.error.nameTooShort', 'Please enter a valid name.')
        : t('profile.saveError', 'Unable to save'));
      return;
    }
    setName(trimmed);
    setEditing(false);
    setDraft(trimmed);
    setNameNotice(t('profile.nameSaved', 'Name saved successfully'));
    window.setTimeout(() => setNameNotice(null), 2400);
  }

  const memberSince = user.registered_at
    ? formatDate(user.registered_at, undefined, { year: 'numeric', month: 'long' })
    : '';

  return (
    <section className="dd-lm-pane dd-lm-warp" aria-labelledby="dd-lm-prof-title">
      <header className="dd-lm-pane-head">
        <div>
          <span className="dd-lm-kicker">{t('common.account', 'Account')}</span>
          <h2 id="dd-lm-prof-title" className="dd-lm-h1" style={{ marginTop: 6 }}>{t('common.profile', 'Profile')}</h2>
        </div>
      </header>

      {/* identity dossier - text only, no avatar */}
      <article className="dd-lm-dossier" aria-label={t('profile.identity', 'Identity')}>
        <div className="dd-lm-rd-topbar" aria-hidden="true" style={{ height: 3, background: 'var(--lm-ink)' }} />
        <div className="dd-lm-dossier-body">
          <section aria-label={t('profile.identity', 'Identity')}>
            <span className="dd-lm-kicker">{t('profile.identity', 'Identity')}</span>
            <div className="dd-lm-idname" style={{ marginTop: 10 }}>
              {editing ? (
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => { setDraft(e.target.value); if (nameError) setNameError(null); }}
                  autoFocus
                  disabled={savingName}
                  aria-label={t('common.full_name', 'Full name')}
                />
              ) : (
                <h3>{name}</h3>
              )}
              {editing ? (
                <span style={{ display: 'inline-flex', gap: 8 }}>
                  <button
                    type="button"
                    className="dd-lm-btn dd-lm-btn--accent dd-lm-btn--sm"
                    disabled={!draft.trim() || savingName}
                    onClick={saveName}
                  >
                    <CheckIcon width={14} height={14} /> {savingName ? t('profile.saving', 'Saving...') : t('common.save', 'Save')}
                  </button>
                  <button
                    type="button"
                    className="dd-lm-btn dd-lm-btn--ghost dd-lm-btn--sm"
                    onClick={() => { setDraft(name); setEditing(false); setNameError(null); }}
                    disabled={savingName}
                  >
                    {t('common.cancel', 'Cancel')}
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="dd-lm-btn dd-lm-btn--ghost dd-lm-btn--sm"
                  onClick={() => { setNameError(null); setNameNotice(null); setDraft(name); setEditing(true); }}
                >
                  <PencilIcon width={14} height={14} /> {t('profile.editName', 'Edit name')}
                </button>
              )}
            </div>
            {nameError && <p className="dd-lm-err" role="alert" style={{ marginTop: 8 }}>{nameError}</p>}
            {nameNotice && <p className="dd-lm-ok" role="status" style={{ marginTop: 8 }}>{nameNotice}</p>}
          </section>

          {/* contact rows */}
          <section aria-label={t('profile.contact', 'Contact details')} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <span className="dd-lm-kicker">{t('profile.contact', 'Contact details')}</span>
            <div className="dd-lm-rows" style={{ borderBottom: '1px solid var(--lm-line)' }}>
              <div className="dd-lm-row">
                <span className="dd-lm-row-icon" aria-hidden="true"><MailIcon width={15} height={15} /></span>
                <span className="dd-lm-row-main">
                  <span className="dd-lm-row-label">{t('common.email', 'Email')}</span>
                  <span className="dd-lm-row-value">{user.email || '-'}</span>
                </span>
                <span className="dd-lm-row-hint">{t('profile.readOnly', 'Read only')}</span>
              </div>
              {user.phone && (
                <div className="dd-lm-row">
                  <span className="dd-lm-row-icon" aria-hidden="true"><PhoneIcon width={15} height={15} /></span>
                  <span className="dd-lm-row-main">
                    <span className="dd-lm-row-label">{t('common.phone', 'Phone')}</span>
                    <span className="dd-lm-row-value">{user.phone}</span>
                  </span>
                  <span className="dd-lm-row-hint">{t('profile.readOnly', 'Read only')}</span>
                </div>
              )}
              {user.registered_at && (
                <div className="dd-lm-row">
                  <span className="dd-lm-row-icon" aria-hidden="true"><CalendarIcon width={15} height={15} /></span>
                  <span className="dd-lm-row-main">
                    <span className="dd-lm-row-label">{t('profile.memberSince', 'Member since')}</span>
                    <span className="dd-lm-row-value">{memberSince}</span>
                  </span>
                  <span className="dd-lm-row-hint">{t('profile.readOnly', 'Read only')}</span>
                </div>
              )}
            </div>
          </section>

          {/* security & session */}
          <section aria-label={t('profile.security', 'Security & session')} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <span className="dd-lm-kicker">{t('profile.security', 'Security & session')}</span>
            <div className="dd-lm-rows" style={{ borderBottom: '1px solid var(--lm-line)' }}>
              <button type="button" className="dd-lm-rowbtn" onClick={openPassword}>
                <span className="dd-lm-row-icon" aria-hidden="true"><LockIcon width={15} height={15} /></span>
                <span className="dd-lm-row-main">
                  <span className="dd-lm-row-label">{t('common.change_password', 'Change your password')}</span>
                  <span className="dd-lm-row-hint" style={{ textTransform: 'none', letterSpacing: 0 }}>{t('profile.changePasswordHint', 'Use at least 8 characters')}</span>
                </span>
                <span className="dd-lm-mono" style={{ color: 'var(--lm-ink-2)' }}>{t('profile.actionOpen', 'Open')}<ChevronRightIcon width={14} height={14} /></span>
              </button>
              <button type="button" className="dd-lm-rowbtn" onClick={openLogout}>
                <span className="dd-lm-row-icon" aria-hidden="true"><LogoutIcon width={15} height={15} /></span>
                <span className="dd-lm-row-main">
                  <span className="dd-lm-row-label">{t('common.sign_out', 'Log out')}</span>
                  <span className="dd-lm-row-hint" style={{ textTransform: 'none', letterSpacing: 0 }}>{t('profile.logoutHint', 'End this session on this device')}</span>
                </span>
                <span className="dd-lm-mono" style={{ color: 'var(--lm-ink-2)' }}>{t('profile.actionOpen', 'Open')}<ChevronRightIcon width={14} height={14} /></span>
              </button>
            </div>
          </section>
        </div>
      </article>

      {/* danger zone */}
      <article className="dd-lm-dossier" style={{ borderColor: 'var(--lm-danger-tint)' }} aria-label={t('profile.dangerZone', 'Danger zone')}>
        <div className="dd-lm-dossier-cap">
          <span className="dd-lm-kicker" style={{ color: 'var(--lm-danger)' }}>{t('profile.dangerZone', 'Danger zone')}</span>
        </div>
        <div className="dd-lm-dossier-body" style={{ padding: '16px 20px' }}>
          <div className="dd-lm-row" style={{ borderBottom: 0 }}>
            <span className="dd-lm-row-icon" aria-hidden="true" style={{ color: 'var(--lm-danger)', borderColor: 'var(--lm-danger-tint)', background: 'var(--lm-danger-tint)' }}>
              <TrashIcon width={15} height={15} />
            </span>
            <span className="dd-lm-row-main">
              <span className="dd-lm-row-label">{t('profile.deleteAccount', 'Delete account')}</span>
              <span className="dd-lm-row-hint" style={{ textTransform: 'none', letterSpacing: 0, color: 'var(--lm-ink-2)' }}>
                {t('profile.deleteHint', 'Schedule permanent deletion of your account')}
              </span>
            </span>
            <button type="button" className="dd-lm-btn dd-lm-btn--danger dd-lm-btn--sm" onClick={openDelete}>
              {t('profile.actionOpen', 'Open')} <ChevronRightIcon width={14} height={14} />
            </button>
          </div>
        </div>
      </article>

      {toast && (
        <div className="dd-lm-toast" role="status">
          <CheckIcon width={16} height={16} />
          {toast}
        </div>
      )}
    </section>
  );
}

interface ProfileModalsProps {
  base: string;
  passwordModal: boolean;
  logoutModal: boolean;
  deleteModal: boolean;
  closePassword: () => void;
  closeLogout: () => void;
  closeDelete: () => void;
  changePassword: (oldPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  requestDeletion: (password: string) => Promise<{ ok: boolean; error?: string; scheduledAt?: string }>;
  onPasswordUpdated: () => void;
  onLoggedOut: () => void;
}

export function ProfileModals({
  base, passwordModal, logoutModal, deleteModal,
  closePassword, closeLogout, closeDelete,
  changePassword, requestDeletion,
  onPasswordUpdated, onLoggedOut,
}: ProfileModalsProps) {
  return (
    <>
      <ChangePasswordModal
        open={passwordModal}
        base={base}
        changePassword={changePassword}
        onClose={closePassword}
        onDone={onPasswordUpdated}
      />
      <LogoutConfirm open={logoutModal} onClose={closeLogout} onDone={onLoggedOut} />
      <DeleteAccountModal
        open={deleteModal}
        requestDeletion={requestDeletion}
        onClose={closeDelete}
        onDone={closeDelete}
      />
    </>
  );
}

function ChangePasswordModal({
  open, base, changePassword, onClose, onDone,
}: {
  open: boolean;
  base: string;
  changePassword: (oldPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
  onDone: () => void;
}) {
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  // سياسة كلمة المرور الفعلية من الخادم — مطابقة لنموذج التسجيل ونفس فحص الخادم.
  const policy = usePasswordPolicy(base);
  const policyHint = useMemo(() => buildPasswordPolicyHint(policy), [policy]);
  const requirements = useMemo(
    () => buildPasswordRequirements(newPw, confirm, policy, { includeMatch: true }),
    [newPw, confirm, policy],
  );

  // تصفير الحقول عند كل فتح للنافذة
  useEffect(() => {
    if (!open) return;
    setOldPw('');
    setNewPw('');
    setConfirm('');
    setError(null);
    setBusy(false);
    setDone(false);
  }, [open]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || done) return;
    if (!oldPw) return setError(t('auth.error.enterCurrentPassword', 'Enter your current password.'));
    if (!newPw || !confirm) return setError(t('profile.allFieldsRequired', 'Please fill in all password fields'));
    if (newPw !== confirm) return setError(t('auth.error.passwordMismatch', 'Passwords do not match.'));
    if (!isPasswordValid(newPw, policy)) return setError(policyHint);
    setError(null);
    setBusy(true);
    const res = await changePassword(oldPw, newPw);
    if (res.ok) {
      setBusy(false);
      setDone(true);
      onDone();
      window.setTimeout(() => { onClose(); }, 1400);
      return;
    }
    setBusy(false);
    if (res.error === 'invalid_old_password') {
      setError(t('auth.error.invalidOldPassword', 'The current password you entered is incorrect.'));
    } else if (res.error === 'weak_password') {
      setError(policyHint);
    } else if (res.error === 'missing_fields') {
      setError(t('profile.allFieldsRequired', 'Please fill in all password fields'));
    } else {
      setError(t('profile.passwordError', 'Unable to change password'));
    }
  }

  return (
    <ModalShell open={open} onClose={busy || done ? () => undefined : onClose} eyebrow={t('profile.security', 'Security')} title={t('common.change_password', 'Change your password')} tone="accent" size="sm">
      {done ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '16px 0 8px', textAlign: 'center' }}>
          <span className="dd-lm-donebadge" aria-hidden="true"><CheckIcon width={18} height={18} /></span>
          <p className="dd-lm-h2" style={{ margin: 0 }}>{t('profile.passwordChanged', 'Password updated')}</p>
        </div>
      ) : (
        <form className="dd-lm-form" onSubmit={submit} noValidate>
          <PasswordField id="dd-lm-cp-old" label={t('profile.currentPassword', 'Current password')} value={oldPw} onChange={setOldPw} show={show} onToggleShow={() => setShow((s) => !s)} />
          <PasswordField id="dd-lm-cp-new" label={t('common.new_password', 'New password')} value={newPw} onChange={setNewPw} show={show} onToggleShow={() => setShow((s) => !s)} />
          <PasswordField id="dd-lm-cp-con" label={t('common.confirm_new_password', 'Confirm new password')} value={confirm} onChange={setConfirm} show={show} onToggleShow={() => setShow((s) => !s)} />

          <ul className="dd-lm-reqs" aria-label={t('auth.password.requirements', 'Requirements')}>
            {requirements.map((r) => (
              <li key={r.key} data-met={r.met ? 'true' : 'false'}>{r.label}</li>
            ))}
          </ul>

          {error && <p className="dd-lm-err" role="alert">{error}</p>}
          <div className="dd-lm-modal-actions">
            <button type="button" className="dd-lm-btn dd-lm-btn--ghost" onClick={onClose} disabled={busy}>{t('common.cancel', 'Cancel')}</button>
            <button type="submit" className="dd-lm-btn dd-lm-btn--accent" disabled={busy} aria-busy={busy}>
              {busy ? t('profile.saving', 'Saving...') : t('common.update_password', 'Update password')}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}

function PasswordField({ id, label, value, onChange, show, onToggleShow }: { id: string; label: string; value: string; onChange: (v: string) => void; show: boolean; onToggleShow: () => void }) {
  return (
    <div className="dd-lm-field">
      <label className="dd-lm-label" htmlFor={id}>{label}</label>
      <div className="dd-lm-inputwrap">
        <input id={id} type={show ? 'text' : 'password'} className="dd-lm-input dd-lm-input--suffix" value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" />
        <button type="button" className="dd-lm-suffixbtn" onClick={onToggleShow} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
          {show ? <EyeOffIcon width={17} height={17} /> : <EyeIcon width={17} height={17} />}
        </button>
      </div>
    </div>
  );
}

function LogoutConfirm({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void | Promise<void> }) {
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    try {
      await onDone();
    } catch {
      setBusy(false);
    }
  }

  return (
    <ModalShell open={open} onClose={busy ? () => undefined : onClose} eyebrow={t('common.sign_out', 'Sign out')} title={t('profile.logoutTitle', 'Log out of your account?')} tone="ink" size="sm">
      <p className="dd-lm-sub" style={{ margin: 0 }}>{t('profile.logoutDesc', "You'll need to sign back in to view your orders, favorites, and rewards.")}</p>
      <div className="dd-lm-modal-actions">
        <button type="button" className="dd-lm-btn dd-lm-btn--ghost" onClick={onClose} disabled={busy}>{t('profile.staySignedIn', 'Stay signed in')}</button>
        <button type="button" className="dd-lm-btn" onClick={confirm} disabled={busy} aria-busy={busy}>
          {busy ? t('profile.loggingOut', 'Logging out...') : t('common.sign_out', 'Log out')}
        </button>
      </div>
    </ModalShell>
  );
}

function DeleteAccountModal({
  open, requestDeletion, onClose, onDone,
}: {
  open: boolean;
  requestDeletion: (password: string) => Promise<{ ok: boolean; error?: string; scheduledAt?: string }>;
  onClose: () => void;
  onDone: () => void;
}) {
  const [pw, setPw] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // تصفير الحقول عند كل فتح للنافذة
  useEffect(() => {
    if (!open) return;
    setPw('');
    setError(null);
    setBusy(false);
  }, [open]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (!pw) { setError(t('auth.error.enterCurrentPassword', 'Enter your current password.')); return; }
    setError(null);
    setBusy(true);
    const res = await requestDeletion(pw);
    if (res.ok) {
      // الخادم هنا يدمّر الجلسات ويُسجّل الحساب خارجاً تلقائياً؛ نمسح التوكنات ونعيد
      // التحميل (نفس سلوك باقي القوالب): المستخدم يعود لنموذج الدخول/التسجيل.
      onDone();
      localStorage.removeItem('dracodesk_token');
      localStorage.removeItem('dracodesk_google_auth');
      window.location.reload();
      return;
    }
    setBusy(false);
    if (res.error === 'invalid_old_password' || res.error === 'cannot_verify') {
      setError(t('auth.error.invalidOldPassword', 'The current password you entered is incorrect.'));
    } else if (res.error === 'missing_fields') {
      setError(t('auth.error.enterCurrentPassword', 'Enter your current password.'));
    } else {
      setError(t('profile.deleteError', 'Unable to schedule deletion'));
    }
  }

  return (
    <ModalShell open={open} onClose={busy ? () => undefined : onClose} eyebrow={t('profile.deleteAccount', 'Delete Account')} title={t('profile.deleteAccountTitle', "We're sorry to see you go")} tone="danger" size="sm">
      <p className="dd-lm-sub" style={{ margin: 0 }}>{t('profile.deleteAccountDesc', "If you're having any issues, please contact us and we'll help you resolve them.")}</p>
      <p className="dd-lm-sub" style={{ margin: 0, color: 'var(--lm-ink-2)' }}>{t('profile.deleteAccountNotice', 'After confirming, your account will be scheduled for permanent deletion within 14 days, your incomplete orders will be cancelled, and you will be logged out. You can cancel the deletion by logging in again during this period.')}</p>
      <form className="dd-lm-form" onSubmit={submit} noValidate>
        <div className="dd-lm-field">
          <label className="dd-lm-label" htmlFor="dd-lm-del-pw">{t('profile.currentPassword', 'Current Password')}</label>
          <input id="dd-lm-del-pw" type="password" className="dd-lm-input" value={pw} onChange={(e) => { setPw(e.target.value); if (error) setError(null); }} autoComplete="current-password" placeholder="********" />
        </div>
        {error && <p className="dd-lm-err" role="alert">{error}</p>}
        <div className="dd-lm-modal-actions">
          <button type="button" className="dd-lm-btn dd-lm-btn--ghost" onClick={onClose} disabled={busy}>{t('common.cancel', 'Cancel')}</button>
          <button type="submit" className="dd-lm-btn dd-lm-btn--danger" disabled={busy} aria-busy={busy}>
            {busy ? t('profile.deleting', 'Scheduling...') : t('profile.confirmDelete', 'Yes, Schedule Deletion')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

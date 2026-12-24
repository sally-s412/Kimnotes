import { useEffect, useRef, useState } from 'react';
import { bioVerify, forgotPin, PIN_MIN, savePin, submitPin, useLock, type LockReq } from '../lib/lock';
import { useApp, useT } from '../lib/store';
import { IcLock } from './Icons';

export function LockHost() {
  const req = useLock((s) => s.req);
  return req ? <LockDialog key={req.mode + (req.subject ?? '')} req={req} /> : null;
}

function LockDialog({ req }: { req: LockReq }) {
  const t = useT();
  const hasBio = useApp((s) => !!s.settings.lock?.bio);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const setting = req.mode === 'set';
  useEffect(() => inputRef.current?.focus(), []);

  const submit = async () => {
    if (busy) return;
    setErr(null);
    if (setting) {
      if (pin.length < PIN_MIN) return setErr(t('lockTooShort', { n: PIN_MIN }));
      if (pin !== pin2) return setErr(t('lockMismatch'));
      setBusy(true);
      await savePin(pin);
      setBusy(false);
      req.resolve(true);
      return;
    }
    setBusy(true);
    const msg = await submitPin(pin);
    setBusy(false);
    if (msg) {
      setErr(msg);
      setPin('');
      inputRef.current?.focus();
    } else req.resolve(true);
  };
  const unlockWithBio = async () => {
    setErr(null);
    if (await bioVerify()) req.resolve(true);
    else setErr(t('lockBioFail'));
  };

  const title = setting ? t('lockSetPin') : req.mode === 'unlock' ? t('lockPrivate') : t('lockConfirm');
  return (
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && req.resolve(false)} onKeyDown={(e) => e.key === 'Escape' && req.resolve(false)}>
      <div className="dialog lock-dialog" role="dialog" aria-modal="true" aria-labelledby="lock-title">
        <div className="lock-icon" aria-hidden="true">
          <IcLock size={26} />
        </div>
        <h2 id="lock-title">{title}</h2>
        {req.subject && !setting && <p className="lock-subject">{req.subject}</p>}
        <p className="muted">{setting ? t('lockSetDesc') : t('lockEnterPin')}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <input
            ref={inputRef}
            className="input pin-input"
            type="password"
            inputMode="numeric"
            autoComplete={setting ? 'new-password' : 'current-password'}
            maxLength={32}
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            aria-label={setting ? t('lockNewPin') : t('lockPin')}
            placeholder={setting ? t('lockNewPin') : t('lockPin')}
          />
          {setting && (
            <input
              className="input pin-input"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={32}
              value={pin2}
              onChange={(e) => setPin2(e.target.value)}
              aria-label={t('lockRepeatPin')}
              placeholder={t('lockRepeatPin')}
              style={{ marginTop: 10 }}
            />
          )}
          {err && (
            <p className="lock-err" role="alert">
              {err}
            </p>
          )}
          <div className="actions">
            {!setting && hasBio && (
              <button type="button" className="btn btn-ghost" onClick={() => void unlockWithBio()}>
                {t('lockUseBio')}
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={() => req.resolve(false)}>
              {t('cancel')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy || !pin}>
              {setting ? t('save') : t('unlock')}
            </button>
          </div>
          {req.mode === 'unlock' && (
            <button
              type="button"
              className="link-btn"
              onClick={async () => {
                req.resolve(false);
                await forgotPin();
              }}
            >
              {t('lockForgot')}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

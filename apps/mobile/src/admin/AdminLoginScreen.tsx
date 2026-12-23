import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { EmailSchema, normalizePhone, type OtpSendResponse } from '@dd/shared';
import { Button, Text, TextField } from '../components/ui';
import { OtpBoxes, type OtpBoxesHandle } from '../components/OtpBoxes';
import { DEFAULT_COUNTRY } from '../lib/countries';
import { appVersionHeader } from '../lib/appInfo';
import { getDeviceId } from '../lib/deviceId';
import { color } from '../theme';
import { NotStaffError, useAdminAuth } from './AdminAuthProvider';
import { AdminPage, Section, errorMessage } from './kit';
import { adminApi } from './session';

const LENGTH = 6;

/** Phone (with or without +country code) or email in one box. */
export function parseStaffIdentifier(
  raw: string,
): { type: 'EMAIL' | 'PHONE'; value: string } | null {
  if (raw.includes('@')) {
    const r = EmailSchema.safeParse(raw.trim());
    return r.success ? { type: 'EMAIL', value: r.data } : null;
  }
  const r = normalizePhone(raw, DEFAULT_COUNTRY.code);
  return r.ok ? { type: 'PHONE', value: r.e164 } : null;
}

/** Staff sign-in: the same one-time codes as the website, its own session. */
export function AdminLoginScreen() {
  const { signIn } = useAdminAuth();
  const [who, setWho] = useState('');
  const [challenge, setChallenge] = useState<(OtpSendResponse & { devCode?: string }) | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const boxes = useRef<OtpBoxesHandle>(null);
  const tried = useRef('');

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1_000);
    return () => clearTimeout(t);
  }, [wait]);

  async function send(again = false) {
    const id = parseStaffIdentifier(who);
    if (!id) {
      setError('Enter your team phone number or email address.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r =
        again && challenge
          ? await adminApi().auth.resendOtp(challenge.challengeId)
          : await adminApi().auth.sendOtp({
              type: id.type,
              identifier: id.value,
              purpose: 'LOGIN',
              ...(id.type === 'PHONE' ? { countryCode: DEFAULT_COUNTRY.code } : {}),
            });
      setChallenge(r);
      setWait(r.resendAfterSeconds || 30);
      tried.current = '';
      setCode((__DEV__ && (r as { devCode?: string }).devCode) || '');
      setTimeout(() => boxes.current?.focus(), 250);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function verify(value: string) {
    if (!challenge || value.length !== LENGTH || busy) return;
    tried.current = value;
    setBusy(true);
    setError(null);
    try {
      const pair = await adminApi().auth.verifyOtp({
        challengeId: challenge.challengeId,
        code: value,
        device: {
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
          appVersion: appVersionHeader(),
          deviceId: await getDeviceId(),
          name: 'Admin in the app',
        },
      });
      Keyboard.dismiss();
      await signIn(pair);
    } catch (e) {
      setError(errorMessage(e));
      setCode('');
      // The code was right but the account is not staff: that code is used up.
      if (e instanceof NotStaffError) setChallenge(null);
      setBusy(false);
    }
  }

  return (
    <AdminPage title="Admin sign-in" subtitle="For the DentaCarve team">
      <Section>
        {challenge ? (
          <>
            <Text variant="small" color={color.inkMuted}>
              Enter the code sent to {challenge.destination}
            </Text>
            <OtpBoxes
              ref={boxes}
              value={code}
              error={!!error}
              onChange={(v) => {
                setCode(v);
                setError(null);
                if (v.length === LENGTH && v !== tried.current) void verify(v);
              }}
            />
          </>
        ) : (
          <TextField
            label="Phone or email"
            value={who}
            onChangeText={(v) => {
              setWho(v);
              setError(null);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            returnKeyType="send"
            onSubmitEditing={() => void send()}
            testID="admin-identifier"
          />
        )}
        {error ? (
          <Text variant="small" color={color.danger} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <Button
          label={challenge ? 'Sign in' : 'Send code'}
          loading={busy}
          disabled={challenge ? code.length !== LENGTH : !who.trim()}
          onPress={() => void (challenge ? verify(code) : send())}
          testID="admin-continue"
        />
        {challenge ? (
          <>
            <Button
              label={wait > 0 ? `Send again in ${wait} s` : 'Send again'}
              variant="ghost"
              size="md"
              disabled={wait > 0 || busy}
              onPress={() => void send(true)}
            />
            <Button
              label="Use another phone or email"
              variant="ghost"
              size="md"
              disabled={busy}
              onPress={() => {
                setChallenge(null);
                setCode('');
                setError(null);
              }}
            />
          </>
        ) : null}
      </Section>
    </AdminPage>
  );
}

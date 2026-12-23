'use client';
import { isApiError } from '@dd/api-client';
import {
  EmailSchema,
  maskEmail,
  maskPhone,
  normalizePhone,
  type AddIdentifierResponse,
  type DeletionStatus,
  type Me,
} from '@dd/shared';
import type { NotificationPreferences, UpdateNotificationPreferencesRequest } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Download,
  KeyRound,
  LogOut,
  Mail,
  MessageCircle,
  Phone,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PhoneInput } from '@/components/customer/phone-input';
import { useAccountT } from '@/components/customer/use-account-t';
import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { PageHeader } from '@/components/shell/page-header';
import { useSession } from '@/components/shell/session-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import { analyticsSignOut } from '@/lib/analytics';
import { api, bffAuth } from '@/lib/api/client';
import {
  downloadUrl,
  qk,
  useConsents,
  useDeletionStatus,
  useLatestExport,
  useMe,
} from '@/lib/customer/api';
import { COUNTRIES, countryByCode, formatFileSize } from '@/lib/customer/logic';
import { fmt, plural, useFormat, useLocale, useT } from '@/lib/i18n/client';

const MANAGE_ROLES = new Set(['ORG_OWNER', 'ORG_ADMIN']);

async function signOut(allDevices: boolean, to = '/login') {
  await analyticsSignOut();
  await bffAuth
    .request('POST', '/api/auth/logout', { anonymous: true, body: { allDevices } })
    .catch(() => undefined);
  // Full reload on purpose: drops all client caches after the session changes.
  window.location.assign(to);
}

/** Account (app AccountScreen): profile, sign-in methods, team, security, delete account. */
export function Account() {
  const t = useAccountT().account;
  const me = useMe();
  if (me.isPending)
    return (
      <>
        <PageHeader title={t.title} />
        <Card className="relative">
          <LoadingBlock rows={8} />
        </Card>
      </>
    );
  if (me.isError || !me.data)
    return (
      <>
        <PageHeader title={t.title} />
        <Card className="relative">
          <ErrorState error={me.error} onRetry={() => me.refetch()} />
        </Card>
      </>
    );
  return <Loaded me={me.data} />;
}

function Loaded({ me }: { me: Me }) {
  const t = useAccountT().account;
  const session = useSession();
  const membership =
    me.memberships.find((m) => m.organizationName === session.orgName) ?? me.memberships[0];
  const canManage =
    !!membership &&
    (MANAGE_ROLES.has(membership.roleCode) ||
      membership.permissions.some((p) => p.startsWith('org.members')));
  return (
    <>
      <PageHeader title={t.title} />
      <div className="relative grid gap-6 xl:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Profile me={me} />
          <SignInMethods me={me} />
          <NotificationPrefs />
          <Security />
        </div>
        <div className="flex flex-col gap-6">
          {membership ? (
            <Team
              orgId={membership.organizationId}
              orgName={membership.organizationName}
              myRole={membership.roleCode}
              myId={me.id}
              canManage={canManage}
            />
          ) : null}
          <YourData />
          <DeleteAccount myId={me.id} />
        </div>
      </div>
    </>
  );
}

function Profile({ me }: { me: Me }) {
  const t = useAccountT().account;
  const qc = useQueryClient();
  const [name, setName] = useState(me.name ?? '');
  const [country, setCountry] = useState(me.countryCode ?? 'IN');
  const [busy, setBusy] = useState(false);
  const dirty = name.trim() !== (me.name ?? '') || country !== (me.countryCode ?? 'IN');
  return (
    <Card>
      <CardHeader title={t.profile} />
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setBusy(true);
          try {
            const updated = await api.me.update({ name: name.trim(), countryCode: country });
            qc.setQueryData(qk.me, updated);
            toast.success(t.profileSaved);
          } catch (err) {
            toast.error(errorMessage(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label={t.yourName} htmlFor="profile-name" hint={t.yourNameHint}>
          <Input
            id="profile-name"
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
          />
        </Field>
        <Field label={t.country} htmlFor="profile-country">
          <Select id="profile-country" value={country} onChange={(e) => setCountry(e.target.value)}>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Button
          type="submit"
          className="self-start"
          loading={busy}
          disabled={!dirty || !name.trim()}
        >
          {t.saveProfile}
        </Button>
      </form>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <span className="min-w-0">
          <span className="block font-semibold text-ink">{t.language}</span>
          <span className="block text-caption text-ink-muted">{t.languageHint}</span>
        </span>
        <LanguageSwitcher tone="light" signedIn />
      </div>
    </Card>
  );
}

function SignInMethods({ me }: { me: Me }) {
  const tAll = useAccountT();
  const t = tAll.account;
  const [adding, setAdding] = useState<'PHONE' | 'EMAIL' | null>(null);
  const phone = me.identifiers.find((i) => i.type === 'PHONE');
  const email = me.identifiers.find((i) => i.type === 'EMAIL');
  const rows = [
    { type: 'PHONE' as const, Icon: Phone, label: tAll.common.phone, id: phone },
    { type: 'EMAIL' as const, Icon: Mail, label: tAll.common.email, id: email },
  ];
  return (
    <Card>
      <CardHeader title={t.signInMethods} description={t.signInMethodsBody} />
      <ul className="flex flex-col divide-y divide-border">
        {rows.map((r) => (
          <li key={r.type} className="flex items-center gap-3 py-3">
            <r.Icon className="size-5 text-forest-700" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-caption text-ink-muted">{r.label}</span>
              <span className="block font-semibold text-ink" dir="ltr">
                {r.id
                  ? r.type === 'PHONE'
                    ? maskPhone(r.id.value)
                    : maskEmail(r.id.value)
                  : t.notAdded}
              </span>
            </span>
            {r.id ? (
              <Badge tone={r.id.verified ? 'success' : 'warning'}>
                {r.id.verified ? t.verified : t.unverified}
              </Badge>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAdding(r.type)}
              data-testid={`change-${r.type.toLowerCase()}`}
            >
              {r.id ? t.change : t.add}
            </Button>
          </li>
        ))}
      </ul>
      {adding ? <IdentifierDialog type={adding} onClose={() => setAdding(null)} /> : null}
    </Card>
  );
}

function IdentifierDialog({ type, onClose }: { type: 'PHONE' | 'EMAIL'; onClose: () => void }) {
  const tAll = useAccountT();
  const t = tAll.account;
  const qc = useQueryClient();
  const [country, setCountry] = useState('IN');
  const [value, setValue] = useState('');
  const [challenge, setChallenge] = useState<AddIdentifierResponse | null>(null);
  const [newCode, setNewCode] = useState('');
  const [currentCode, setCurrentCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setError(null);
    let identifier = value.trim();
    if (type === 'PHONE') {
      const r = normalizePhone(identifier, country);
      if (!r.ok) return setError(fmt(t.invalidPhoneIn, { country: countryByCode(country).name }));
      identifier = r.e164;
    } else if (!EmailSchema.safeParse(identifier).success) return setError(t.invalidEmail);
    setBusy(true);
    try {
      setChallenge(
        await api.me.addIdentifier({
          type,
          identifier,
          ...(type === 'PHONE' ? { countryCode: country } : {}),
        }),
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (!challenge) return;
    setBusy(true);
    setError(null);
    try {
      const me = await api.me.verifyIdentifier({
        newChallengeId: challenge.newChallenge.challengeId,
        newCode: newCode.trim(),
        currentChallengeId: challenge.currentChallenge.challengeId,
        currentCode: currentCode.trim(),
      });
      qc.setQueryData(qk.me, me);
      toast.success(type === 'PHONE' ? t.phoneUpdated : t.emailUpdated);
      onClose();
    } catch (e) {
      setError(
        isApiError(e) && e.status === 409
          ? type === 'PHONE'
            ? t.numberTaken
            : t.emailTaken
          : errorMessage(e),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(v) => !v && !busy && onClose()}
      title={challenge ? t.enterBothCodes : type === 'PHONE' ? t.newPhone : t.newEmail}
      description={
        challenge
          ? fmt(t.codesSent, {
              newDest: challenge.newChallenge.destination,
              currentDest: challenge.currentChallenge.destination,
            })
          : type === 'PHONE'
            ? t.willSendPhone
            : t.willSendEmail
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {tAll.common.cancel}
          </Button>
          {challenge ? (
            <Button
              variant="dark"
              loading={busy}
              disabled={!/^\d{4,8}$/.test(newCode.trim()) || !/^\d{4,8}$/.test(currentCode.trim())}
              onClick={verify}
            >
              {t.verifySave}
            </Button>
          ) : (
            <Button variant="dark" loading={busy} disabled={!value.trim()} onClick={send}>
              {t.sendCodes}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {!challenge ? (
          type === 'PHONE' ? (
            <Field label={tAll.common.mobileNumber} htmlFor="new-phone">
              <PhoneInput
                id="new-phone"
                country={country}
                onCountry={setCountry}
                value={value}
                onChange={setValue}
                autoFocus
              />
            </Field>
          ) : (
            <Field label={tAll.common.email} htmlFor="new-email">
              <Input
                id="new-email"
                type="email"
                autoComplete="email"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                autoFocus
              />
            </Field>
          )
        ) : (
          <>
            <CodeField
              id="code-new"
              label={fmt(t.codeSentTo, { dest: challenge.newChallenge.destination })}
              value={newCode}
              onChange={setNewCode}
              devCode={challenge.newChallenge.devCode}
            />
            <CodeField
              id="code-current"
              label={fmt(t.codeSentTo, { dest: challenge.currentChallenge.destination })}
              value={currentCode}
              onChange={setCurrentCode}
              devCode={challenge.currentChallenge.devCode}
            />
          </>
        )}
        {error ? (
          <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-small text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}

function CodeField({
  id,
  label,
  value,
  onChange,
  devCode,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  devCode?: string;
}) {
  return (
    <Field label={label} htmlFor={id}>
      <div className="flex gap-2">
        <Input
          id={id}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={8}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
          className="tracking-[0.3em]"
        />
        {devCode ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChange(devCode)}
            className="flex-none"
            data-dev-only
          >
            <KeyRound className="size-4" aria-hidden /> Dev {devCode}
          </Button>
        ) : null}
      </div>
    </Field>
  );
}

function Team({
  orgId,
  orgName,
  myRole,
  myId,
  canManage,
}: {
  orgId: string;
  orgName: string;
  myRole: string;
  myId: string;
  canManage: boolean;
}) {
  const tAll = useAccountT();
  const t = tAll.account;
  const { date } = useFormat();
  const qc = useQueryClient();
  const members = useQuery({
    queryKey: ['members', orgId],
    queryFn: () => api.orgs.members(orgId),
  });
  const roles = useQuery({
    queryKey: ['roles', 'ORGANIZATION'],
    queryFn: () => api.orgs.roles('ORGANIZATION'),
    staleTime: 10 * 60_000,
    enabled: canManage,
  });
  const [inviteOpen, setInviteOpen] = useState(false);
  const [removing, setRemoving] = useState<{ userId: string; name: string } | null>(null);
  const refresh = () => void qc.invalidateQueries({ queryKey: ['members', orgId] });
  const roleNames = useT('common').roles as Record<string, string>;
  const roleName = (code: string) =>
    roleNames[code] ??
    roles.data?.find((r) => r.code === code)?.name ??
    code.replace(/^ORG_/, '').replace(/_/g, ' ').toLowerCase();

  return (
    <Card>
      <CardHeader
        title={t.team}
        description={fmt(t.teamBody, { org: orgName })}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setInviteOpen(true)} data-testid="invite">
              <UserPlus className="size-4" aria-hidden /> {t.invite}
            </Button>
          ) : null
        }
      />
      {members.isPending ? (
        <LoadingBlock rows={3} />
      ) : members.isError ? (
        isApiError(members.error) && members.error.status === 403 ? (
          <p className="text-small text-ink-muted">
            {fmt(t.teamHidden, { role: roleName(myRole) })}
          </p>
        ) : (
          <ErrorState error={members.error} onRetry={() => members.refetch()} />
        )
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-border">
            {members.data.members.map((m) => {
              const contact =
                m.identifiers.find((i) => i.type === 'EMAIL')?.value ??
                m.identifiers.find((i) => i.type === 'PHONE')?.value;
              const me = m.userId === myId;
              return (
                <li key={m.userId} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink">
                      {m.name ?? t.invitedUser}
                      {me ? <span className="font-normal text-ink-muted"> {t.you}</span> : null}
                    </span>
                    <span className="block truncate text-caption text-ink-muted" dir="ltr">
                      {contact
                        ? contact.includes('@')
                          ? maskEmail(contact)
                          : maskPhone(contact)
                        : '—'}
                    </span>
                  </span>
                  {canManage && !me && roles.data ? (
                    <>
                      <label htmlFor={`role-${m.userId}`} className="sr-only">
                        {fmt(t.roleFor, { name: m.name ?? t.member })}
                      </label>
                      <Select
                        id={`role-${m.userId}`}
                        className="h-9 w-auto min-w-36"
                        value={m.roleCode}
                        onChange={async (e) => {
                          try {
                            await api.orgs.updateMember(orgId, m.userId, e.target.value);
                            refresh();
                            toast.success(t.roleUpdated);
                          } catch (err) {
                            toast.error(errorMessage(err));
                          }
                        }}
                      >
                        {roles.data.map((r) => (
                          <option key={r.code} value={r.code}>
                            {r.name}
                          </option>
                        ))}
                      </Select>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        aria-label={`${tAll.common.remove} ${m.name ?? t.member}`}
                        onClick={() =>
                          setRemoving({ userId: m.userId, name: m.name ?? t.thisMember })
                        }
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </>
                  ) : (
                    <Badge tone="neutral">{roleName(m.roleCode)}</Badge>
                  )}
                </li>
              );
            })}
          </ul>
          {members.data.invitations.length ? (
            <>
              <h3 className="mt-4 mb-1 text-label font-semibold text-ink-muted uppercase">
                {t.pendingInvites}
              </h3>
              <ul className="flex flex-col divide-y divide-border">
                {members.data.invitations.map((inv) => (
                  <li key={inv.id} className="flex items-center gap-3 py-2.5 text-small">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink" dir="ltr">
                        {inv.identifierType === 'EMAIL'
                          ? maskEmail(inv.identifier)
                          : maskPhone(inv.identifier)}
                      </span>
                      <span className="text-caption text-ink-muted">
                        {fmt(t.expires, {
                          role: roleName(inv.roleCode),
                          date: date(inv.expiresAt),
                        })}
                      </span>
                    </span>
                    {canManage ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          try {
                            await api.orgs.revokeInvitation(orgId, inv.id);
                            refresh();
                            toast.success(t.invitationRevoked);
                          } catch (e) {
                            toast.error(errorMessage(e));
                          }
                        }}
                      >
                        {t.revoke}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}
      {inviteOpen ? (
        <InviteDialog
          orgId={orgId}
          roles={roles.data ?? []}
          onClose={() => setInviteOpen(false)}
          onDone={refresh}
        />
      ) : null}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(v) => !v && setRemoving(null)}
        title={fmt(t.removeTitle, { name: removing?.name ?? '' })}
        description={t.removeBody}
        confirmLabel={tAll.common.remove}
        danger
        onConfirm={async () => {
          await api.orgs.removeMember(orgId, removing!.userId);
          refresh();
          toast.success(t.memberRemoved);
        }}
      />
    </Card>
  );
}

function InviteDialog({
  orgId,
  roles,
  onClose,
  onDone,
}: {
  orgId: string;
  roles: { code: string; name: string }[];
  onClose: () => void;
  onDone: () => void;
}) {
  const tAll = useAccountT();
  const t = tAll.account;
  const [mode, setMode] = useState<'PHONE' | 'EMAIL'>('EMAIL');
  const [country, setCountry] = useState('IN');
  const [value, setValue] = useState('');
  const [role, setRole] = useState(
    roles.find((r) => r.code === 'DENTIST')?.code ?? roles[0]?.code ?? 'DENTIST',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog
      open
      onOpenChange={(v) => !v && !busy && onClose()}
      title={t.inviteTitle}
      description={t.inviteBody}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {tAll.common.cancel}
          </Button>
          <Button
            variant="dark"
            loading={busy}
            disabled={!value.trim()}
            onClick={async () => {
              setError(null);
              let identifier = value.trim();
              if (mode === 'PHONE') {
                const r = normalizePhone(identifier, country);
                if (!r.ok) return setError(t.invalidPhone);
                identifier = r.e164;
              } else if (!EmailSchema.safeParse(identifier).success)
                return setError(t.invalidEmail);
              setBusy(true);
              try {
                const r = await api.orgs.invite(orgId, {
                  type: mode,
                  identifier,
                  roleCode: role,
                  ...(mode === 'PHONE' ? { countryCode: country } : {}),
                });
                toast.success(r.result === 'LINKED' ? t.addedToTeam : t.invitationSent);
                onDone();
                onClose();
              } catch (e) {
                setError(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {t.sendInvite}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex gap-2" role="radiogroup" aria-label={t.inviteBy}>
          {(['EMAIL', 'PHONE'] as const).map((m) => (
            <Button
              key={m}
              size="sm"
              variant={mode === m ? 'dark' : 'secondary'}
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
            >
              {m === 'EMAIL' ? tAll.common.email : tAll.common.phone}
            </Button>
          ))}
        </div>
        {mode === 'PHONE' ? (
          <Field label={tAll.common.mobileNumber} htmlFor="invite-phone">
            <PhoneInput
              id="invite-phone"
              country={country}
              onCountry={setCountry}
              value={value}
              onChange={setValue}
            />
          </Field>
        ) : (
          <Field label={tAll.common.email} htmlFor="invite-email">
            <Input
              id="invite-email"
              type="email"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </Field>
        )}
        <Field label={t.role} htmlFor="invite-role">
          <Select id="invite-role" value={role} onChange={(e) => setRole(e.target.value)}>
            {(roles.length ? roles : [{ code: 'DENTIST', name: t.dentist }]).map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </Select>
        </Field>
        {error ? (
          <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-small text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}

function Security() {
  const tAll = useAccountT();
  const t = tAll.account;
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <CardHeader title={t.security} />
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => void signOut(false)}>
          <LogOut className="size-4 rtl:-scale-x-100" aria-hidden /> {tAll.common.signOut}
        </Button>
        <Button variant="secondary" onClick={() => setOpen(true)} data-testid="signout-all">
          {t.signOutAll}
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t.signOutEverywhereTitle}
        description={t.signOutEverywhereBody}
        confirmLabel={t.signOutEverywhere}
        onConfirm={() => signOut(true)}
      />
    </Card>
  );
}

interface Blocker {
  organizationId: string;
  organizationName: string;
  activeCases: number;
  otherMembers: number;
}

/**
 * Account deletion (DPDP / GDPR): scheduled after a grace period, cancellable;
 * last owners hand their practice over first. Also rendered by the public
 * /delete-account page (Play Data-safety URL) after an inline OTP sign-in.
 */
export function DeleteAccount({
  myId,
  afterDeleteHref = '/login',
}: {
  myId: string;
  afterDeleteHref?: string;
}) {
  const t = useAccountT().account;
  const { date } = useFormat();
  const qc = useQueryClient();
  const status = useDeletionStatus();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockers, setBlockers] = useState<Blocker[]>([]);
  const [transfers, setTransfers] = useState<Record<string, string>>({});
  const refresh = (d?: DeletionStatus) =>
    d
      ? qc.setQueryData(['me', 'deletion'], d)
      : void qc.invalidateQueries({ queryKey: ['me', 'deletion'] });
  const req = status.data?.request;
  const pending = req?.status === 'REQUESTED';
  const graceDays = status.data?.graceDays ?? 30;
  const known = blockers.length ? blockers : (status.data?.blockers ?? []);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const list = Object.entries(transfers)
        .filter(([, to]) => !!to)
        .map(([organizationId, toUserId]) => ({ organizationId, toUserId }));
      const d = await api.me.requestDeletion({
        ...(reason.trim() ? { reason: reason.trim() } : {}),
        ...(list.length ? { transfers: list } : {}),
      });
      refresh(d);
      setOpen(false);
      toast.success(
        fmt(t.deletionScheduledToast, {
          date: d.request ? date(d.request.scheduledFor) : fmt(t.daysFromNow, { days: graceDays }),
        }),
      );
      // Sessions end; signing in again inside the grace period lets the user cancel.
      await signOut(true, afterDeleteHref);
    } catch (e) {
      const details = isApiError(e)
        ? (e.details as { code?: string; blockers?: Blocker[] } | undefined)
        : undefined;
      if (isApiError(e) && e.status === 409 && details?.code === 'LAST_OWNER') {
        setBlockers(details.blockers ?? []);
        setError(t.lastOwner);
      } else setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="border-danger/30">
      <CardHeader title={t.deleteTitle} description={fmt(t.deleteBody, { days: graceDays })} />
      {status.isPending ? (
        <LoadingBlock rows={1} />
      ) : pending && req ? (
        <div className="flex flex-col gap-3">
          <p role="status" className="rounded-md bg-warning-bg px-3 py-2 text-small text-warning">
            {fmt(t.deletionScheduled, { date: date(req.scheduledFor) })}
          </p>
          <Button
            variant="secondary"
            className="self-start"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                refresh(await api.me.cancelDeletion());
                toast.success(t.deletionCancelled);
              } catch (e) {
                toast.error(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {t.keepMyAccount}
          </Button>
        </div>
      ) : (
        <Button
          variant="danger"
          className="self-start"
          onClick={() => setOpen(true)}
          data-testid="delete-account"
        >
          <Trash2 className="size-4" aria-hidden /> {t.deleteTitle}
        </Button>
      )}
      <Dialog
        open={open}
        onOpenChange={(v) => !busy && setOpen(v)}
        title={t.deleteDialogTitle}
        description={fmt(t.deleteDialogBody, { days: graceDays })}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              {t.keepAccount}
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={submit}
              disabled={known.some((b) => b.otherMembers > 0 && !transfers[b.organizationId])}
            >
              {t.deleteAccount}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {known.map((b) => (
            <TransferPicker
              key={b.organizationId}
              blocker={b}
              myId={myId}
              value={transfers[b.organizationId] ?? ''}
              onChange={(v) => setTransfers((t) => ({ ...t, [b.organizationId]: v }))}
            />
          ))}
          <Field label={t.whyLeaving} htmlFor="delete-reason">
            <Textarea
              id="delete-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
            />
          </Field>
          {error ? (
            <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-small text-danger">
              {error}
            </p>
          ) : null}
        </div>
      </Dialog>
    </Card>
  );
}

function TransferPicker({
  blocker,
  myId,
  value,
  onChange,
}: {
  blocker: Blocker;
  myId: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const t = useAccountT().account;
  const locale = useLocale();
  const members = useQuery({
    queryKey: ['members', blocker.organizationId],
    queryFn: () => api.orgs.members(blocker.organizationId),
  });
  const others = (members.data?.members ?? []).filter((m) => m.userId !== myId);
  return (
    <div className="rounded-card border border-border bg-card p-3">
      <p className="text-small font-semibold text-ink">{blocker.organizationName}</p>
      <p className="text-caption text-ink-muted">
        {plural(locale, blocker.activeCases, t.activeCases)} ·{' '}
        {plural(locale, blocker.otherMembers, t.otherMembers)}
      </p>
      {blocker.otherMembers > 0 ? (
        <Field label={t.makeOwner} htmlFor={`transfer-${blocker.organizationId}`} className="mt-2">
          <Select
            id={`transfer-${blocker.organizationId}`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          >
            <option value="">{t.chooseTeammate}</option>
            {others.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name ?? m.identifiers[0]?.value ?? m.userId}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <p className="mt-2 text-caption text-ink-muted">{t.onlyMember}</p>
      )}
    </div>
  );
}

/** Personal data export (ZIP) + marketing consent. */
/**
 * Notification preferences (Phase 4, same as the app): push / e-mail on-off and the
 * WhatsApp opt-in, which the API records as an append-only consent (who, when, where).
 */
function NotificationPrefs() {
  const tAll = useAccountT();
  const t = tAll.account;
  const qc = useQueryClient();
  const key = ['me', 'notification-preferences'];
  const prefs = useQuery({ queryKey: key, queryFn: () => api.me.notificationPreferences() });
  const [busy, setBusy] = useState<keyof NotificationPreferences | null>(null);
  async function set(field: 'push' | 'email' | 'whatsapp', value: boolean) {
    setBusy(field);
    try {
      const body: UpdateNotificationPreferencesRequest = { [field]: value, source: 'web' };
      qc.setQueryData(key, await api.me.updateNotificationPreferences(body));
      if (field === 'whatsapp') toast.success(value ? t.whatsappOn : t.whatsappOff);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }
  const p = prefs.data;
  const rows: {
    field: 'push' | 'email' | 'whatsapp';
    Icon: typeof Bell;
    title: string;
    detail: string;
    disabled?: boolean;
  }[] = p
    ? [
        {
          field: 'push',
          Icon: Bell,
          title: t.push,
          detail: t.pushDetail,
        },
        {
          field: 'email',
          Icon: Mail,
          title: tAll.common.email,
          detail: t.emailDetail,
        },
        {
          field: 'whatsapp',
          Icon: MessageCircle,
          title: t.whatsapp,
          detail:
            p.whatsappBlockedReason ??
            fmt(t.whatsappDetail, { phone: p.whatsappPhone ?? t.yourVerifiedNumber }),
          disabled: !!p.whatsappBlockedReason && !p.whatsapp,
        },
      ]
    : [];
  return (
    <Card>
      <CardHeader title={t.notifications} description={t.notificationsBody} />
      {prefs.isPending ? (
        <LoadingBlock rows={3} />
      ) : prefs.isError || !p ? (
        <ErrorState error={prefs.error} onRetry={() => prefs.refetch()} />
      ) : (
        <div className="flex flex-col gap-4">
          {rows.map(({ field, Icon, title, detail, disabled }) => (
            <div key={field} className="flex items-center gap-3">
              <Icon className="size-5 flex-none text-forest-700" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink">{title}</span>
                <span className="block text-caption text-ink-muted">{detail}</span>
              </span>
              <Switch
                label={title}
                checked={p[field]}
                disabled={disabled || busy !== null}
                onCheckedChange={(v) => void set(field, v)}
                id={`pref-${field}`}
              />
            </div>
          ))}
          <p className="text-caption text-ink-muted">{t.whatsappConsent}</p>
        </div>
      )}
    </Card>
  );
}

function YourData() {
  const t = useAccountT().account;
  const { date } = useFormat();
  const qc = useQueryClient();
  const latest = useLatestExport();
  const consents = useConsents();
  const [busy, setBusy] = useState(false);
  const ex = latest.data?.export ?? null;
  const queued = ex?.status === 'QUEUED';
  const marketing = consents.data?.current.find((c) => c.kind === 'MARKETING')?.granted ?? false;
  return (
    <Card>
      <CardHeader title={t.yourData} description={t.yourDataBody} />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            loading={busy || queued}
            onClick={async () => {
              setBusy(true);
              try {
                const started = await api.me.exportData();
                qc.setQueryData(['me', 'export'], { export: started });
              } catch (e) {
                toast.error(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
            data-testid="export-data"
          >
            <Download className="size-4" aria-hidden /> {queued ? t.preparingExport : t.exportData}
          </Button>
          {ex?.status === 'READY' && ex.downloadUrl ? (
            <Button
              variant="ghost"
              onClick={async () => {
                // Links last 15 minutes: fetch a fresh one at click time.
                const fresh = await api.me.exportStatus(ex.id).catch(() => ex);
                if (fresh.downloadUrl)
                  downloadUrl(fresh.downloadUrl, `dentacarve-data-${ex.id.slice(-6)}.zip`);
                else toast.error(t.exportExpired);
              }}
            >
              {t.downloadZip}
              {ex.sizeBytes ? ` · ${formatFileSize(ex.sizeBytes)}` : ''}
            </Button>
          ) : null}
        </div>
        {ex ? (
          <p className="text-caption text-ink-muted" aria-live="polite">
            {ex.status === 'READY'
              ? `${fmt(t.exportReady, { date: date(ex.createdAt) })}${ex.expiresAt ? fmt(t.exportExpires, { date: date(ex.expiresAt) }) : ''}`
              : ex.status === 'FAILED'
                ? ex.error
                  ? fmt(t.exportFailedWith, { error: ex.error })
                  : t.exportFailed
                : ex.status === 'EXPIRED'
                  ? t.lastExportExpired
                  : t.preparingYourExport}
          </p>
        ) : null}
        <label className="flex items-start gap-3 text-small text-ink">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-forest-700"
            checked={marketing}
            disabled={consents.isPending}
            onChange={async (e) => {
              try {
                const r = await api.me.consents({
                  consents: [{ kind: 'MARKETING', granted: e.target.checked }],
                  source: 'settings',
                });
                qc.setQueryData(['me', 'consents'], r);
              } catch (err) {
                toast.error(errorMessage(err));
              }
            }}
          />
          <span>
            {t.marketingOptIn}
            <span className="block text-caption text-ink-muted">{t.marketingHint}</span>
          </span>
        </label>
        {consents.data ? (
          <p className="text-caption text-ink-muted">
            {t.acceptedTerms.split(/(\{\w+\})/).map((part, i) =>
              part === '{terms}' ? (
                <a key={i} href="/terms">
                  {t.termsLink}
                </a>
              ) : part === '{privacy}' ? (
                <a key={i} href="/privacy">
                  {t.privacyLink}
                </a>
              ) : (
                fmt(part, {
                  termsVersion:
                    consents.data.current.find((c) => c.kind === 'TERMS')?.version ?? '—',
                  privacyVersion:
                    consents.data.current.find((c) => c.kind === 'PRIVACY')?.version ?? '—',
                })
              ),
            )}
          </p>
        ) : null}
      </div>
    </Card>
  );
}

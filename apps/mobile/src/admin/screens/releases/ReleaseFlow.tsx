import { useState } from 'react';
import { Button, Text } from '../../../components/ui';
import { Note, Sheet } from '../../kit';

const OTA_STEPS = [
  'Merge to main, run the ota-publish workflow (channel, rollout %).',
  'The release appears here as a draft or live at the chosen %.',
  'Watch Monitoring for errors, then step up 20, 40, 60, 80, 100.',
  'Something wrong: Pause (stops spreading) or Roll back (previous release at 100%).',
];
const STORE_STEPS = [
  'Run native-ios / native-android. The runtime version changes, so older updates never reach it.',
  'post-native-release records the build in the gate as not yet live.',
  'Once Apple / Google approve it, switch on "Latest build is live in the store". Users get the soft prompt.',
  'Only if old builds must stop working, raise the minimum supported build.',
];

function Steps({ title, steps }: { title: string; steps: string[] }) {
  return (
    <>
      <Text variant="body" weight="700">
        {title}
      </Text>
      {steps.map((s, i) => (
        <Text key={s} variant="small">
          {`${i + 1}. ${s}`}
        </Text>
      ))}
    </>
  );
}

export function ReleaseFlow() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        label="How a change reaches phones"
        size="md"
        variant="ghost"
        onPress={() => setOpen(true)}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title="Release flow">
        <Steps title="JS, screens or copy only: OTA" steps={OTA_STEPS} />
        <Steps
          title="Native change (new module, permission, SDK): store build"
          steps={STORE_STEPS}
        />
        <Note>
          Version shown in the app: 1.4.0 · build 45 · OTA 7 · production = store version, native
          build number, OTA number in this runtime, channel.
        </Note>
      </Sheet>
    </>
  );
}

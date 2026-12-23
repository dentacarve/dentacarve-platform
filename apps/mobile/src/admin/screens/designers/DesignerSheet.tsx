import { useState } from 'react';
import { Platform } from 'react-native';
import {
  minorDigits,
  type DesignerProfileDto,
  type UpsertDesignerProfileRequest,
} from '@dd/shared';
import { TextField } from '../../../components/ui';
import { ConfirmSheet, Note, SwitchRow, Two, useAction } from '../../kit';
import { adminApi } from '../../session';
import { hm, parseTime } from './time';

const TIME_KEYS = Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default';

/** Edit one designer. Mounted per opened form, so the fields start from the saved profile. */
export function DesignerSheet({ p, onClose }: { p: DesignerProfileDto; onClose: () => void }) {
  const { run } = useAction();
  // The payout currency's own decimals (JPY has none, KWD three).
  const per = 10 ** minorDigits(p.payoutCurrency ?? 'USD');
  const savedRate =
    p.rateCard?.defaultPerCreditMinor == null ? '' : String(p.rateCard.defaultPerCreditMinor / per);
  const [skills, setSkills] = useState(p.skills.join(', '));
  const [start, setStart] = useState(hm(p.shiftStartMinute));
  const [end, setEnd] = useState(hm(p.shiftEndMinute));
  const [max, setMax] = useState(String(p.maxActiveCases));
  const [perDay, setPerDay] = useState(p.capacityPerDay == null ? '' : String(p.capacityPerDay));
  const [rate, setRate] = useState(savedRate);
  const [timeZone, setTimeZone] = useState(p.timeZone);
  const [isFreelancer, setFreelancer] = useState(p.isFreelancer);
  const [active, setActive] = useState(p.active);

  const skillList = [
    ...new Set(
      skills
        .split(',')
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean),
    ),
  ];
  const shiftStart = parseTime(start, 1439);
  const shiftEnd = parseTime(end, 1440);
  const maxCases = /^\d+$/.test(max.trim()) ? Number(max) : NaN;
  const capacity = perDay.trim() ? (/^\d+$/.test(perDay.trim()) ? Number(perDay) : NaN) : null;
  const rateText = rate.trim().replace(',', '.');
  const rateOk = !rateText || /^\d+(\.\d{1,2})?$/.test(rateText);
  const errors = {
    skills: skillList.length > 50 ? 'At most 50 skills' : null,
    start: shiftStart === undefined ? 'Use a time like 09:00' : null,
    end: shiftEnd === undefined ? 'Use a time like 18:00' : null,
    max: maxCases >= 1 && maxCases <= 100 ? null : 'A number from 1 to 100',
    perDay: capacity === null || capacity >= 1 ? null : 'A number from 1',
    rate: rateOk ? null : 'An amount like 12.50',
    timeZone: timeZone.trim() ? null : 'Enter a time zone',
  };

  const save = (reason: string) => {
    const body: UpsertDesignerProfileRequest = {
      skills: skillList,
      isFreelancer,
      shiftStartMinute: shiftStart,
      shiftEndMinute: shiftEnd,
      capacityPerDay: capacity,
      maxActiveCases: maxCases,
      rateCard:
        rate === savedRate
          ? p.rateCard
          : {
              byCaseType: p.rateCard?.byCaseType ?? {},
              defaultPerCreditMinor: Math.round(Number(rateText) * per),
            },
      active,
      timeZone: timeZone.trim(),
    };
    return run(
      'save',
      () =>
        adminApi().http.request<DesignerProfileDto>(
          'PUT',
          `/v1/admin/designers/${encodeURIComponent(p.userId)}`,
          { body: { ...body, reason } },
        ),
      {
        success: 'Designer saved',
        invalidate: [
          ['admin', 'designers'],
          ['admin', 'kpis'],
        ],
        rethrow: true,
      },
    );
  };

  return (
    <ConfirmSheet
      open
      onClose={onClose}
      title={`Edit ${p.name ?? 'designer'}`}
      description="Changes affect new assignments. Cases already assigned stay with the designer."
      confirmLabel="Save"
      disabled={Object.values(errors).some(Boolean)}
      onConfirm={save}
    >
      <TextField
        label="Skills"
        value={skills}
        onChangeText={setSkills}
        error={errors.skills}
        autoCapitalize="characters"
        autoCorrect={false}
        multiline
        multilineHeight={84}
      />
      <Note>Comma separated, e.g. CROWN_BRIDGE, IMPLANT</Note>
      <Two>
        <TextField
          label="Shift start"
          value={start}
          onChangeText={setStart}
          error={errors.start}
          placeholder="09:00"
          keyboardType={TIME_KEYS}
          maxLength={5}
        />
        <TextField
          label="Shift end"
          value={end}
          onChangeText={setEnd}
          error={errors.end}
          placeholder="18:00"
          keyboardType={TIME_KEYS}
          maxLength={5}
        />
      </Two>
      <Two>
        <TextField
          label="Max active cases"
          value={max}
          onChangeText={setMax}
          error={errors.max}
          keyboardType="number-pad"
          maxLength={3}
        />
        <TextField
          label="Cases per day"
          value={perDay}
          onChangeText={setPerDay}
          error={errors.perDay}
          placeholder="No limit"
          keyboardType="number-pad"
          maxLength={4}
        />
      </Two>
      <Two>
        <TextField
          label={`Rate per credit (${p.payoutCurrency ?? 'USD'})`}
          value={rate}
          onChangeText={setRate}
          error={errors.rate}
          placeholder="0"
          keyboardType="decimal-pad"
          maxLength={10}
        />
        <TextField
          label="Time zone"
          value={timeZone}
          onChangeText={setTimeZone}
          error={errors.timeZone}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={64}
        />
      </Two>
      <SwitchRow label="Freelancer" value={isFreelancer} onChange={setFreelancer} />
      <SwitchRow label="Active (receives cases)" value={active} onChange={setActive} />
    </ConfirmSheet>
  );
}

import { useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useQueryClient } from '@tanstack/react-query';
import type { ExpenseImportResult } from '@dd/shared';
import { Button, TextField } from '../../../components/ui';
import { titleCase } from '../../format';
import { KV, Note, Section, Sheet, toast } from '../../kit';
import { useSheetAction } from '../finance/hooks';
import { EXPENSES, expensesApi } from './api';

const MAX_BYTES = 5_000_000;
const ERRORS_SHOWN = 20;
/** A whole file in a text box makes the keyboard crawl, so a picked file is only named. */
type Source = { from: 'text'; csv: string } | { from: 'file'; csv: string; name: string };

/** Check a CSV first, then import it. Importing the same rows again adds nothing. */
export function ImportSheet({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { run, busy, error } = useSheetAction();
  const [src, setSrc] = useState<Source>({ from: 'text', csv: '' });
  const [preview, setPreview] = useState<ExpenseImportResult | null>(null);
  const use = (s: Source) => {
    setSrc(s);
    setPreview(null);
  };

  const pick = async () => {
    const r = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      copyToCacheDirectory: true,
      multiple: false,
    });
    const a = r.canceled ? undefined : r.assets[0];
    if (!a) return;
    const file = new File(a.uri);
    if ((a.size || file.size || 0) > MAX_BYTES) throw new Error('The file is larger than 5 MB.');
    if (!/\.(csv|txt)$/i.test(a.name) && !/csv|text/i.test(a.mimeType ?? ''))
      throw new Error('Choose a CSV file. From Excel or Sheets, export as CSV first.');
    use({ from: 'file', csv: await file.text(), name: a.name });
  };
  const send = async () => {
    if (!preview) {
      setPreview(await expensesApi.importCsv(src.csv, true));
      return;
    }
    const res = await expensesApi.importCsv(src.csv, false);
    await qc.invalidateQueries({ queryKey: EXPENSES });
    toast(
      `Imported ${res.created} expense${res.created === 1 ? '' : 's'}${
        res.skipped ? `, ${res.skipped} already present, skipped` : ''
      }`,
    );
    onClose();
  };

  return (
    <Sheet
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      title="Import expenses from CSV"
      description="Columns: date, category, item, vendor_or_detail, amount, currency, paid_by, payment_mode, reimbursable, notes, status, due_date. An empty paid_by imports as pending."
      footer={
        <>
          {error ? <Note tone="danger">{error}</Note> : null}
          <Button
            label={
              preview
                ? `Import ${preview.created} row${preview.created === 1 ? '' : 's'}`
                : 'Preview'
            }
            loading={busy === 'send'}
            disabled={preview ? !preview.created : !src.csv.trim()}
            onPress={() => void run('send', send)}
          />
        </>
      }
    >
      <Button
        label={src.from === 'file' ? `File: ${src.name}` : 'Choose CSV file'}
        size="md"
        variant="ghost"
        onPress={() => void run('pick', pick)}
      />
      {src.from === 'file' ? (
        <Button
          label="Paste text instead"
          size="md"
          variant="ghost"
          onPress={() => use({ from: 'text', csv: '' })}
        />
      ) : (
        <TextField
          label="Or paste CSV"
          multiline
          multilineHeight={140}
          autoCapitalize="none"
          autoCorrect={false}
          value={src.csv}
          onChangeText={(csv) => use({ from: 'text', csv })}
        />
      )}
      {preview ? (
        <Section title="Preview">
          <KV label="New" value={preview.created} />
          <KV label="Already imported" value={preview.skipped} />
          <KV label="With errors" value={preview.errors.length} />
          {preview.newOptions.length ? (
            <Note>
              {`New options: ${preview.newOptions
                .map((o) => `${o.label} (${titleCase(o.field).toLowerCase()})`)
                .join(', ')}`}
            </Note>
          ) : null}
          {preview.errors.slice(0, ERRORS_SHOWN).map((x, i) => (
            <Note key={i} tone="danger">{`Line ${x.line}: ${x.message}`}</Note>
          ))}
          {preview.errors.length > ERRORS_SHOWN ? (
            <Note>{`and ${preview.errors.length - ERRORS_SHOWN} more`}</Note>
          ) : null}
        </Section>
      ) : null}
    </Sheet>
  );
}

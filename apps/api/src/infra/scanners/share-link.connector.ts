/**
 * Generic "import from share link / email-in" connector — real HTTP, no vendor
 * account needed. Works for any link that serves the file itself: Dexis /
 * Carestream (CS Connect / DEXIS IS) download links, Medit "download" links,
 * Dropbox / Google Drive / WeTransfer direct links, a lab's own server.
 *
 * Safety (the URL comes from a customer, so this is an SSRF surface):
 *  - https only in production; host must resolve to public addresses only
 *    (loopback/private/link-local refused in production; allowed in dev/test so
 *    local fixtures work);
 *  - redirects followed manually (max 3), every hop re-checked;
 *  - streamed with a byte cap, timeout, and HTML pages refused (a "share page"
 *    is not a file).
 * Email-in is push-only: a mail provider's inbound webhook posts the message to
 * /v1/integrations/email-in/:token (see IntegrationsService.emailIn).
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { randomBytes } from 'node:crypto';
import type {
  ConnectedAccount,
  ConnectionContext,
  ConnectorStaticInfo,
  ExternalOrder,
  ExternalScanFile,
  FetchedFile,
  ListResult,
  ScannerConnector,
} from './connector';

export class ShareLinkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ShareLinkError';
  }
}

/** Rewrite well-known share pages to their direct-download form. */
export function directDownloadUrl(raw: string): string {
  const u = new URL(raw);
  const host = u.hostname.toLowerCase();
  if (host.endsWith('dropbox.com')) {
    u.searchParams.delete('dl');
    u.searchParams.set('dl', '1');
    return u.toString();
  }
  if (host === 'drive.google.com') {
    const m = u.pathname.match(/\/file\/d\/([^/]+)/);
    if (m) return `https://drive.google.com/uc?export=download&id=${m[1]}`;
  }
  return u.toString();
}

export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number) as [number, number];
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  const x = ip.toLowerCase();
  if (x.startsWith('::ffff:')) return isPrivateAddress(x.slice(7));
  return (
    x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80')
  );
}

export interface ShareFetchOptions {
  production: boolean;
  maxBytes: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  resolve?: (host: string) => Promise<string[]>;
}

async function defaultResolve(host: string): Promise<string[]> {
  if (isIP(host)) return [host];
  return (await lookup(host, { all: true })).map((a) => a.address);
}

function nameFrom(url: URL, disposition: string | null): string {
  const m = disposition?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  const raw = m?.[1] ? decodeURIComponent(m[1]) : url.pathname.split('/').pop() || 'scan';
  return raw.replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'scan';
}

export async function fetchShareLink(raw: string, opts: ShareFetchOptions): Promise<FetchedFile> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const resolve = opts.resolve ?? defaultResolve;
  let url: URL;
  try {
    url = new URL(directDownloadUrl(raw));
  } catch {
    throw new ShareLinkError('That is not a valid link');
  }
  for (let hop = 0; hop < 4; hop++) {
    if (url.protocol !== 'https:' && (opts.production || url.protocol !== 'http:'))
      throw new ShareLinkError('Only https links are supported');
    if (url.username || url.password)
      throw new ShareLinkError('Links with credentials are not allowed');
    const addrs = await resolve(url.hostname.replace(/^\[|\]$/g, '')).catch(() => {
      throw new ShareLinkError('That link’s server could not be found');
    });
    if (!addrs.length) throw new ShareLinkError('That link’s server could not be found');
    if (opts.production && addrs.some(isPrivateAddress))
      throw new ShareLinkError('That link points to a private network address');
    let res: Response;
    try {
      res = await fetchImpl(url, {
        redirect: 'manual',
        headers: { 'user-agent': 'DentaCarve-Importer/1.0', accept: '*/*' },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000),
      });
    } catch (e) {
      throw new ShareLinkError(`Download failed (${(e as Error).name})`);
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new ShareLinkError('The link redirected without a destination');
      url = new URL(loc, url);
      continue;
    }
    if (res.status === 401 || res.status === 403)
      throw new ShareLinkError(
        'The link needs a login or has expired — ask for a public download link',
      );
    if (!res.ok) throw new ShareLinkError(`The link returned HTTP ${res.status}`);
    const type = (res.headers.get('content-type') ?? 'application/octet-stream')
      .split(';')[0]!
      .trim();
    if (type === 'text/html')
      throw new ShareLinkError(
        'That link opens a web page, not a file. Use the “download” link from the share page (STL, PLY, OBJ or ZIP).',
      );
    const declared = Number(res.headers.get('content-length') ?? 0);
    if (declared > opts.maxBytes)
      throw new ShareLinkError('The file is larger than the upload limit');
    const chunks: Buffer[] = [];
    let total = 0;
    const reader = res.body?.getReader();
    if (!reader) throw new ShareLinkError('Empty download');
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > opts.maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new ShareLinkError('The file is larger than the upload limit');
      }
      chunks.push(Buffer.from(value));
    }
    if (!total) throw new ShareLinkError('Empty download');
    return {
      data: Buffer.concat(chunks),
      contentType: type,
      fileName: nameFrom(url, res.headers.get('content-disposition')),
    };
  }
  throw new ShareLinkError('Too many redirects');
}

export class ShareLinkConnector implements ScannerConnector {
  constructor(
    readonly info: ConnectorStaticInfo,
    private readonly opts: Omit<ShareFetchOptions, 'maxBytes'> & {
      maxBytes: () => Promise<number>;
    },
  ) {}

  isConfigured(): boolean {
    return true;
  }

  async connectDirect(label: string | undefined, orgId: string): Promise<ConnectedAccount> {
    return {
      externalAccountId: `${this.info.code.toLowerCase()}-${orgId}-${randomBytes(3).toString('hex')}`,
      displayName: label?.trim() || this.info.name,
      credentials: {},
    };
  }

  /** Push-only: links and emails arrive by request, nothing to poll. */
  async listIncoming(ctx: ConnectionContext): Promise<ListResult> {
    return { orders: [], cursor: ctx.cursor };
  }

  async fetchFile(
    _ctx: ConnectionContext,
    _o: ExternalOrder,
    file: ExternalScanFile,
  ): Promise<FetchedFile> {
    return fetchShareLink(file.externalFileId, {
      ...this.opts,
      maxBytes: await this.opts.maxBytes(),
    });
  }
}

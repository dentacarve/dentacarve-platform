import { normalizeBaseUrl } from '../src/config/url';

describe('normalizeBaseUrl', () => {
  it('strips /v1 and trailing slashes (api-client paths already include /v1)', () => {
    expect(normalizeBaseUrl('http://localhost:4000/v1')).toBe('http://localhost:4000');
    expect(normalizeBaseUrl('http://10.0.2.2:4000/v1/')).toBe('http://10.0.2.2:4000');
    expect(normalizeBaseUrl(' https://api.example.com/ ')).toBe('https://api.example.com');
  });
});

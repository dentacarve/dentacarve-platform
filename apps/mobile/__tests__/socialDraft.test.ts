import { scheduleOf } from '../src/admin/screens/push/draft';
import {
  checks,
  chosen,
  EMPTY_DRAFT,
  mediaProblem,
  SCHEDULE_MAX_DAYS,
  type SocialMedia,
  toRequest,
  xPriceNote,
} from '../src/admin/screens/social/draft';

const video: SocialMedia = {
  uri: 'file:///v.mp4',
  type: 'VIDEO',
  contentType: 'video/mp4',
  size: 9,
};

describe('social post draft', () => {
  it('drops platforms that are not connected any more', () => {
    const d = { ...EMPTY_DRAFT, platforms: ['X' as const, 'FACEBOOK' as const] };
    expect(chosen(d, ['FACEBOOK', 'LINKEDIN'])).toEqual(['FACEBOOK']);
    expect(chosen(d, ['X', 'FACEBOOK'])).toEqual(['FACEBOOK', 'X']);
  });

  it('counts and checks each platform by its own rules', () => {
    const d = { ...EMPTY_DRAFT, text: 'Hello', media: video };
    expect(checks(d, ['FACEBOOK', 'LINKEDIN', 'YOUTUBE'])).toEqual([
      { platform: 'FACEBOOK', count: '5 / 5000', issue: null },
      { platform: 'LINKEDIN', count: '5 / 3000', issue: expect.stringContaining('not video') },
      { platform: 'YOUTUBE', count: '5 / 5000', issue: 'YouTube needs a title.' },
    ]);
  });

  it('shows the X price only when X is ticked', () => {
    expect(xPriceNote(['FACEBOOK'], 'https://a.b')).toBeNull();
    expect(xPriceNote(['X'], 'hi')).toContain('$0.015');
    expect(xPriceNote(['X'], 'see https://a.b')).toContain('about $0.20');
  });

  it('refuses files the server would refuse', () => {
    const mb = 1024 * 1024;
    const jpeg = { type: 'IMAGE' as const, contentType: 'image/jpeg' };
    expect(mediaProblem({ ...jpeg, size: 5 * mb })).toBeNull();
    expect(mediaProblem({ ...jpeg, size: 5 * mb + 1 })).toContain('5 MB');
    expect(mediaProblem({ ...jpeg, size: 0 })).toContain('empty');
    expect(mediaProblem({ ...video, size: 101 * mb })).toContain('100 MB');
    expect(mediaProblem({ ...video, contentType: 'video/3gpp' })).toContain('MP4');
  });

  it('sends the title only to YouTube and keeps the chosen time', () => {
    const d = { ...EMPTY_DRAFT, text: ' Hi ', title: ' Crown ' };
    const at = new Date('2027-01-08T04:00:00.000Z');
    expect(toRequest(d, ['FACEBOOK'], null, null)).toEqual({
      text: 'Hi',
      title: null,
      mediaKey: null,
      platforms: ['FACEBOOK'],
      scheduledFor: null,
    });
    expect(toRequest(d, ['YOUTUBE'], 'k', at)).toMatchObject({
      title: 'Crown',
      mediaKey: 'k',
      scheduledFor: at.toISOString(),
    });
  });

  it('can be scheduled up to 90 days ahead', () => {
    const now = new Date(2027, 0, 1, 9, 0).getTime();
    const d = { day: '2027-03-15', time: '10:00' };
    expect(scheduleOf(d, now)).toEqual({ problem: 'Choose a time in the next 30 days.' });
    expect(scheduleOf(d, now, SCHEDULE_MAX_DAYS)).toHaveProperty('at');
    expect(scheduleOf({ ...d, day: '2027-04-15' }, now, SCHEDULE_MAX_DAYS)).toHaveProperty(
      'problem',
    );
  });
});

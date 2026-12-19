import { describe, expect, it, vi } from 'vitest';

import { createCrewNewsReader, crewNewsText, hasFinishedJob, type CrewNewsItem } from '@/features/orders/crew-news';

const item = (id: string, over: Partial<CrewNewsItem> = {}): CrewNewsItem => ({
  id,
  kind: 'started_pumping',
  operator: 'Rob Black',
  orderNumber: 'ORD-1016',
  customer: 'Accurate Concrete',
  at: '2026-12-19T12:03:54Z',
  timezone: 'America/New_York',
  ...over,
});

describe('crew news', () => {
  it('says who did what, on which order and when in the order’s own zone', () => {
    expect(crewNewsText(item('a'))).toEqual({
      title: 'Rob Black started pumping',
      description: 'ORD-1016 · Accurate Concrete · 7:03 AM',
    });
    expect(crewNewsText(item('b', { kind: 'ticket_submitted', operator: '', customer: '' }))).toEqual({
      title: 'The operator turned in the work ticket',
      description: 'ORD-1016 · 7:03 AM',
    });
  });

  it('knows which news finishes a job', () => {
    expect(hasFinishedJob([item('a', { kind: 'departed_site' })])).toBe(true);
    expect(hasFinishedJob([item('a'), item('b', { kind: 'ticket_submitted' })])).toBe(true);
    expect(hasFinishedJob([item('a'), item('b', { kind: 'finished_pumping' }), item('c', { kind: 'acknowledged' })])).toBe(false);
  });

  it('counts what the first read finds as already known', async () => {
    const show = vi.fn();
    const fetchNews = vi
      .fn()
      .mockResolvedValueOnce({ news: [item('old', { kind: 'acknowledged' })], readAt: 't1' })
      .mockResolvedValueOnce({ news: [item('old', { kind: 'acknowledged' }), item('new', { kind: 'acknowledged' })], readAt: 't2' });
    const read = createCrewNewsReader(fetchNews, show);
    await read();
    expect(show).not.toHaveBeenCalled();
    await read();
    expect(show.mock.calls).toEqual([[[item('new', { kind: 'acknowledged' })]]]);
    expect(crewNewsText(item('new', { kind: 'acknowledged' })).title).toBe('Rob Black acknowledged the job');
  });

  it('starts from now, then shows each item once even when reads overlap', async () => {
    const show = vi.fn();
    const fetchNews = vi
      .fn()
      .mockResolvedValueOnce({ news: [], readAt: 't1' })
      .mockResolvedValueOnce({ news: [item('a')], readAt: 't2' })
      .mockResolvedValueOnce({ news: [item('a'), item('b')], readAt: 't3' });
    const read = createCrewNewsReader(fetchNews, show);
    await read();
    expect(show).not.toHaveBeenCalled();
    await read();
    await read();
    expect(fetchNews.mock.calls).toEqual([[null], ['t1'], ['t2']]);
    expect(show.mock.calls.map(([news]) => news.map((n: CrewNewsItem) => n.id))).toEqual([['a'], ['b']]);
  });

  it('keeps its place when a read fails', async () => {
    const show = vi.fn();
    const fetchNews = vi
      .fn()
      .mockResolvedValueOnce({ news: [], readAt: 't1' })
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ news: [item('a')], readAt: 't2' });
    const read = createCrewNewsReader(fetchNews, show);
    for (let i = 0; i < 4; i += 1) await read();
    expect(fetchNews.mock.calls.slice(1)).toEqual([['t1'], ['t1'], ['t1']]);
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('reads once more when a signal arrives during a read', async () => {
    const fetchNews = vi.fn().mockResolvedValue({ news: [], readAt: 't1' });
    const read = createCrewNewsReader(fetchNews, vi.fn());
    await Promise.all([read(), read(), read()]);
    expect(fetchNews).toHaveBeenCalledTimes(2);
  });
});

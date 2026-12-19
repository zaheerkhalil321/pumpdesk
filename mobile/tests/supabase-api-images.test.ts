import { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseApi } from '@/api/supabase-api';
import { WorkTicketDraft } from '@/api/types';

const OPERATOR = {
  employeeId: 'e1', firstName: 'Rob', lastName: 'Black', phone: '+12075550168',
  company: { id: 'c1', name: 'Midcoast', town: 'Warren, ME', dispatchPhone: '', termsUrl: null },
};
const SIGNED = { jobId: 'j1', comments: '', signerName: 'Sam', signaturePath: 'c1/j1.png', signedAt: '2026-11-19T17:00:00.000Z', updatedAt: '' };
const PNG = 'data:image/png;base64,AQID';

function makeApi(download: jest.Mock) {
  const upload = jest.fn().mockResolvedValue({ error: null });
  const rpc = jest.fn(async (fn: string, _args?: { p_draft: Record<string, unknown> }) => ({
    data: fn === 'operator_me' ? OPERATOR : SIGNED,
    error: null,
  }));
  const signOut = jest.fn().mockResolvedValue({ error: { name: 'AuthRetryableFetchError', status: 0 } });
  const client = {
    rpc,
    auth: { getSession: jest.fn().mockResolvedValue({ data: { session: {} } }), signOut },
    storage: { from: jest.fn().mockReturnValue({ upload, download }) },
  };
  const savedPath = () => rpc.mock.calls.filter((c) => c[0] === 'save_work_ticket').pop()?.[1]?.p_draft.signaturePath;
  return { api: new SupabaseApi(() => client as unknown as SupabaseClient), upload, signOut, savedPath };
}

describe('ticket signature', () => {
  it('keeps the saved signature when its picture could not be downloaded', async () => {
    const { api, upload, savedPath } = makeApi(jest.fn().mockResolvedValue({ data: null, error: { message: 'x' } }));
    const draft = (await api.getTicket('j1')) as WorkTicketDraft;
    expect(draft).toMatchObject({ signaturePng: null, signaturePath: 'c1/j1.png' });
    await api.saveTicket({ ...draft, comments: 'edited' });
    expect(upload).not.toHaveBeenCalled();
    expect(savedPath()).toBe('c1/j1.png');
  });

  it('uploads a signature once, and again only when it is a new one', async () => {
    const { api, upload, savedPath } = makeApi(jest.fn().mockResolvedValue({ data: null, error: { message: 'x' } }));
    const draft = { ...((await api.getTicket('j1')) as WorkTicketDraft), signaturePng: PNG };
    await api.saveTicket(draft);
    await api.saveTicket({ ...draft, comments: 'typing' });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(savedPath()).toBe('c1/j1.png');
    await api.saveTicket({ ...draft, signaturePng: 'data:image/png;base64,BAUG' });
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it('signs out of this phone with no signal', async () => {
    const { api, signOut } = makeApi(jest.fn());
    await expect(api.signOut()).resolves.toBeUndefined();
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});

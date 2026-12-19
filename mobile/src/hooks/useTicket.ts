import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, outbox, WorkTicketDraft, TicketExtra } from '@/api';

/** The newest draft of this ticket still waiting on the phone. */
function pendingDraft(jobId: string): WorkTicketDraft | null {
  const item = outbox
    .getQueue()
    .filter((queued) => queued.action === 'save_ticket' && queued.jobId === jobId)
    .pop();
  return item ? (item.payload.draft as WorkTicketDraft) : null;
}

export function useTicket(jobId: string) {
  return useQuery<WorkTicketDraft | null>({
    queryKey: ['ticket', jobId],
    queryFn: async () => {
      // What the operator typed and is not on the server yet wins over the older copy there.
      await outbox.init();
      return pendingDraft(jobId) ?? (await api.getTicket(jobId).then((saved) => pendingDraft(jobId) ?? saved));
    },
    enabled: !!jobId,
  });
}

export function useTicketExtras() {
  return useQuery<TicketExtra[]>({
    queryKey: ['ticketExtras'],
    queryFn: () => api.getTicketExtras(),
    staleTime: 1000 * 60 * 60 * 24, // 24 hours
  });
}

export function useSaveTicket() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (draft: WorkTicketDraft) => {
      // A load already on its way would put the old ticket back over this one.
      await queryClient.cancelQueries({ queryKey: ['ticket', draft.jobId] });
      queryClient.setQueryData<WorkTicketDraft>(['ticket', draft.jobId], draft);
      await outbox.enqueue('save_ticket', draft.jobId, { draft });
      await outbox.processQueue(api);
    },
    onSettled: (_data, _error, variables) => {
      queryClient.invalidateQueries({ queryKey: ['ticket', variables.jobId] });
      queryClient.invalidateQueries({ queryKey: ['jobs', variables.jobId] });
    },
  });
}

/** Where a submit ended up: with dispatch, waiting for signal, or refused (the operator was told why). */
export type SubmitResult = 'sent' | 'waiting' | 'refused';

export function useSubmitTicket() {
  const queryClient = useQueryClient();

  return useMutation({
    /** Saves the draft and submits it, in that order. */
    mutationFn: async (draft: WorkTicketDraft): Promise<SubmitResult> => {
      const { jobId } = draft;
      await queryClient.cancelQueries({ queryKey: ['ticket', jobId] });
      queryClient.setQueryData<WorkTicketDraft>(['ticket', jobId], draft);
      let refused = false;
      const stopListening = outbox.onRejected((item) => {
        if (item.jobId === jobId && (item.action === 'save_ticket' || item.action === 'submit_ticket')) refused = true;
      });
      try {
        await outbox.enqueue('save_ticket', jobId, { draft });
        const submit = await outbox.enqueue('submit_ticket', jobId);
        await outbox.processQueue(api);
        if (refused) return 'refused';
        return outbox.getQueue().some((item) => item.id === submit.id) ? 'waiting' : 'sent';
      } finally {
        stopListening();
      }
    },
    onSettled: (_data, _error, { jobId }) => {
      queryClient.invalidateQueries({ queryKey: ['ticket', jobId] });
      queryClient.invalidateQueries({ queryKey: ['jobs', jobId] });
      queryClient.invalidateQueries({ queryKey: ['jobs', 'today'] });
    },
  });
}

import {
  SIGNATURE_REQUIRED_MESSAGE,
  submitSchemaFor,
  workTicketDraftSchema,
  workTicketSubmitSchema,
} from '../src/features/ticket-schema';

describe('Work Ticket Schema & Validation', () => {
  const validDraft = {
    jobId: 'job-101',
    arrivedOnSiteAt: '2026-09-25T08:00:00.000Z',
    startedPourAt: '2026-09-25T08:30:00.000Z',
    finishedPourAt: '2026-09-25T11:00:00.000Z',
    departedSiteAt: '2026-09-25T11:30:00.000Z',
    yardsPumped: 42.5,
    hose3inFt: 100,
    hose4inFt: 0,
    extras: ['offsite_washout'],
    comments: 'All went smoothly',
    signerName: 'John Doe',
    signaturePng: 'data:image/png;base64,...',
    signedAt: '2026-09-25T11:20:00.000Z',
    updatedAt: new Date().toISOString(),
  };

  it('allows saving partial draft without pour times or yards', () => {
    const partialDraft = {
      jobId: 'job-101',
      arrivedOnSiteAt: null,
      startedPourAt: null,
      finishedPourAt: null,
      departedSiteAt: null,
      yardsPumped: null,
      hose3inFt: null,
      hose4inFt: null,
      extras: [],
      comments: '',
      signerName: null,
      signaturePng: null,
      signedAt: null,
      updatedAt: new Date().toISOString(),
    };

    const res = workTicketDraftSchema.safeParse(partialDraft);
    expect(res.success).toBe(true);
  });

  it('validates complete draft successfully for submission', () => {
    const res = workTicketSubmitSchema.safeParse(validDraft);
    expect(res.success).toBe(true);
  });

  it('fails submission if started pour time is missing', () => {
    const invalid = { ...validDraft, startedPourAt: null };
    const res = workTicketSubmitSchema.safeParse(invalid);
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues[0].message).toContain('Started pour time is required');
    }
  });

  it('fails submission if finished pour time is before started pour time', () => {
    const invalid = {
      ...validDraft,
      startedPourAt: '2026-09-25T10:00:00.000Z',
      finishedPourAt: '2026-09-25T09:30:00.000Z',
    };
    const res = workTicketSubmitSchema.safeParse(invalid);
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues.some((i) => i.message.includes('after Started pour'))).toBe(true);
    }
  });

  it('fails submission if yards pumped is missing or exceeds limits', () => {
    const missingYards = { ...validDraft, yardsPumped: null };
    expect(workTicketSubmitSchema.safeParse(missingYards).success).toBe(false);

    const excessiveYards = { ...validDraft, yardsPumped: 10001 };
    expect(workTicketDraftSchema.safeParse({ ...validDraft, yardsPumped: 10000 }).success).toBe(true);
    expect(workTicketDraftSchema.safeParse(excessiveYards).success).toBe(false);

    const excessiveHose = { ...validDraft, hose3inFt: 2500 };
    expect(workTicketDraftSchema.safeParse(excessiveHose).success).toBe(false);
  });

  it('rejects check payment without a photo on submit', () => {
    const checkWithoutPhoto = {
      ...validDraft,
      paymentMethod: 'check' as const,
      paymentAmount: 250,
      checkNumber: '1042',
      checkPhotoUri: null,
      checkPhotoPath: null,
    };
    const res = workTicketSubmitSchema.safeParse(checkWithoutPhoto);
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(
        res.error.issues.some((i) =>
          i.message.includes('Take a photo of the check before sending the ticket.')
        )
      ).toBe(true);
    }
  });

  it('accepts check payment with a local photo or saved path', () => {
    expect(
      workTicketSubmitSchema.safeParse({
        ...validDraft,
        paymentMethod: 'check',
        paymentAmount: 250,
        checkNumber: '1042',
        checkPhotoUri: 'data:image/jpeg;base64,AQID',
        checkPhotoPath: null,
      }).success
    ).toBe(true);

    expect(
      workTicketSubmitSchema.safeParse({
        ...validDraft,
        paymentMethod: 'check',
        paymentAmount: 250,
        checkNumber: null,
        checkPhotoUri: null,
        checkPhotoPath: 'c1/job-101.jpg',
      }).success
    ).toBe(true);
  });

  it('requires the amount for cash and check, not for none', () => {
    for (const paymentMethod of ['cash', 'check'] as const) {
      for (const paymentAmount of [null, 0]) {
        const res = workTicketSubmitSchema.safeParse({
          ...validDraft,
          paymentMethod,
          paymentAmount,
          checkNumber: null,
          checkPhotoUri: null,
          checkPhotoPath: 'c1/job-101.jpg',
        });
        expect(res.success).toBe(false);
        if (!res.success) {
          expect(res.error.issues.some((i) => i.path[0] === 'paymentAmount')).toBe(true);
        }
      }
    }
    expect(
      workTicketSubmitSchema.safeParse({ ...validDraft, paymentMethod: 'none', paymentAmount: null }).success
    ).toBe(true);
  });

  it('accepts cash payment without a photo and rejects negative amounts', () => {
    expect(
      workTicketSubmitSchema.safeParse({
        ...validDraft,
        paymentMethod: 'cash',
        paymentAmount: 250,
        checkNumber: null,
        checkPhotoUri: null,
        checkPhotoPath: null,
      }).success
    ).toBe(true);

    expect(
      workTicketSubmitSchema.safeParse({
        ...validDraft,
        paymentMethod: 'cash',
        paymentAmount: null,
        checkNumber: null,
        checkPhotoUri: null,
        checkPhotoPath: null,
      }).success
    ).toBe(false);

    expect(
      workTicketDraftSchema.safeParse({
        ...validDraft,
        paymentMethod: 'cash',
        paymentAmount: -5,
      }).success
    ).toBe(false);
  });

  describe('signature for customers who sign tickets', () => {
    const unsigned = { ...validDraft, signerName: null, signaturePng: null, signedAt: null };

    it('needs a signature and a name when the customer signs tickets', () => {
      const res = submitSchemaFor(true).safeParse(unsigned);
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues).toEqual([
          expect.objectContaining({ path: ['signaturePng'], message: SIGNATURE_REQUIRED_MESSAGE }),
        ]);
      }
      expect(submitSchemaFor(true).safeParse({ ...unsigned, signaturePng: 'data:image/png;base64,AQID' }).success).toBe(false);
      expect(submitSchemaFor(true).safeParse(validDraft).success).toBe(true);
    });

    it('sends without one when the customer does not sign tickets', () => {
      expect(submitSchemaFor(false).safeParse(unsigned).success).toBe(true);
    });

    it('still checks everything else', () => {
      expect(submitSchemaFor(false).safeParse({ ...unsigned, yardsPumped: null }).success).toBe(false);
    });
  });
});

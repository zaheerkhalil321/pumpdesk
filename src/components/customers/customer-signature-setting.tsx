'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { CustomerSignatureSwitch } from '@/components/customers/customer-signature-switch';
import { setCustomerSignature } from '@/features/crm/server/actions';
import { reportAction } from '@/lib/action-feedback';

interface CustomerSignatureSettingProps {
  customerId: string;
  customerName: string;
  requireSignature: boolean;
}

/** The signature switch on a customer's page: saves as soon as it is flipped. */
export function CustomerSignatureSetting({ customerId, customerName, requireSignature }: CustomerSignatureSettingProps) {
  const router = useRouter();
  const [isSaving, startSaving] = useTransition();
  // The switch's value while its save is on the way, so it moves at once.
  const [draft, setDraft] = useState<boolean | null>(null);

  const change = (on: boolean) => {
    setDraft(on);
    startSaving(async () => {
      const result = await setCustomerSignature({ id: customerId, requireSignature: on });
      if (!reportAction(result, { entity: 'customer', refresh: () => router.refresh() })) {
        setDraft(null);
        return;
      }
      toast.success(on ? 'Signature required' : 'Signature turned off', {
        description: on
          ? `Operators get ${customerName}'s signature on work tickets.`
          : `The operator app skips the signature for ${customerName}.`,
      });
      router.refresh();
    });
  };

  return (
    <CustomerSignatureSwitch checked={draft ?? requireSignature} onCheckedChange={change} disabled={isSaving} />
  );
}

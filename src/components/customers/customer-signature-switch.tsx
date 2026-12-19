'use client';

import { StatusSwitch } from '@/components/ui/status-switch';

interface CustomerSignatureSwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

/** "Signature on work tickets": whether operators must get this customer's signature. */
export function CustomerSignatureSwitch({ checked, onCheckedChange, disabled, className }: CustomerSignatureSwitchProps) {
  return (
    <StatusSwitch
      title="Signature on work tickets"
      ariaLabel="Require the customer's signature on work tickets"
      activeLabel="Required"
      inactiveLabel="Not needed"
      description={(on) =>
        on
          ? "The operator gets the customer's signature before sending the ticket."
          : 'The operator app skips the signature step for this customer.'
      }
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      className={className}
    />
  );
}

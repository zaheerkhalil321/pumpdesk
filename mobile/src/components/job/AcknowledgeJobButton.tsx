import React from 'react';
import { Button } from '@/components/ui';
import { SpecialInstructionsHint } from '@/components/job/SpecialInstructionsCard';
import { useSpecialInstructionsRead } from '@/hooks/useSpecialInstructionsRead';
import { OperatorJob } from '@/api/types';

export interface AcknowledgeJobButtonProps {
  job: OperatorJob;
  loading?: boolean;
  onAcknowledge: () => void;
}

/** Acknowledge on the job screen: locked until the special instructions (if any) are ticked. */
export const AcknowledgeJobButton: React.FC<AcknowledgeJobButtonProps> = ({
  job,
  loading = false,
  onAcknowledge,
}) => {
  const { canAcknowledge } = useSpecialInstructionsRead(job);
  return (
    <>
      <Button
        label="Acknowledge job"
        variant="primary"
        size="lg"
        loading={loading}
        disabled={!canAcknowledge}
        onPress={onAcknowledge}
        caption={canAcknowledge ? 'Dispatch will see you received it' : undefined}
      />
      {canAcknowledge ? null : <SpecialInstructionsHint />}
    </>
  );
};

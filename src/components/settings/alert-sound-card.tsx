'use client';

import { BellRing, CircleCheck } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { playAlertSound, setAlertSoundOn, useAlertSoundOn, type AlertSound } from '@/lib/alert-sound';

/** The sounds dispatch hears when a crew does something: on or off for this device, and a way to hear them. */
export function AlertSoundCard() {
  const isOn = useAlertSoundOn();

  const play = async (sound: AlertSound) => {
    if (!(await playAlertSound(sound))) toast.error("This browser isn't letting PumpDesk play sound");
  };

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4 shadow-2xs sm:px-6">
      <div className="flex min-w-0 grow basis-64 items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <BellRing className="size-4.5" />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">Sounds for crew updates</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            A bell for each step an operator taps on the phone, and a different tune when they leave the site or turn
            in the ticket. Plays while PumpDesk is open in any tab. Saved on this device.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => play('bell')} className="cursor-pointer gap-1.5">
          <BellRing className="size-3.5" />
          Play bell
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => play('done')} className="cursor-pointer gap-1.5">
          <CircleCheck className="size-3.5" />
          Play finished
        </Button>
        <Switch checked={isOn} onCheckedChange={setAlertSoundOn} aria-label="Sounds for crew updates" />
      </div>
    </section>
  );
}

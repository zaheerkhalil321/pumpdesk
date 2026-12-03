'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogClose,
  ModalCloseButton,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { LogOut } from 'lucide-react';
import { signOut } from '@/lib/auth/auth-service';
import { toast } from 'sonner';
import { Spinner } from '@/components/ui/loader';

interface LogoutDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

export function LogoutDialog({ isOpen, onOpenChange }: LogoutDialogProps) {
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await signOut();
      toast.success('Signed out', { description: 'See you next time.' });
      onOpenChange(false);
      // A full page load, so no page of this user stays in the browser's navigation cache.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- the full load is the point
      window.location.assign('/login');
    } catch {
      toast.error('Failed to log out. Please try again.');
      setIsLoggingOut(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(next) => !isLoggingOut && onOpenChange(next)}>
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-[400px] p-6 rounded-2xl bg-white gap-0 border border-slate-200/90 shadow-2xl overflow-hidden"
      >
        <div className="absolute right-4 top-4">
          <DialogClose render={<ModalCloseButton size="sm" />} />
        </div>

        {/* Icon, title and message, centred */}
        <div className="flex flex-col items-center text-center pt-2">
          <div className="h-14 w-14 rounded-full bg-red-50 ring-8 ring-red-50/50 flex items-center justify-center text-red-600">
            <LogOut className="h-6 w-6" />
          </div>
          <DialogTitle className="mt-5 text-lg font-bold text-slate-900 tracking-tight">Log out of PumpDesk?</DialogTitle>
          <p className="mt-1.5 text-sm text-slate-500 max-w-[280px]">
            You&apos;ll need to sign in again to access the dispatch board.
          </p>
        </div>

        {/* Actions: equal width, Log out is the clear red one */}
        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <Button
            type="button"
            variant="outline"
            disabled={isLoggingOut}
            onClick={() => onOpenChange(false)}
            className="h-10 text-sm font-semibold rounded-xl text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </Button>

          <Button
            type="button"
            disabled={isLoggingOut}
            onClick={handleConfirmLogout}
            className="h-10 text-sm font-semibold rounded-xl gap-2 cursor-pointer bg-red-600 hover:bg-red-700 text-white shadow-xs"
          >
            {isLoggingOut ? (
              <>
                <Spinner size="sm" label={null} />
                <span>Logging out...</span>
              </>
            ) : (
              <>
                <LogOut className="h-4 w-4" />
                <span>Log out</span>
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

'use client';

import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';

import { ListDialogFooter } from '@/components/settings/list-dialog-footer';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { StatusSwitch } from '@/components/ui/status-switch';
import { createInventoryItem, updateInventoryItem } from '@/features/inventory/server/actions';
import { inventoryFormSchema, type InventoryFormValues } from '@/features/inventory/schemas';
import type { InventoryItem } from '@/features/inventory/types';
import { reportAction } from '@/lib/action-feedback';

const KIND_OPTIONS = [
  { value: 'length', label: 'Length (ft or m)' },
  { value: 'count', label: 'Count' },
] as const;

const NEW_ITEM: InventoryFormValues = { name: '', quantityKind: 'length', isActive: true };

interface InventoryListDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The item being edited, or null to add a new one. */
  item: InventoryItem | null;
  onSaved: () => void;
  /** Orders that use this item; 0 lets an owner or admin delete it. */
  uses?: number;
  /** Owners and admins only. */
  canDelete?: boolean;
}

/** Add or edit one inventory item: name, how it is counted, and whether the order form offers it. */
export function InventoryListDialog({ open, onOpenChange, item, onSaved, uses = 0, canDelete = false }: InventoryListDialogProps) {
  const {
    register,
    handleSubmit,
    reset,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<InventoryFormValues>({ resolver: zodResolver(inventoryFormSchema), defaultValues: NEW_ITEM });

  useEffect(() => {
    if (open) reset(item ? { name: item.name, quantityKind: item.quantityKind, isActive: item.isActive } : NEW_ITEM);
  }, [open, item, reset]);

  const save = async (values: InventoryFormValues) => {
    const result = item
      ? await updateInventoryItem({ id: item.id, ...values })
      : await createInventoryItem({ name: values.name, quantityKind: values.quantityKind });
    if (!result.ok) {
      if (result.code === 'DUPLICATE') setError('name', { message: 'An item with that name already exists.' });
      else if (result.fieldErrors?.name?.[0]) setError('name', { message: result.fieldErrors.name[0] });
      else reportAction(result, { entity: 'inventory item' });
      return;
    }
    toast.success(item ? `Updated ${values.name}` : `Item added: ${values.name}`);
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent fullScreenOnMobile className="sm:max-w-[420px] p-6 rounded-2xl bg-white border border-slate-200 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900 tracking-tight">
            {item ? 'Edit inventory item' : 'Add inventory item'}
          </DialogTitle>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit(save)} className="space-y-3.5">
          <fieldset disabled={isSubmitting} className="space-y-3.5 min-w-0 border-0 p-0 m-0">
            <FormField id="inventory-name" label="Name" error={errors.name?.message}>
              <Input id="inventory-name" autoFocus placeholder={'e.g. 4" Hose'} className="h-10 text-sm" {...register('name')} />
            </FormField>

            <FormField id="inventory-kind" label="Type" hint="Lengths are entered in feet or meters on the order. Counts are whole pieces.">
              <Controller
                control={control}
                name="quantityKind"
                render={({ field }) => (
                  <SegmentedControl
                    value={field.value}
                    onChange={field.onChange}
                    options={KIND_OPTIONS}
                    ariaLabel="How the item is counted"
                    size="md"
                  />
                )}
              />
            </FormField>

            {item && (
              <Controller
                control={control}
                name="isActive"
                render={({ field }) => (
                  <StatusSwitch
                    title="Item status"
                    ariaLabel="Item is active"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    description={(on) =>
                      on ? 'Active: offered when booking an order.' : 'Inactive: kept on past orders, not offered for new ones.'
                    }
                  />
                )}
              />
            )}
          </fieldset>

          <ListDialogFooter
            kind="inventory"
            label="inventory item"
            item={item}
            uses={uses}
            canDelete={canDelete}
            disabled={isSubmitting}
            onDeleted={() => {
              onSaved();
              onOpenChange(false);
            }}
          >
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="size-4 animate-spin" />}
              {item ? 'Save changes' : 'Add item'}
            </Button>
          </ListDialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

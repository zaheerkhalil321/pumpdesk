'use client';

import { useEffect } from 'react';
import { Check, Loader2, Pipette } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { HexColorInput, HexColorPicker } from 'react-colorful';
import { toast } from 'sonner';

import { ListDialogFooter } from '@/components/settings/list-dialog-footer';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { StatusSwitch } from '@/components/ui/status-switch';
import { TagChip } from '@/components/settings/tag-chip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  DEFAULT_CUSTOM_COLOR,
  type CustomColor,
  isCustomColor,
  TAG_COLOR_LABEL,
  TAG_COLORS,
  TAG_SWATCH_CLASS,
  tagColorStyle,
  toTagColor,
} from '@/features/tags/colors';
import { createTag, updateTag } from '@/features/tags/server/actions';
import { tagFormSchema, type TagFormOutput, type TagFormValues } from '@/features/tags/schemas';
import { TAG_TARGET_LABEL, TAG_TARGETS, type Tag } from '@/features/tags/types';
import { reportAction } from '@/lib/action-feedback';
import { cn } from '@/lib/utils';

const NEW_TAG: TagFormValues = { name: '', color: 'teal', appliesTo: ['job'], isActive: true };

interface TagDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The tag being edited, or null to add a new one. */
  tag: Tag | null;
  onSaved: () => void;
  /** Orders that use this item; 0 lets an owner or admin delete it. */
  uses?: number;
  /** Owners and admins only. */
  canDelete?: boolean;
}

/**
 * The last circle in the color row: a rainbow that opens a full color picker (react-colorful) with a hex box.
 * Once a custom color is picked, the circle shows it with a check.
 */
function CustomColorSwatch({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  const custom = isCustomColor(value);
  const current = custom ? value : DEFAULT_CUSTOM_COLOR;
  return (
    <Popover>
      <PopoverTrigger
        aria-label="Custom color"
        title="Custom color"
        onClick={() => !custom && onChange(DEFAULT_CUSTOM_COLOR)}
        className={cn(
          'h-8 w-8 rounded-full inline-flex items-center justify-center cursor-pointer transition-transform active:scale-90 ring-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-brand',
          custom
            ? 'bg-(--tag-color) ring-2 ring-slate-900'
            : 'bg-[conic-gradient(var(--color-red-500),var(--color-amber-400),var(--color-green-500),var(--color-sky-500),var(--color-blue-500),var(--color-fuchsia-500),var(--color-red-500))] hover:scale-110',
        )}
        style={custom ? tagColorStyle(value) : undefined}
      >
        {custom ? (
          <Check className="h-4 w-4 text-white drop-shadow-sm" strokeWidth={3} />
        ) : (
          <Pipette className="h-3.5 w-3.5 text-white drop-shadow-sm" />
        )}
      </PopoverTrigger>
      <PopoverContent side="bottom" align="end" className="w-60 space-y-3">
        <HexColorPicker
          color={current}
          onChange={(color) => onChange(color.toLowerCase())}
          className="w-full! h-44!"
        />
        <div className="flex items-center gap-2">
          <span className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 bg-(--tag-color)" style={tagColorStyle(current as CustomColor)} />
          <div className="relative flex-1">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">#</span>
            <HexColorInput
              color={current}
              onChange={(color) => onChange(color.toLowerCase())}
              aria-label="Hex color code"
              className="w-full h-9 pl-6 pr-3 rounded-lg border border-slate-300 text-sm uppercase text-slate-900 focus:outline-none focus:border-brand"
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Add or edit one tag: its name, color, where it can be used, and whether it is still in use. */
export function TagDialog({ open, onOpenChange, tag, onSaved, uses = 0, canDelete = false }: TagDialogProps) {
  const {
    register,
    handleSubmit,
    reset,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TagFormValues, unknown, TagFormOutput>({ resolver: zodResolver(tagFormSchema), defaultValues: NEW_TAG });

  useEffect(() => {
    if (open)
      reset(tag ? { name: tag.name, color: tag.color, appliesTo: tag.appliesTo, isActive: tag.isActive } : NEW_TAG);
  }, [open, tag, reset]);

  const previewName = useWatch({ control, name: 'name' });
  const previewColor = useWatch({ control, name: 'color' });

  const save = async (values: TagFormOutput) => {
    const result = tag ? await updateTag({ id: tag.id, ...values }) : await createTag(values);
    if (!result.ok) {
      if (result.fieldErrors?.name?.[0]) setError('name', { message: result.fieldErrors.name[0] });
      else reportAction(result, { entity: 'tag' });
      return;
    }
    toast.success(tag ? `Updated ${values.name}` : `Tag added: ${values.name}`);
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent fullScreenOnMobile className="sm:max-w-[440px] p-6 rounded-2xl bg-white border border-slate-200 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900 tracking-tight">
            {tag ? 'Edit tag' : 'Add tag'}
          </DialogTitle>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit(save)} className="space-y-4">
          <fieldset disabled={isSubmitting} className="space-y-4 min-w-0 border-0 p-0 m-0">
            <FormField id="tag-name" label="Tag name" error={errors.name?.message}>
              <Input id="tag-name" autoFocus placeholder="e.g. Saturday pour" className="h-10 text-sm" {...register('name')} />
            </FormField>

            <Controller
              control={control}
              name="color"
              render={({ field }) => (
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-700">Color</span>
                  <div role="radiogroup" aria-label="Tag color" className="flex flex-wrap gap-2">
                    {TAG_COLORS.map((color) => {
                      const selected = field.value === color;
                      return (
                        <button
                          key={color}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          aria-label={TAG_COLOR_LABEL[color]}
                          title={TAG_COLOR_LABEL[color]}
                          onClick={() => field.onChange(color)}
                          className={cn(
                            'h-8 w-8 rounded-full inline-flex items-center justify-center cursor-pointer transition-transform active:scale-90 ring-offset-2',
                            TAG_SWATCH_CLASS[color],
                            selected ? 'ring-2 ring-slate-900' : 'hover:scale-110',
                          )}
                        >
                          {selected && <Check className="h-4 w-4 text-white" strokeWidth={3} />}
                        </button>
                      );
                    })}
                    <CustomColorSwatch value={field.value} onChange={field.onChange} />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>Preview:</span>
                    <TagChip name={previewName?.trim() || 'Tag name'} color={toTagColor(previewColor ?? 'slate')} />
                  </div>
                </div>
              )}
            />

            <Controller
              control={control}
              name="appliesTo"
              render={({ field }) => (
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-700">Used on</span>
                  <div className="flex flex-wrap gap-4">
                    {TAG_TARGETS.map((target) => {
                      const checked = field.value.includes(target);
                      return (
                        <label key={target} htmlFor={`tag-on-${target}`} className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                          <Checkbox
                            id={`tag-on-${target}`}
                            checked={checked}
                            onCheckedChange={(on) =>
                              field.onChange(on ? [...field.value, target] : field.value.filter((t) => t !== target))
                            }
                          />
                          {TAG_TARGET_LABEL[target]}
                        </label>
                      );
                    })}
                  </div>
                  {errors.appliesTo?.message && <p className="text-xs text-red-600">{errors.appliesTo.message}</p>}
                </div>
              )}
            />

            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <StatusSwitch
                  title="Tag status"
                  ariaLabel="Tag is active"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  description={(on) => (on ? 'Active: available to use.' : 'Inactive: kept on existing records, hidden for new ones.')}
                />
              )}
            />
          </fieldset>

          <ListDialogFooter
            kind="tag"
            label="tag"
            item={tag}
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
              {tag ? 'Save changes' : 'Add tag'}
            </Button>
          </ListDialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

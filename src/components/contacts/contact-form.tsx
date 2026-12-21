'use client';

import { useRouter } from 'next/navigation';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';

import { DuplicatePhoneAlert } from '@/components/contacts/duplicate-phone-alert';
import { useDuplicatePhone } from '@/components/contacts/use-duplicate-phone';
import { AppSelect } from '@/components/ui/app-select';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PhoneInput, phoneProblem } from '@/components/ui/phone-input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { StatusSwitch } from '@/components/ui/status-switch';
import { createContact, updateContact, updateContactLink } from '@/features/crm/server/actions';
import { CONTACT_ROLE_OPTIONS, type ContactItem, type CustomerOption } from '@/features/crm/types';
import { reportAction } from '@/lib/action-feedback';
import { cn } from '@/lib/utils';

const name = (label: string) =>
  z.string().trim().min(1, `${label} is required`).max(60, 'Keep this under 60 characters');

const formSchema = z.object({
  firstName: name('First name'),
  lastName: name('Last name'),
  jobTitle: z.string().trim().max(80, 'Keep this under 80 characters'),
  isActive: z.boolean(),
  customerId: z.string(),
  roles: z.array(z.string()),
  phone: z.string().superRefine((value, ctx) => {
    const message = value.trim() ? phoneProblem(value) : 'Phone number is required';
    if (message) ctx.addIssue({ code: 'custom', message });
  }),
  phoneType: z.enum(['Mobile', 'Office']),
  email: z
    .string()
    .trim()
    .refine((value) => value === '' || z.email().safeParse(value).success, 'Enter a valid email address'),
});
type FormValues = z.infer<typeof formSchema>;

const PHONE_TYPE_OPTIONS = [
  { value: 'Mobile', label: 'Mobile' },
  { value: 'Office', label: 'Office' },
] as const;

interface ContactFormProps {
  /** The contact being edited; leave out to add a new one. */
  contact?: ContactItem;
  /** The customers to pick from. The first one comes picked for a new contact. */
  customerOptions: CustomerOption[];
  /** Roles ticked on a new contact. */
  defaultRoles?: string[];
  onSaved: () => void;
  onCancel: () => void;
}

/** The one contact form, for a new contact and for editing a saved one. Mount it fresh each time it opens. */
export function ContactForm({ contact, customerOptions, defaultRoles = ['Primary contact'], onSaved, onCancel }: ContactFormProps) {
  const router = useRouter();
  const duplicate = useDuplicatePhone();
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      firstName: contact?.firstName ?? '',
      lastName: contact?.lastName ?? '',
      jobTitle: contact?.title ?? '',
      isActive: contact?.status !== 'Inactive',
      customerId: contact?.customerId ?? customerOptions[0]?.value ?? '',
      roles: contact?.roles ?? defaultRoles,
      phone: contact?.phone ?? '',
      phoneType: contact?.phoneType ?? 'Mobile',
      email: contact?.email ?? '',
    },
  });
  const phone = useWatch({ control, name: 'phone' });
  const refresh = () => router.refresh();

  const add = async ({ firstName, lastName, jobTitle, email, phoneType, customerId, roles, ...values }: FormValues) => {
    if (!(await duplicate.mayAdd(values.phone))) return false;
    const result = await createContact({
      firstName,
      lastName,
      jobTitle,
      email,
      phone: values.phone,
      phoneType,
      customerId: customerId || undefined,
      roles,
    });
    if (!reportAction(result, { entity: 'contact', refresh })) return false;
    const customerName = customerOptions.find((c) => c.value === customerId)?.label;
    toast.success(`Contact created: ${firstName} ${lastName}`, {
      description: [jobTitle, customerName].filter(Boolean).join(' · '),
    });
    return true;
  };

  const save = async (saved: ContactItem, { customerId, roles, ...values }: FormValues) => {
    const result = await updateContact({ ...values, id: saved.id });
    if (!reportAction(result, { entity: 'contact', refresh })) return false;
    // Roles belong to the contact's link with this customer.
    const link = saved.linkedAccounts.find((a) => a.customerId === customerId);
    if (link) {
      const roleResult = await updateContactLink({
        linkId: link.linkId,
        roles,
        isPrimary: roles.includes('Primary contact'),
      });
      if (!reportAction(roleResult, { entity: 'contact', refresh })) return false;
    }
    toast.success(`Updated contact: ${values.firstName} ${values.lastName}`);
    return true;
  };

  const onSubmit = async (values: FormValues) => {
    if (await (contact ? save(contact, values) : add(values))) onSaved();
  };

  const invalid = (field: keyof FormValues) => ({
    'aria-invalid': Boolean(errors[field]) || undefined,
    className: cn('h-9 text-xs rounded-lg', errors[field] && 'border-destructive focus-visible:border-destructive'),
  });

  return (
    <form noValidate onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4">
      <div className="grid grid-cols-2 items-start gap-3">
        <FormField id="contact-first" label="First name *" error={errors.firstName?.message}>
          <Input id="contact-first" placeholder="Alex" {...invalid('firstName')} {...register('firstName')} />
        </FormField>
        <FormField id="contact-last" label="Last name *" error={errors.lastName?.message}>
          <Input id="contact-last" placeholder="Morgan" {...invalid('lastName')} {...register('lastName')} />
        </FormField>
      </div>

      <div className={cn('grid items-start gap-3', contact && 'grid-cols-2')}>
        <FormField id="contact-title" label="Title / Position" error={errors.jobTitle?.message}>
          <Input
            id="contact-title"
            placeholder="e.g. Project manager, Superintendent"
            {...invalid('jobTitle')}
            {...register('jobTitle')}
          />
        </FormField>
        {contact && (
          <FormField id="contact-status" label="Status">
            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <StatusSwitch compact ariaLabel="Contact is active" checked={field.value} onCheckedChange={field.onChange} />
              )}
            />
          </FormField>
        )}
      </div>

      <FormField id="contact-customer" label="Customer account">
        <Controller
          control={control}
          name="customerId"
          render={({ field }) => (
            <AppSelect
              id="contact-customer"
              value={field.value}
              onChange={(customerId) => {
                field.onChange(customerId);
                const link = contact?.linkedAccounts.find((a) => a.customerId === customerId);
                if (link) setValue('roles', link.roles);
              }}
              options={customerOptions}
              className="h-9 rounded-lg bg-white text-xs"
            />
          )}
        />
      </FormField>

      <FormField id="contact-roles" label="Contact roles">
        <Controller
          control={control}
          name="roles"
          render={({ field }) => (
            <div id="contact-roles" className="flex flex-wrap gap-1.5">
              {CONTACT_ROLE_OPTIONS.map((role) => {
                const isSelected = field.value.includes(role);
                return (
                  <button
                    key={role}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => field.onChange(isSelected ? field.value.filter((r) => r !== role) : [...field.value, role])}
                    className={cn(
                      'text-xs px-2.5 py-1 rounded-full font-medium transition-all cursor-pointer border',
                      isSelected
                        ? 'bg-brand-light text-brand border-brand/30 shadow-2xs font-semibold'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100',
                    )}
                  >
                    {role}
                  </button>
                );
              })}
            </div>
          )}
        />
      </FormField>

      <div className="grid grid-cols-1 items-start gap-2 sm:grid-cols-3">
        <FormField id="contact-phone" label="Phone number *" error={errors.phone?.message} className="sm:col-span-2">
          <Controller
            control={control}
            name="phone"
            render={({ field }) => (
              <PhoneInput
                id="contact-phone"
                value={field.value}
                onValueChange={(value) => {
                  field.onChange(value);
                  duplicate.clear();
                }}
                onBlur={field.onBlur}
                error={errors.phone?.message}
                className="h-9 rounded-lg font-mono text-xs"
              />
            )}
          />
        </FormField>
        <FormField id="contact-phone-type" label="Type">
          <Controller
            control={control}
            name="phoneType"
            render={({ field }) => (
              <SegmentedControl ariaLabel="Phone type" value={field.value} onChange={field.onChange} options={PHONE_TYPE_OPTIONS} />
            )}
          />
        </FormField>
      </div>

      <FormField id="contact-email" label="Email address (optional)" error={errors.email?.message}>
        <Input id="contact-email" type="email" placeholder="hello@example.com" {...invalid('email')} {...register('email')} />
      </FormField>

      <DuplicatePhoneAlert names={duplicate.names} phone={phone} />

      <div className="flex items-center justify-end gap-2 border-t border-border pt-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} className="h-9 px-4 text-xs font-semibold">
          Cancel
        </Button>
        <Button type="submit" variant="brand" size="sm" disabled={isSubmitting} className="h-9 px-4 text-xs font-semibold">
          {isSubmitting ? 'Saving...' : contact ? 'Save changes' : duplicate.names.length > 0 ? 'Add anyway' : 'Save contact'}
        </Button>
      </div>
    </form>
  );
}

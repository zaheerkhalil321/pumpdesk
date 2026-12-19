import { SettingsPage } from '@/components/settings/settings-page';
import { getCompanyLogoUrl, getCompanyProfile } from '@/features/company/server/queries';
import { listSuppliers } from '@/features/suppliers/server/queries';
import { listInventoryItems } from '@/features/inventory/server/queries';
import { INVENTORY_EDITORS } from '@/features/inventory/schemas';
import { listPourTypes } from '@/features/pour-types/server/queries';
import { listTags } from '@/features/tags/server/queries';
import { listItemUseCounts } from '@/features/lists/server/queries';
import { listYards } from '@/features/yards/server/queries';
import { listBranches } from '@/features/branches/server/queries';
import { BRANCH_EDITORS } from '@/features/branches/schemas';
import { listNotificationRules } from '@/features/notifications/server/queries';
import { getMyAccount } from '@/features/account/server/queries';
import { requireSession } from '@/server/session';

export default async function Page() {
  const [session, suppliers, inventory, pourTypes, tags, supplierUses, pourTypeUses, inventoryUses, tagUses, logoUrl, yards, branches, profile, notificationRules, account] = await Promise.all([
    requireSession(),
    listSuppliers(),
    listInventoryItems(),
    listPourTypes(),
    listTags(),
    listItemUseCounts('supplier'),
    listItemUseCounts('pour_type'),
    listItemUseCounts('inventory'),
    listItemUseCounts('tag'),
    getCompanyLogoUrl(),
    listYards(),
    listBranches(),
    getCompanyProfile(),
    listNotificationRules(),
    getMyAccount(),
  ]);
  const canEditBranches = (BRANCH_EDITORS as readonly string[]).includes(session.role);
  return (
    <SettingsPage
      suppliers={suppliers}
      inventory={inventory}
      pourTypes={pourTypes}
      tags={tags}
      listUseCounts={{ supplier: supplierUses, pour_type: pourTypeUses, inventory: inventoryUses, tag: tagUses }}
      canEditLists={(INVENTORY_EDITORS as readonly string[]).includes(session.role)}
      logoUrl={logoUrl}
      yards={yards}
      branches={branches}
      canEditBranches={canEditBranches}
      profile={profile}
      notificationRules={notificationRules}
      canEditNotifications={session.role === 'owner' || session.role === 'admin'}
      account={account}
    />
  );
}

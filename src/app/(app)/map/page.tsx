import { TruckMap } from '@/components/map/truck-map';
import { getMapHome, listTrucksOnMap } from '@/features/map/server/queries';

export default async function MapPage() {
  const [trucks, home] = await Promise.all([listTrucksOnMap(), getMapHome()]);
  return <TruckMap trucks={trucks} home={home} />;
}

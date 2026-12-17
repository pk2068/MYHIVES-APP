import { describe, expect, it } from 'vitest';
import { Users } from '#database/models-ts/users.js';
import { Locations } from '#database/models-ts/locations.js';
import { Hives } from '#database/models-ts/hives.js';
import { sequelizeInstance } from '#database/connect.js';
import { LocationRepository } from '#repositories/implementations/location-repository.js';
import { HiveRepository } from '#repositories/implementations/hive-repository.js';

describe('location-driven hive activation', () => {
  it('reactivates only hives deactivated by the location and preserves independent inactive state', async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let userId: string | undefined;

    try {
      const user = await Users.create({
        username: `location-state-${suffix}`,
        email: `location-state-${suffix}@example.test`,
        is_active: true,
      });
      userId = user.user_id!;

      const location = await Locations.create({
        user_id: userId,
        name: `Location state ${suffix}`,
        is_active: true,
      });

      const shouldRestore = await Hives.create({
        location_id: location.location_id!,
        hive_name: 'Hive to restore',
        is_active: true,
      });
      const manuallyKeptInactive = await Hives.create({
        location_id: location.location_id!,
        hive_name: 'Hive manually deactivated',
        is_active: true,
      });
      const inactiveBeforeLocation = await Hives.create({
        location_id: location.location_id!,
        hive_name: 'Hive already inactive',
        is_active: false,
      });

      const locationRepository = new LocationRepository(sequelizeInstance);
      const hiveRepository = new HiveRepository(sequelizeInstance);

      const [deactivatedCount] = await locationRepository.update(location.location_id!, { is_active: false });
      expect(deactivatedCount).toBe(1);

      await shouldRestore.reload();
      await manuallyKeptInactive.reload();
      await inactiveBeforeLocation.reload();
      expect(shouldRestore.is_active).toBe(false);
      expect(shouldRestore.deactivated_by_location).toBe(true);
      expect(manuallyKeptInactive.deactivated_by_location).toBe(true);
      expect(inactiveBeforeLocation.is_active).toBe(false);
      expect(inactiveBeforeLocation.deactivated_by_location).toBe(false);

      // A direct hive update represents an independent user decision and
      // must cancel the location-restoration marker.
      await hiveRepository.update(
        manuallyKeptInactive.hive_id!,
        { is_active: false },
        location.location_id!,
      );

      const [reactivatedCount] = await locationRepository.update(location.location_id!, { is_active: true });
      expect(reactivatedCount).toBe(1);

      await shouldRestore.reload();
      await manuallyKeptInactive.reload();
      await inactiveBeforeLocation.reload();

      expect(shouldRestore.is_active).toBe(true);
      expect(shouldRestore.deactivated_by_location).toBe(false);
      expect(manuallyKeptInactive.is_active).toBe(false);
      expect(manuallyKeptInactive.deactivated_by_location).toBe(false);
      expect(inactiveBeforeLocation.is_active).toBe(false);
      expect(inactiveBeforeLocation.deactivated_by_location).toBe(false);
    } finally {
      if (userId) await Users.destroy({ where: { user_id: userId } });
    }
  });
});

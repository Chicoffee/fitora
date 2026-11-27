import { authClient } from "../lib/supabase";
import { createCatalogRepository } from "./catalog";
import { createRentalRepository } from "./rentals";
import { createProfileRepository } from "./profiles";
import { createBookingRepository } from "./booking";
import { createOwnerRepository } from "./owner";
import { createLifecycleRepository } from "./lifecycle";
import { createSupportingRepository } from "./supporting";
import { createMediaRepository } from "./media";
export const mediaRepository = () => createMediaRepository(authClient());
export const supportingRepository = () =>
  createSupportingRepository(authClient());
export const lifecycleRepository = () =>
  createLifecycleRepository(authClient());
export const ownerRepository = () => createOwnerRepository(authClient());
export const bookingRepository = () => createBookingRepository(authClient());
export const catalogRepository = () => createCatalogRepository(authClient());
export const rentalRepository = () => createRentalRepository(authClient());
export const profileRepository = () => createProfileRepository(authClient());

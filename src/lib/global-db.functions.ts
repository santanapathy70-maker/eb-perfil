import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  readGlobalSnapshotServer,
  writeGlobalSnapshotServer,
  type GlobalJson,
  type GlobalStoreSnapshot,
} from "./global-db.server";

const RecordArraySchema = z
  .array(
    z.record(
      z.string(),
      z.custom<GlobalJson>(() => true),
    ),
  )
  .max(2500);

const SnapshotSchema = z.object({
  revision: z.number().int().min(0).max(1_000_000_000),
  updatedAt: z.string().max(64),
  users: RecordArraySchema,
  profiles: RecordArraySchema,
  user_roles: RecordArraySchema,
  trainings: RecordArraySchema,
  training_attendance: RecordArraySchema,
  promotions: RecordArraySchema,
  avisos_eb: RecordArraySchema,
  app_settings: RecordArraySchema,
  shop_items: RecordArraySchema,
  user_items: RecordArraySchema,
  vip_products: RecordArraySchema,
  roulette_prizes: RecordArraySchema,
  pix_orders: RecordArraySchema,
  bank_ledger: RecordArraySchema,
  promo_codes: RecordArraySchema,
  promo_redemptions: RecordArraySchema,
});

export const pullGlobalDatabase = createServerFn({ method: "GET" }).handler(async () => {
  return readGlobalSnapshotServer();
});

export const pushGlobalDatabase = createServerFn({ method: "POST" })
  .inputValidator((d) => SnapshotSchema.parse(d))
  .handler(async ({ data }) => {
    return writeGlobalSnapshotServer(data as GlobalStoreSnapshot);
  });

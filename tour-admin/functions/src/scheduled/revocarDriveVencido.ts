import { logger } from "firebase-functions";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { createDriveGateway } from "../drive/driveGateway";
import { revokeExpiredDriveFolders } from "../drive/revokeExpiredDriveFolders";
import { getDriveClient } from "../shared/googleClients";

export const revocarDriveVencido = onSchedule(
  { schedule: "30 3 * * *", timeZone: "America/El_Salvador" },
  async () => {
    const summary = await revokeExpiredDriveFolders(createDriveGateway(getDriveClient()));
    logger.info("revocarDriveVencido finished", summary);
  },
);

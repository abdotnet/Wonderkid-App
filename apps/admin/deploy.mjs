// Copies the exported dashboard into the API, which serves it at /admin.
import { cpSync, rmSync } from "node:fs";

const target = new URL("../../services/api/DesktopGames.Api/wwwroot/admin", import.meta.url);
rmSync(target, { recursive: true, force: true });
cpSync(new URL("./out", import.meta.url), target, { recursive: true });

import { Settings } from "luxon";

// Fail loudly on invalid DateTimes instead of silently producing "Invalid DateTime".
Settings.throwOnInvalid = true;
// Domain code must always pass an explicit zone; a half-hour-offset default exposes leaks.
Settings.defaultZone = "Asia/Kolkata";

declare module "luxon" {
  interface TSSettings {
    throwOnInvalid: true;
  }
}

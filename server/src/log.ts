/**
 * Server-side singleton wrapping the in-memory Public Log from @sealedexam/shared.
 *
 * In production, the log lives in its own process (its own organization, even),
 * and the EB calls it over the network. For dev/MVP we co-locate them.
 */

import { publiclog, crypto as cryptoLib } from "@sealedexam/shared";
import type { DevKeys } from "./devKeys.js";

let _log: publiclog.PublicLog | undefined;

export function getPublicLog(devKeys: DevKeys): publiclog.PublicLog {
  if (_log) return _log;
  _log = new publiclog.PublicLog({
    publicKey: cryptoLib.fromHex(devKeys.log.publicKey),
    privateKey: cryptoLib.fromHex(devKeys.log.privateKey),
  });
  return _log;
}

/**
 * Replays oracle scenarios through the TypeScript SCORTEDriver and produces records in exactly
 * the shape oracle/sco-oracle.js writes for the original jar.
 */
import { SCORTEDriver } from "../src/sco-rte/driver.ts";
import { CMIRequest } from "../src/datamodel/request.ts";
import { DMErrorManager } from "../src/datamodel/errors.ts";
import { JavaException, setJavaProfile, type JavaProfile } from "../src/java/runtime.ts";
import type { Scenario } from "../oracle/scenarios.ts";

export interface CallRecord {
  ret: string | null;
  thr: string | null;
  log: [string, string][];
  err: string;
}
export interface ScenarioRecord {
  name: string;
  results: CallRecord[];
}

/** java.lang.X / java.util.X are recorded without the package, as the oracle does. */
const JAVA_PACKAGE: Record<string, string> = {
  NumberFormatException: "NumberFormatException",
  NullPointerException: "NullPointerException",
  ArrayIndexOutOfBoundsException: "ArrayIndexOutOfBoundsException",
  StringIndexOutOfBoundsException: "StringIndexOutOfBoundsException",
  IndexOutOfBoundsException: "IndexOutOfBoundsException",
  NoSuchElementException: "NoSuchElementException",
  ClassCastException: "ClassCastException",
  IllegalArgumentException: "IllegalArgumentException",
  RuntimeException: "RuntimeException",
};

export function replayScenario(sc: Scenario, profile: JavaProfile = "8"): ScenarioRecord {
  setJavaProfile(profile);
  DMErrorManager.resetShared();
  CMIRequest.resetShared();
  let sink: [string, string][] = [];
  const driver = new SCORTEDriver({
    log: (e) => sink.push([e.type, e.message]),
    launchSCO: () => {},
    terminateTest: () => {},
  });
  driver.setupDataModel(sc.config);
  const results: CallRecord[] = [];
  for (const call of sc.calls) {
    sink = [];
    const [name, a, b] = call;
    const rec: CallRecord = { ret: null, thr: null, log: [], err: "" };
    try {
      let r: string;
      switch (name) {
        case "LMSInitialize": r = driver.LMSInitialize(a); break;
        case "LMSFinish": r = driver.LMSFinish(a); break;
        case "LMSGetValue": r = driver.LMSGetValue(a); break;
        case "LMSSetValue": r = driver.LMSSetValue(a, b); break;
        case "LMSCommit": r = driver.LMSCommit(a); break;
        case "LMSGetLastError": r = driver.LMSGetLastError(); break;
        case "LMSGetErrorString": r = driver.LMSGetErrorString(a); break;
        case "LMSGetDiagnostic": r = driver.LMSGetDiagnostic(a); break;
        default: throw new Error("unknown call " + name);
      }
      rec.ret = r;
    } catch (e) {
      if (!(e instanceof JavaException)) throw e; // a real bug in the port, not reproduced Java behavior
      rec.thr = JAVA_PACKAGE[e.javaClass] ?? e.javaClass;
    }
    rec.log = sink;
    rec.err = driver.peekErrorCode();
    results.push(rec);
  }
  return { name: sc.name, results };
}

/**
 * Ports of org.adl.datamodels.SCODataManager (one learner's cmi.* data for one SCO) and
 * org.adl.datamodels.DataModelInterface (LMSGetValue / LMSSetValue entry points).
 */
import {
  CMICategory,
  CMIComments,
  CMICommentsFromLms,
  CMICore,
  CMIInteractions,
  CMILaunchData,
  CMIObjectives,
  CMIStudentData,
  CMIStudentPreference,
  CMISuspendData,
} from "./categories.ts";
import { CMIRequest } from "./request.ts";
import type { DMErrorManager } from "./errors.ts";
import { JavaException, StringTokenizer } from "../java/runtime.ts";

const CMI_VERSION = "3.4";

export class SCODataManager {
  core = new CMICore();
  suspend_data = new CMISuspendData();
  launch_data = new CMILaunchData();
  comments = new CMIComments();
  comments_from_lms = new CMICommentsFromLms();
  objectives = new CMIObjectives();
  interactions = new CMIInteractions();
  student_data = new CMIStudentData();
  student_preference = new CMIStudentPreference();

  /** SCODataManager's public fields; a base category dispatches only when it names one of these. */
  private category(base: string): CMICategory | null {
    switch (base) {
      case "core":
        return this.core;
      case "suspend_data":
        return this.suspend_data;
      case "launch_data":
        return this.launch_data;
      case "comments":
        return this.comments;
      case "comments_from_lms":
        return this.comments_from_lms;
      case "objectives":
        return this.objectives;
      case "interactions":
        return this.interactions;
      case "student_data":
        return this.student_data;
      case "student_preference":
        return this.student_preference;
      default:
        return null;
    }
  }

  getValue(req: CMIRequest, err: DMErrorManager): string {
    const base = req.getBaseCategory();
    return base === "_version" ? CMI_VERSION : this.processRequest(base, req, err);
  }

  setValue(req: CMIRequest, err: DMErrorManager): void {
    const base = req.getBaseCategory();
    this.processRequest(base, req, err);
  }

  /**
   * Original: Class.forName("org.adl.datamodels.cmi.CMI" + CamelCase(base)) then getField(base),
   * then Method.invoke(performGet|performSet). Both lookup failures record 401. Every exception
   * thrown inside the invoked method is wrapped in InvocationTargetException and SILENTLY
   * swallowed: the call returns "" and the error code is whatever was last set.
   */
  private processRequest(base: string, req: CMIRequest, err: DMErrorManager): string {
    const cat = this.category(base);
    if (cat === null) {
      err.recNotImplementedError(req);
      return "";
    }
    try {
      if (req.isForASetRequest()) {
        cat.performSet(req, err);
        return "";
      }
      return cat.performGet(req, err);
    } catch (e) {
      if (e instanceof JavaException) return "";
      throw e;
    }
  }
}

export class DataModelInterface {
  processGet(name: string | null, dm: SCODataManager, err: DMErrorManager): string {
    if (this.isValidRequest(name)) {
      return dm.getValue(new CMIRequest(name, true), err);
    }
    err.SetCurrentErrorCode("201");
    return "";
  }

  processSet(nameCommaValue: string, dm: SCODataManager, err: DMErrorManager): void {
    const first = new StringTokenizer(nameCommaValue, ",").nextToken();
    if (this.isValidRequest(first)) {
      dm.setValue(new CMIRequest(nameCommaValue, false), err);
    } else {
      err.SetCurrentErrorCode("201");
    }
  }

  /** Quirk: the "fewer than 2 tokens" result is immediately overwritten; only the first token matters. */
  private isValidRequest(name: string | null): boolean {
    const st = new StringTokenizer(name, ".");
    st.countTokens();
    return st.nextToken() === "cmi";
  }
}

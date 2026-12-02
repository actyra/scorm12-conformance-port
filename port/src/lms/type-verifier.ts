/**
 * Port of org.adl.testsuite.rte.lms.TypeVerifier: the LMS test's check of a value an LMS returned from
 * LMSGetValue(element). It finds the data model element by Java reflection over org.adl.datamodels.SCODataVerifier
 * (Class.getField, Class.getMethod with names built from the request), then calls the element's
 * DataModelValidator check on the value.
 *
 * Reflection is replaced by explicit tables (each class's public fields, and its public no-argument methods
 * with what they return), checked against what Java reflection reports on the original classes
 * (oracle/lms/reflection-golden.json). The exceptions the original catches are printed by it
 * (System.out.println); the port records the same lines in `printed`. The exceptions it does not catch
 * (a ClassCastException where a field or getter is not the expected type, and whatever CMIRequest throws)
 * propagate as JavaException, as they reached the SCO's script in the original.
 */
import { Element } from "../datamodel/element.ts";
import { VALIDATORS } from "../datamodel/validator.ts";
import { CMIRequest } from "../datamodel/request.ts";
import {
  CMICategory, CMIComments, CMICommentsFromLms, CMICore, CMIInteractionData, CMIInteractions, CMILaunchData, CMIObjectiveData,
  CMIObjectives, CMIResponse, CMIScore, CMIStudentData, CMIStudentPreference, CMISuspendData, type FieldValue,
} from "../datamodel/categories.ts";
import type { DMErrorManager } from "../datamodel/errors.ts";
import { JavaException, isJava, throwJava } from "../java/runtime.ts";

const CMI = "org.adl.datamodels.cmi.";

/** A category with no fields of its own; what `new CMICategory(true)` makes. */
class PlainCMICategory extends CMICategory {
  constructor() {
    super(true);
  }
  protected publicFields(): Record<string, FieldValue> {
    return {};
  }
  performGet(_req: CMIRequest, _err: DMErrorManager): string {
    throw new Error("not used by TypeVerifier");
  }
  performSet(_req: CMIRequest, _err: DMErrorManager): void {
    throw new Error("not used by TypeVerifier");
  }
}

/** org.adl.datamodels.cmi.CMIObjectivesUtil */
export class CMIObjectivesUtil extends PlainCMICategory {
  objectives = new CMIObjectiveData();
  protected override publicFields(): Record<string, FieldValue> {
    return { objectives: this.objectives };
  }
}

/** org.adl.datamodels.cmi.CMIInteractionDataUtil */
export class CMIInteractionDataUtil extends PlainCMICategory {
  id = new Element("", "checkIdentifier", "NULL", true, false, false);
  objectives = new Element("", "checkString255", "NULL", true, false, false);
  time = new Element("", "checkTime", "NULL", true, false, false);
  type = new Element("", "checkVocabulary", "Interaction", true, false, false);
  correct_responses = new Element("", "checkFeedback", "NULL", true, false, false);
  weighting = new Element("", "checkDecimal", "NULL", true, false, false);
  student_response = new Element("", "checkFeedback", "NULL", true, false, false);
  result = new Element("", "checkVocabulary", "Result", true, false, false);
  latency = new Element("", "checkTimespan", "NULL", true, false, false);
  protected override publicFields(): Record<string, FieldValue> {
    return {
      id: this.id, objectives: this.objectives, time: this.time, type: this.type, correct_responses: this.correct_responses,
      weighting: this.weighting, student_response: this.student_response, result: this.result, latency: this.latency,
    };
  }
}

/** org.adl.datamodels.cmi.CMIInteractionsUtil (made with writeable false; TypeVerifier never asks) */
export class CMIInteractionsUtil extends PlainCMICategory {
  interactions = new CMIInteractionDataUtil();
  protected override publicFields(): Record<string, FieldValue> {
    return { interactions: this.interactions };
  }
}

/** org.adl.datamodels.SCODataVerifier: not a CMICategory; only its public fields matter here */
export class SCODataVerifier {
  core = new CMICore();
  suspend_data = new CMISuspendData();
  launch_data = new CMILaunchData();
  comments = new CMIComments();
  comments_from_lms = new CMICommentsFromLms();
  objectives = new CMIObjectivesUtil();
  interactions = new CMIInteractionsUtil();
  student_data = new CMIStudentData();
  student_preference = new CMIStudentPreference();
  getField(name: string): FieldValue {
    const f: Record<string, FieldValue> = {
      core: this.core, suspend_data: this.suspend_data, launch_data: this.launch_data, comments: this.comments,
      comments_from_lms: this.comments_from_lms, objectives: this.objectives, interactions: this.interactions,
      student_data: this.student_data, student_preference: this.student_preference,
    };
    if (!Object.prototype.hasOwnProperty.call(f, name)) throwJava("NoSuchFieldException", name);
    return f[name]!;
  }
}

type Reflective = CMICategory | SCODataVerifier;

/** each class TypeVerifier can reach: its Java name, and its public no-argument methods named get... */
interface ClassInfo {
  name: string;
  /** method name -> the public field it returns, or "(other)" for a value that is not one of them */
  getters: Record<string, string>;
}
// Object.getClass() is inherited by every class; it returns a Class, never an Element
const OBJECT_GETTERS = { getClass: "(other)" };
export const CLASSES: ReadonlyMap<Function, ClassInfo> = new Map<Function, ClassInfo>([
  [SCODataVerifier, {
    name: "org.adl.datamodels.SCODataVerifier",
    getters: {
      ...OBJECT_GETTERS, getComments: "comments", getCommentsFromLMS: "comments_from_lms", getCore: "core", getInteractions: "interactions",
      getLaunchData: "launch_data", getObjectives: "objectives", getStudentData: "student_data",
      getStudentPreference: "student_preference", getSuspendData: "suspend_data",
    },
  }],
  [PlainCMICategory, { name: `${CMI}CMICategory`, getters: { ...OBJECT_GETTERS } }],
  [CMIComments, { name: `${CMI}CMIComments`, getters: { ...OBJECT_GETTERS, getComments: "comments" } }],
  [CMICommentsFromLms, { name: `${CMI}CMICommentsFromLms`, getters: { ...OBJECT_GETTERS, getCommentsFromLms: "comments_from_lms" } }],
  [CMICore, {
    name: `${CMI}CMICore`,
    getters: {
      ...OBJECT_GETTERS, getChildren: "(other)", getCredit: "credit", getEntry: "entry", getExit: "exit", getLessonLocation: "lesson_location",
      getLessonMode: "lesson_mode", getLessonStatus: "lesson_status", getScore: "score", getSessionTime: "session_time",
      getStudentId: "student_id", getStudentName: "student_name", getTotalTime: "total_time",
    },
  }],
  [CMIInteractionData, {
    name: `${CMI}CMIInteractionData`,
    getters: {
      ...OBJECT_GETTERS, getCorrectResponses: "correct_responses", getID: "id", getLatency: "latency", getObjID: "objectives",
      getResult: "result", getStudentResponse: "student_response", getTime: "time", getType: "type", getWeighting: "weighting",
    },
  }],
  [CMIInteractionDataUtil, {
    name: `${CMI}CMIInteractionDataUtil`,
    getters: {
      ...OBJECT_GETTERS, getCorrectResponses: "correct_responses", getID: "id", getLatency: "latency", getObjID: "objectives",
      getResult: "result", getStudentResponse: "student_response", getTime: "time", getType: "type", getWeighting: "weighting",
    },
  }],
  [CMIInteractions, { name: `${CMI}CMIInteractions`, getters: { ...OBJECT_GETTERS, getChildren: "(other)", getInteractions: "interactions" } }],
  [CMIInteractionsUtil, { name: `${CMI}CMIInteractionsUtil`, getters: { ...OBJECT_GETTERS, getInteractions: "interactions" } }],
  [CMILaunchData, { name: `${CMI}CMILaunchData`, getters: { ...OBJECT_GETTERS, getLaunchData: "launch_data" } }],
  [CMIObjectiveData, {
    name: `${CMI}CMIObjectiveData`,
    getters: { ...OBJECT_GETTERS, getChildren: "(other)", getId: "id", getScore: "score", getStatus: "status" },
  }],
  [CMIObjectives, { name: `${CMI}CMIObjectives`, getters: { ...OBJECT_GETTERS, getChildren: "(other)", getObjectives: "objectives" } }],
  [CMIObjectivesUtil, { name: `${CMI}CMIObjectivesUtil`, getters: { ...OBJECT_GETTERS, getObjectives: "objectives" } }],
  [CMIResponse, { name: `${CMI}CMIResponse`, getters: { ...OBJECT_GETTERS, getPattern: "pattern" } }],
  [CMIScore, { name: `${CMI}CMIScore`, getters: { ...OBJECT_GETTERS, getChildren: "(other)", getMax: "max", getMin: "min", getRaw: "raw" } }],
  [CMIStudentData, {
    name: `${CMI}CMIStudentData`,
    getters: {
      ...OBJECT_GETTERS, getChildren: "(other)", getMasteryScore: "mastery_score", getMaxTimeAllowed: "max_time_allowed",
      getTimeLimitAction: "time_limit_action",
    },
  }],
  [CMIStudentPreference, {
    name: `${CMI}CMIStudentPreference`,
    getters: { ...OBJECT_GETTERS, getAudio: "audio", getLanguage: "language", getSpeed: "speed", getText: "text" },
  }],
  [CMISuspendData, { name: `${CMI}CMISuspendData`, getters: { ...OBJECT_GETTERS, getSuspendData: "suspend_data" } }],
]);

function classOf(o: Reflective): ClassInfo {
  const info = CLASSES.get(o.constructor);
  if (info === undefined) throw new Error(`TypeVerifier port: no class table for ${o.constructor.name}`);
  return info;
}

/** what `catch (X e) { System.out.println(e); }` prints: Throwable.toString() */
function printedForm(e: JavaException): string {
  const pkg = e.javaClass === "InvocationTargetException" ? "java.lang.reflect." : "java.lang.";
  const message = e.message.startsWith(`${e.javaClass}: `) ? e.message.slice(e.javaClass.length + 2) : "";
  return message === "" ? `${pkg}${e.javaClass}` : `${pkg}${e.javaClass}: ${message}`;
}

/** String.equalsIgnoreCase: same length, and each pair of chars equal as is, upper-cased, or lower-cased */
export function equalsIgnoreCase(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const y = b[i]!;
    if (x === y) continue;
    const ux = upperChar(x);
    const uy = upperChar(y);
    if (ux === uy) continue;
    if (lowerChar(ux) === lowerChar(uy)) continue;
    return false;
  }
  return true;
}
/** Character.toUpperCase(char): a single char, so a letter whose upper case is two chars ("ß") stays as it is */
function upperChar(c: string): string {
  const u = c.toUpperCase();
  return u.length === 1 ? u : c;
}
function lowerChar(c: string): string {
  const l = c.toLowerCase();
  return l.length === 1 ? l : c;
}

/** java.util.StringTokenizer(s, "_", false): the non-empty runs between "_" */
function tokens(s: string): string[] {
  return s.split("_").filter((t) => t !== "");
}

export class TypeVerifier {
  /** the lines the original prints while checking (exceptions it catches), oldest first */
  readonly printed: string[] = [];
  private numberOfIndices = 0;
  private numberOfSubCategories = 0;

  private println(e: JavaException): void {
    this.printed.push(printedForm(e));
  }

  verifyType(element: string, value: string | null): string {
    if (value === null) value = "";
    const req = new CMIRequest(element, true);
    let ok: boolean;
    if (req.isAChildrenRequest()) ok = value.length >= 0;
    else if (req.isACountRequest()) ok = value.length >= 0;
    else if (req.isAVersionRequest()) ok = value.length > 0;
    else ok = this.processRequest(req, value);
    return ok ? "true" : "false";
  }

  private processRequest(req: CMIRequest, value: string): boolean {
    const verifier = new SCODataVerifier();
    const base = this.convertString(req.getBaseCategory());
    const category = this.findCategory(verifier, req);
    let method = "get";
    if (req.getTotalNumTokens() > 2) {
      method = method + this.convertString(req.getElement());
      if (equalsIgnoreCase(method, "getClass")) method = "getTheClass";
    } else {
      method = method + base;
    }
    const element = this.findElement(category, method);
    return this.doCheck(element, value);
  }

  private findCategory(verifier: SCODataVerifier, req: CMIRequest): CMICategory {
    let category: CMICategory = new PlainCMICategory();
    this.numberOfSubCategories = req.getNumSubCat();
    this.numberOfIndices = req.getNumIndices();
    let baseCategory = this.determineCategory(verifier, req.getBaseCategory());
    const baseIsObjectives = equalsIgnoreCase(req.getBaseCategory(), "objectives");
    if (this.numberOfSubCategories === 0 && this.numberOfIndices === 0) {
      category = baseCategory;
    } else if (this.numberOfSubCategories > 0 && this.numberOfIndices === 0) {
      let n = 0;
      while (n < this.numberOfSubCategories) {
        const sub = req.getSubCategory(n);
        category = this.determineCategory(baseCategory, sub);
        if (++n === this.numberOfSubCategories) continue;
        baseCategory = category;
      }
    } else if (this.numberOfSubCategories === 0 && this.numberOfIndices > 0) {
      category = baseIsObjectives ? this.determineCategory(baseCategory, req.getBaseCategory()) : baseCategory;
    } else {
      let n = 0;
      while (this.numberOfSubCategories > 0) {
        const sub = req.getSubCategory(n);
        --this.numberOfSubCategories;
        ++n;
        if (equalsIgnoreCase(req.getBaseCategory(), "objectives")) {
          const objectives = this.determineCategory(baseCategory, req.getBaseCategory());
          if (equalsIgnoreCase(sub, "status")) {
            category = objectives;
            this.numberOfSubCategories = 0;
            continue;
          }
          category = this.determineCategory(objectives, sub);
          this.numberOfSubCategories = 0;
          continue;
        }
        category = this.determineCategory(baseCategory, sub);
        if (this.numberOfSubCategories <= 0) continue;
        baseCategory = category;
      }
    }
    return category;
  }

  /** Class.getField(name) on the object; an array field gives a new instance of its element type (none exist) */
  private determineCategory(object: Reflective, name: string): CMICategory {
    let category: CMICategory = new PlainCMICategory();
    try {
      const v = object.getField(name);
      // (CMICategory) field.get(object): not caught when the field holds something else
      if (!(v instanceof CMICategory)) throwJava("ClassCastException", `${javaTypeName(v)} cannot be cast to ${CMI}CMICategory`);
      category = v;
    } catch (e) {
      if (isJava(e, "NoSuchFieldException")) this.println(e);
      else throw e;
    }
    return category;
  }

  private findElement(category: CMICategory, method: string): Element {
    let element = new Element();
    const info = classOf(category);
    const gives = Object.prototype.hasOwnProperty.call(info.getters, method) ? info.getters[method] : undefined;
    if (gives === undefined) {
      this.println(new JavaException("NoSuchMethodException", `${info.name}.${method}()`));
      return element;
    }
    // (Element) method.invoke(category): not caught when the getter returns something else
    const v = gives === "(other)" ? null : category.getField(gives);
    if (!(v instanceof Element)) throwJava("ClassCastException", `${v === null ? "(other)" : javaTypeName(v)} cannot be cast to org.adl.datamodels.Element`);
    element = v;
    return element;
  }

  private doCheck(element: Element, value: string): boolean {
    const type = element.getType();
    if (type === "" || !Object.prototype.hasOwnProperty.call(VALIDATORS, type)) {
      this.println(new JavaException("NoSuchMethodException", `org.adl.datamodels.DataModelValidator.${type}(org.adl.datamodels.Element, java.lang.String)`));
      return false;
    }
    try {
      return VALIDATORS[type](element, value);
    } catch (e) {
      if (e instanceof JavaException) {
        this.println(new JavaException("InvocationTargetException"));
        return false;
      }
      throw e;
    }
  }

  private convertString(s: string): string {
    return tokens(s).map((t) => this.fixWord(t)).join("");
  }

  private fixWord(s: string): string {
    return s.substring(0, 1).toUpperCase() + s.substring(1);
  }
}

function javaTypeName(v: unknown): string {
  if (v instanceof Element) return "org.adl.datamodels.Element";
  if (v instanceof CMICategory || v instanceof SCODataVerifier) return CLASSES.get((v as Reflective).constructor)?.name ?? "?";
  return "java.util.Vector";
}

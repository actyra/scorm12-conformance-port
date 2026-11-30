/**
 * Ports of org.adl.datamodels.cmi.CMICategory and its subclasses (the SCORM 1.2 "cmi.*" tree).
 *
 * Java reflection (`getClass().getField(name)` + cast to Element) is replaced by an explicit
 * table of each class's PUBLIC fields, so lookups fail (NoSuchFieldException) and casts fail
 * (ClassCastException) for exactly the same names as in the original.
 */
import { Element } from "./element.ts";
import { VALIDATORS } from "./validator.ts";
import type { DMErrorManager } from "./errors.ts";
import type { CMIRequest } from "./request.ts";
import { JavaException, JavaVector, isJava, parseJavaInt, throwJava } from "../java/runtime.ts";

export type FieldValue = Element | CMICategory | JavaVector<unknown>;

export abstract class CMICategory {
  protected writeable: boolean;
  constructor(writeable: boolean) {
    this.writeable = writeable;
  }
  isWriteable(): boolean {
    return this.writeable;
  }

  /** The class's public instance fields, by Java field name. */
  protected abstract publicFields(): Record<string, FieldValue>;

  /** Class.getField(name).get(this); throws NoSuchFieldException for unknown names. */
  getField(name: string): FieldValue {
    const f = this.publicFields();
    if (!Object.prototype.hasOwnProperty.call(f, name)) throwJava("NoSuchFieldException", name);
    return f[name];
  }

  /** (Element) field.get(object) */
  protected elementField(name: string): Element {
    const v = this.getField(name);
    if (!(v instanceof Element)) throwJava("ClassCastException", name);
    return v;
  }

  determineElementValue(name: string, err: DMErrorManager): string {
    let out = "";
    try {
      const el = this.elementField(name);
      if (el.isReadable()) out = el.getValue();
      else err.SetCurrentErrorCode("404");
    } catch (e) {
      if (isJava(e, "NoSuchFieldException")) err.SetCurrentErrorCode(name === "_count" ? "203" : "201");
      else throw e;
    }
    return out;
  }

  doSet(name: string, value: string, err: DMErrorManager): void {
    try {
      const el = this.elementField(name);
      if (el.isImplemented()) {
        if (el.isWriteable()) {
          if (this.validateType(el, value, err)) {
            el.setValue(value);
            err.SetCurrentErrorCode("0");
          } else {
            err.SetCurrentErrorCode("405");
          }
        } else {
          err.SetCurrentErrorCode("403");
        }
      } else if (el.isMandatory()) {
        err.SetCurrentErrorCode("401");
      } else {
        err.SetCurrentErrorCode("0");
      }
    } catch (e) {
      if (isJava(e, "NoSuchFieldException")) err.SetCurrentErrorCode("201");
      else throw e;
    }
  }

  /** Reflective call of DataModelValidator.<type>(Element, String); any exception inside -> 101, false. */
  protected validateType(el: Element, value: string, err: DMErrorManager): boolean {
    const type = el.getType();
    if (type === "") {
      err.SetCurrentErrorCode("101"); // NoSuchMethodException
      return false;
    }
    try {
      return VALIDATORS[type](el, value);
    } catch (e) {
      if (e instanceof JavaException) {
        err.SetCurrentErrorCode("101"); // InvocationTargetException
        return false;
      }
      throw e;
    }
  }

  abstract performGet(req: CMIRequest, err: DMErrorManager): string;
  abstract performSet(req: CMIRequest, err: DMErrorManager): void;
}

/** new Integer(s) reporting NumberFormatException as null. */
function intOrNull(s: string): number | null {
  try {
    return parseJavaInt(s);
  } catch (e) {
    if (isJava(e, "NumberFormatException")) return null;
    throw e;
  }
}

export class CMIScore extends CMICategory {
  raw = new Element("", "checkScoreDecimal", "NULL", true, true, true);
  min = new Element("", "checkScoreDecimal", "NULL", true, true, true);
  max = new Element("", "checkScoreDecimal", "NULL", true, true, true);
  constructor() {
    super(true);
  }
  protected publicFields(): Record<string, FieldValue> {
    return { raw: this.raw, min: this.min, max: this.max };
  }
  getChildren(): string {
    return "raw,min,max";
  }
  isValidRequest(req: CMIRequest): boolean {
    const s = req.getNextToken();
    if (s === "_children") return true;
    if (s === "raw" || s === "min" || s === "max") {
      return req.hasMoreTokensToProcess() ? req.isAChildrenRequest() : true;
    }
    return false;
  }
  performGet(req: CMIRequest, err: DMErrorManager): string {
    let out = "";
    const tok = req.getNextToken();
    if (req.hasMoreTokensToProcess()) {
      if (req.isAKeywordRequest()) err.recGetKeyWordError(req.getElement());
      else err.recNotImplementedError(req);
    } else if (req.isAChildrenRequest()) {
      out = this.getChildren();
      err.SetCurrentErrorCode("0");
    } else {
      out = this.determineElementValue(tok, err);
    }
    return out;
  }
  performSet(req: CMIRequest, err: DMErrorManager): void {
    const tok = req.getNextToken();
    if (req.hasMoreTokensToProcess()) {
      err.recNotImplementedError(req);
    } else {
      const v = req.getValue();
      if (!req.isAKeywordRequest()) this.doSet(tok, v, err);
      else err.recKeyWordError(tok);
    }
  }
}

export class CMICore extends CMICategory {
  credit = new Element("", "checkVocabulary", "Credit", false, true, true);
  entry = new Element("", "checkVocabulary", "Entry", false, true, true);
  exit = new Element("", "checkVocabulary", "Exit", true, false, true);
  lesson_location = new Element("", "checkString255", "NULL", true, true, true);
  lesson_mode = new Element("", "checkVocabulary", "Mode", false, true, true);
  lesson_status = new Element("", "checkVocabulary", "Status", true, true, true);
  score = new CMIScore();
  session_time = new Element("", "checkTimespan", "NULL", true, false, true);
  student_id = new Element("", "checkIdentifier", "NULL", false, true, true);
  student_name = new Element("", "checkString255", "NULL", false, true, true);
  total_time = new Element("", "checkTimespan", "NULL", false, true, true);
  constructor() {
    super(true);
  }
  protected publicFields(): Record<string, FieldValue> {
    return {
      credit: this.credit,
      entry: this.entry,
      exit: this.exit,
      lesson_location: this.lesson_location,
      lesson_mode: this.lesson_mode,
      lesson_status: this.lesson_status,
      score: this.score,
      session_time: this.session_time,
      student_id: this.student_id,
      student_name: this.student_name,
      total_time: this.total_time,
    };
  }
  getChildren(): string {
    return "student_id,student_name,lesson_location,credit,lesson_status,entry,score,total_time,lesson_mode,exit,session_time";
  }
  performGet(req: CMIRequest, err: DMErrorManager): string {
    let out = "";
    if (req.getTotalNumTokens() >= 3) {
      const tok = req.getNextToken();
      if (req.hasMoreTokensToProcess()) out = this.processSubcategory(req, tok, err);
      else out = req.isAChildrenRequest() ? this.getChildren() : this.determineElementValue(tok, err);
    } else {
      err.recNotImplementedError(req);
    }
    req.done();
    return out;
  }
  performSet(req: CMIRequest, err: DMErrorManager): void {
    if (req.getTotalNumTokens() >= 3) {
      const tok = req.getNextToken();
      if (req.hasMoreTokensToProcess()) {
        this.processSubcategory(req, tok, err);
      } else {
        const v = req.getValue();
        if (req.isAKeywordRequest()) err.recKeyWordError(tok);
        else if (tok === "lesson_status" && v === "not attempted") err.SetCurrentErrorCode("405");
        else this.doSet(tok, v, err);
      }
    } else {
      err.recNotImplementedError(req);
    }
    req.done();
  }
  private processSubcategory(req: CMIRequest, tok: string, err: DMErrorManager): string {
    let out = "";
    try {
      this.getField(tok);
      if (req.isForASetRequest()) {
        if (req.isAKeywordRequest()) err.recKeyWordError(req.getElement());
        else this.score.performSet(req, err);
      } else if (tok === "score") {
        out = this.score.performGet(req, err);
      } else {
        err.recGetKeyWordError(req.getElement());
      }
    } catch (e) {
      if (isJava(e, "NoSuchFieldException")) err.SetCurrentErrorCode("401");
      else throw e;
    }
    return out;
  }
}

/** Shared shape of the four single-element categories. */
abstract class SingleElementCategory extends CMICategory {
  protected abstract readonly fieldName: string;
  protected abstract el(): Element;
  protected publicFields(): Record<string, FieldValue> {
    return { [this.fieldName]: this.el() };
  }
  performGet(req: CMIRequest, err: DMErrorManager): string {
    let out = "";
    if (req.hasMoreTokensToProcess()) {
      if (req.isAKeywordRequest()) err.recGetKeyWordError(req.getElement());
      else err.recNotImplementedError(req);
    } else {
      out = this.el().getValue();
    }
    req.done();
    return out;
  }
}

export class CMISuspendData extends SingleElementCategory {
  protected readonly fieldName = "suspend_data";
  suspend_data: Element;
  constructor(value = "") {
    super(true);
    this.suspend_data = new Element(value, "checkString4096", "NULL", true, true, true);
  }
  protected el(): Element {
    return this.suspend_data;
  }
  performSet(req: CMIRequest, err: DMErrorManager): void {
    if (req.hasMoreTokensToProcess()) err.recNotImplementedError(req);
    else this.doSet("suspend_data", req.getValue(), err);
    req.done();
  }
}

export class CMILaunchData extends SingleElementCategory {
  protected readonly fieldName = "launch_data";
  launch_data: Element;
  constructor(value = "") {
    super(false);
    this.launch_data = new Element(value, "checkString4096", "NULL", false, true, true);
  }
  protected el(): Element {
    return this.launch_data;
  }
  performSet(_req: CMIRequest, err: DMErrorManager): void {
    err.SetCurrentErrorCode("403");
  }
}

export class CMIComments extends SingleElementCategory {
  protected readonly fieldName = "comments";
  comments: Element;
  constructor(value = "") {
    super(true);
    this.comments = new Element(value, "checkString4096", "NULL", true, true, false);
  }
  protected el(): Element {
    return this.comments;
  }
  /** Quirk: appends to the existing comments; only the new fragment's length is checked. */
  performSet(req: CMIRequest, err: DMErrorManager): void {
    if (!req.hasMoreTokensToProcess()) {
      const v = req.getValue();
      if (v.length <= 4096) this.comments.setValue(this.comments.getValue() + v);
      else err.SetCurrentErrorCode("405");
    } else {
      err.recNotImplementedError(req);
    }
    req.done();
  }
}

export class CMICommentsFromLms extends SingleElementCategory {
  protected readonly fieldName = "comments_from_lms";
  comments_from_lms: Element;
  constructor(value = "") {
    super(true);
    this.comments_from_lms = new Element(value, "checkString4096", "NULL", false, true, false);
  }
  protected el(): Element {
    return this.comments_from_lms;
  }
  performSet(_req: CMIRequest, err: DMErrorManager): void {
    err.SetCurrentErrorCode("403");
  }
}

export class CMIStudentData extends CMICategory {
  mastery_score = new Element("", "checkDecimal", "NULL", false, true, false);
  max_time_allowed = new Element("", "checkTimespan", "NULL", false, true, false);
  time_limit_action = new Element("", "checkVocabulary", "TimeLimitAction", false, true, false);
  constructor() {
    super(true);
  }
  protected publicFields(): Record<string, FieldValue> {
    return {
      mastery_score: this.mastery_score,
      max_time_allowed: this.max_time_allowed,
      time_limit_action: this.time_limit_action,
    };
  }
  getChildren(): string {
    return "mastery_score,max_time_allowed,time_limit_action";
  }
  /** Quirk: never calls req.done(). */
  performGet(req: CMIRequest, err: DMErrorManager): string {
    let out = "";
    const tok = req.getNextToken();
    if (req.hasMoreTokensToProcess()) {
      if (req.isAKeywordRequest()) err.recGetKeyWordError(req.getElement());
      else err.recNotImplementedError(req);
    } else {
      out = req.isAChildrenRequest() ? this.getChildren() : this.determineElementValue(tok, err);
    }
    return out;
  }
  /** Quirk: never calls req.done(). */
  performSet(req: CMIRequest, err: DMErrorManager): void {
    const tok = req.getNextToken();
    if (req.hasMoreTokensToProcess()) {
      err.recNotImplementedError(req);
    } else {
      const v = req.getValue();
      if (!req.isAKeywordRequest()) this.doSet(tok, v, err);
      else err.recKeyWordError(tok);
    }
  }
}

export class CMIStudentPreference extends CMICategory {
  audio = new Element("", "checkSInteger", "NULL", true, true, true);
  language = new Element("", "checkString255", "NULL", true, true, true);
  speed = new Element("", "checkSInteger", "NULL", true, true, true);
  text = new Element("", "checkSInteger", "NULL", true, true, true);
  constructor() {
    super(true);
  }
  protected publicFields(): Record<string, FieldValue> {
    return { audio: this.audio, language: this.language, speed: this.speed, text: this.text };
  }
  /** Quirk: trailing comma. */
  getChildren(): string {
    return "audio,language,speed,text,";
  }
  performGet(req: CMIRequest, err: DMErrorManager): string {
    let out = "";
    if (req.getTotalNumTokens() >= 3) {
      const tok = req.getNextToken();
      if (req.hasMoreTokensToProcess()) {
        if (req.isAKeywordRequest()) err.recGetKeyWordError(req.getElement());
        else err.recNotImplementedError(req);
      } else {
        out = req.isAChildrenRequest() ? this.getChildren() : this.determineElementValue(tok, err);
      }
    } else {
      err.recNotImplementedError(req);
    }
    req.done();
    return out;
  }
  /**
   * audio/speed/text must parse (Integer.parseInt) and lie in their range, else 405 and the value
   * is NOT stored. Verified against the bytecode (re/javap, offsets 211-229: in range -> doSet,
   * else 405, both jump to done()); CFR 0.152 wrongly shows the 405 path falling through to doSet.
   */
  performSet(req: CMIRequest, err: DMErrorManager): void {
    if (req.getTotalNumTokens() >= 3) {
      const tok = req.getNextToken();
      if (req.hasMoreTokensToProcess()) {
        err.recNotImplementedError(req);
      } else if (req.isAChildrenRequest()) {
        err.recKeyWordError(tok);
      } else {
        const v = req.getValue();
        if (tok === "audio" || tok === "speed" || tok === "text") {
          const n = intOrNull(v);
          if (n === null) {
            err.SetCurrentErrorCode("405");
          } else if ((tok === "audio" && n >= -1 && n <= 100) || (tok === "speed" && n >= -100 && n <= 100) || (tok === "text" && n >= -1 && n <= 1)) {
            this.doSet(tok, v, err);
          } else {
            err.SetCurrentErrorCode("405");
          }
        } else {
          this.doSet(tok, v, err);
        }
      }
    } else {
      err.recNotImplementedError(req);
    }
    req.done();
  }
}

export class CMIObjectiveData extends CMICategory {
  id = new Element("", "checkIdentifier", "NULL", true, true, false);
  score = new CMIScore();
  status = new Element("", "checkVocabulary", "Status", true, true, false);
  private initialized = false;
  constructor() {
    super(true);
  }
  protected publicFields(): Record<string, FieldValue> {
    return { id: this.id, score: this.score, status: this.status };
  }
  isInitialized(): boolean {
    return this.initialized;
  }
  getChildren(): string {
    return "id,status,score";
  }
  performGet(req: CMIRequest, err: DMErrorManager): string {
    let out = "";
    if (req.getTotalNumTokens() >= 3) {
      const tok = req.getNextToken();
      if (req.hasMoreTokensToProcess()) out = this.processSubcategory(req, tok, err);
      else out = req.isAChildrenRequest() ? this.getChildren() : this.determineElementValue(tok, err);
    } else {
      err.recNotImplementedError(req);
    }
    req.done();
    return out;
  }
  performSet(req: CMIRequest, err: DMErrorManager): void {
    if (req.getTotalNumTokens() >= 3) {
      const tok = req.getNextToken();
      if (req.hasMoreTokensToProcess()) {
        this.processSubcategory(req, tok, err);
      } else {
        const v = req.getValue();
        if (req.isAKeywordRequest()) {
          err.recKeyWordError(tok);
        } else {
          this.doSet(tok, v, err);
          this.initialized = true;
        }
      }
    } else {
      err.recNotImplementedError(req);
    }
    req.done();
  }
  private processSubcategory(req: CMIRequest, tok: string, err: DMErrorManager): string {
    let out = "";
    try {
      this.getField(tok);
      if (req.isForASetRequest()) {
        if (req.isAKeywordRequest()) err.recKeyWordError(req.getElement());
        else this.score.performSet(req, err);
      } else if (tok === "score") {
        out = this.score.performGet(req, err);
      } else if (req.isAKeywordRequest()) {
        err.recGetKeyWordError(req.getElement());
      } else {
        err.recNotImplementedError(req);
      }
    } catch (e) {
      if (isJava(e, "NoSuchFieldException")) err.SetCurrentErrorCode("401");
      else throw e;
    }
    return out;
  }
}

export class CMIObjectives extends CMICategory {
  objectives = new JavaVector<CMIObjectiveData>();
  constructor() {
    super(true);
  }
  protected publicFields(): Record<string, FieldValue> {
    return { objectives: this.objectives };
  }
  getChildren(): string {
    return "id,score,status";
  }
  performGet(req: CMIRequest, err: DMErrorManager): string {
    let out = "";
    if (req.getTotalNumTokens() >= 3) {
      const tok = req.getNextToken();
      if (req.hasMoreTokensToProcess()) {
        const n = intOrNull(tok);
        if (n === null) {
          err.SetCurrentErrorCode("401");
        } else {
          try {
            out = this.objectives.elementAt(n).performGet(req, err);
          } catch (e) {
            if (isJava(e, "ArrayIndexOutOfBoundsException")) err.SetCurrentErrorCode("201");
            else throw e;
          }
        }
      } else if (req.isAChildrenRequest()) {
        out = this.getChildren();
      } else if (req.isACountRequest()) {
        out = String(this.objectives.size());
      } else {
        err.recNotImplementedError(req);
      }
    } else {
      err.SetCurrentErrorCode("401");
    }
    req.done();
    return out;
  }
  /**
   * Index == _count appends a new objective (error code from its performSet); index > _count is
   * 201. A negative index also lands in the append branch, where Vector.add(-1) throws
   * ArrayIndexOutOfBoundsException out of the catch block (swallowed by SCODataManager).
   * Verified against the bytecode (offsets 195-241); CFR 0.152 wrongly shows 201 always set.
   */
  performSet(req: CMIRequest, err: DMErrorManager): void {
    let n = -1;
    const tok = req.getNextToken();
    try {
      n = parseJavaInt(tok);
      const d = this.objectives.elementAt(n);
      d.performSet(req, err);
      this.objectives.set(n, d);
    } catch (e) {
      if (isJava(e, "NumberFormatException")) {
        if (req.isAKeywordRequest()) err.recKeyWordError(tok);
        else err.recNotImplementedError(req);
      } else if (isJava(e, "ArrayIndexOutOfBoundsException")) {
        if (n <= this.objectives.size()) {
          const d = new CMIObjectiveData();
          d.performSet(req, err);
          this.objectives.add(n, d);
        } else {
          err.SetCurrentErrorCode("201");
        }
      } else {
        throw e;
      }
    }
    req.done();
  }
}

export class CMIResponse extends CMICategory {
  pattern = new Element("", "checkFeedback", "NULL", true, false, false);
  constructor() {
    super(true);
  }
  protected publicFields(): Record<string, FieldValue> {
    return { pattern: this.pattern };
  }
  performGet(_req: CMIRequest, _err: DMErrorManager): string {
    // The original class has no performGet; it is never dispatched to.
    throw new Error("CMIResponse.performGet does not exist in the reference implementation");
  }
  performSet(req: CMIRequest, err: DMErrorManager): void {
    const tok = req.getNextToken();
    if (req.hasMoreTokensToProcess()) err.recNotImplementedError(req);
    else if (!req.isAKeywordRequest()) this.doSet(tok, req.getValue(), err);
    else err.recKeyWordError(tok);
  }
}

export class CMIInteractionData extends CMICategory {
  id = new Element("", "checkIdentifier", "NULL", true, false, false);
  objectives = new JavaVector<Element>();
  time = new Element("", "checkTime", "NULL", true, false, false);
  type = new Element("", "checkVocabulary", "Interaction", true, false, false);
  correct_responses = new JavaVector<CMIResponse>();
  weighting = new Element("", "checkDecimal", "NULL", true, false, false);
  student_response = new Element("", "checkFeedback", "NULL", true, false, false);
  result = new Element("", "checkVocabulary", "Result", true, false, false);
  latency = new Element("", "checkTimespan", "NULL", true, false, false);
  private initialized = false;
  constructor() {
    super(true);
  }
  protected publicFields(): Record<string, FieldValue> {
    return {
      id: this.id,
      objectives: this.objectives,
      time: this.time,
      type: this.type,
      correct_responses: this.correct_responses,
      weighting: this.weighting,
      student_response: this.student_response,
      result: this.result,
      latency: this.latency,
    };
  }
  isInitialized(): boolean {
    return this.initialized;
  }
  performGet(_req: CMIRequest, _err: DMErrorManager): string {
    throw new Error("CMIInteractionData.performGet does not exist in the reference implementation");
  }
  performSet(req: CMIRequest, err: DMErrorManager): void {
    let tok = req.getNextToken();
    if (req.hasMoreTokensToProcess()) {
      if (tok === "objectives") {
        tok = req.getNextToken();
        this.performSetForObjID(tok, req, err);
      } else if (tok === "correct_responses") {
        tok = req.getNextToken();
        this.performSetForResponse(tok, req, err);
      } else {
        err.recNotImplementedError(req);
      }
    } else if (req.isAKeywordRequest()) {
      err.recKeyWordError(req.getElement());
    } else {
      this.doSet(tok, req.getValue(), err);
      this.initialized = true;
    }
  }
  private performSetForObjID(tok: string, req: CMIRequest, err: DMErrorManager): void {
    const n = this.getArrayIndex(tok, err);
    const v = req.getValue();
    try {
      const el = this.objectives.elementAt(n);
      if (this.validateType(el, v, err)) {
        el.setValue(v);
        this.objectives.set(n, el);
      } else {
        err.SetCurrentErrorCode("405");
      }
    } catch (e) {
      // Bytecode offsets 284-489: append when n <= size, 201 only when n > size.
      if (!isJava(e, "ArrayIndexOutOfBoundsException")) throw e;
      if (n <= this.objectives.size()) {
        const el = new Element(req.getValue(), "checkIdentifier", "NULL", true, false, false);
        if (this.validateType(el, req.getValue(), err)) this.objectives.add(n, el);
        else err.SetCurrentErrorCode("405");
      } else {
        err.SetCurrentErrorCode("201");
      }
    }
  }
  private performSetForResponse(tok: string, req: CMIRequest, err: DMErrorManager): void {
    const n = this.getArrayIndex(tok, err);
    try {
      const r = this.correct_responses.elementAt(n);
      r.performSet(req, err);
      this.correct_responses.set(n, r);
    } catch (e) {
      // Bytecode offsets 195-327: append when n <= size, 201 only when n > size.
      if (!isJava(e, "ArrayIndexOutOfBoundsException")) throw e;
      if (n <= this.correct_responses.size()) {
        const r = new CMIResponse();
        r.performSet(req, err);
        this.correct_responses.add(n, r);
      } else {
        err.SetCurrentErrorCode("201");
      }
    }
  }
  private getArrayIndex(tok: string, err: DMErrorManager): number {
    const n = intOrNull(tok);
    if (n === null) {
      err.SetCurrentErrorCode("401");
      return -1;
    }
    return n;
  }
  getCount(req: CMIRequest, err: DMErrorManager): string {
    const tok = req.getNextToken();
    if (tok === "objectives") return String(this.objectives.size());
    if (tok === "correct_responses") return String(this.correct_responses.size());
    err.SetCurrentErrorCode("404");
    return "";
  }
}

export class CMIInteractions extends CMICategory {
  interactions = new JavaVector<CMIInteractionData>();
  constructor() {
    super(false);
  }
  protected publicFields(): Record<string, FieldValue> {
    return { interactions: this.interactions };
  }
  getChildren(): string {
    return "id,objectives,time,type,correct_responses,weighting,student_response,result,latency";
  }
  performSet(req: CMIRequest, err: DMErrorManager): void {
    const tok = req.getNextToken();
    if (req.isAKeywordRequest()) {
      err.recKeyWordError(tok);
    } else {
      let n = -1;
      try {
        n = parseJavaInt(tok);
        const d = this.interactions.elementAt(n);
        d.performSet(req, err);
        this.interactions.set(n, d);
      } catch (e) {
        if (isJava(e, "NumberFormatException")) {
          err.recNotImplementedError(req);
        } else if (isJava(e, "ArrayIndexOutOfBoundsException")) {
          // Bytecode offsets 178-242: append when n <= size, 201 only when n > size.
          if (n <= this.interactions.size()) {
            const d = new CMIInteractionData();
            d.performSet(req, err);
            this.interactions.add(n, d);
          } else {
            err.SetCurrentErrorCode("201");
          }
        } else {
          throw e;
        }
      }
    }
    req.done();
  }
  /** Interactions are write-only: only _children and the _count keywords are readable. */
  performGet(req: CMIRequest, err: DMErrorManager): string {
    let out = "";
    const n = req.getTotalNumTokens();
    if (n === 3 && req.isAChildrenRequest()) {
      out = this.getChildren();
    } else if (req.isACountRequest()) {
      if (n === 3) {
        out = String(this.interactions.size());
      } else {
        const tok = req.getNextToken();
        try {
          const idx = parseJavaInt(tok);
          const d = this.interactions.elementAt(idx);
          if (d.isInitialized()) {
            out = d.getCount(req, err);
          } else {
            const t3 = req.getNextToken();
            if (t3 === "objectives" || t3 === "correct_responses") out = "0";
            else err.recGetKeyWordError(req.getElement());
          }
        } catch (e) {
          if (isJava(e, "NumberFormatException")) {
            err.recNotImplementedError(req);
          } else if (isJava(e, "ArrayIndexOutOfBoundsException")) {
            const t4 = req.getNextToken();
            if (n === 5 && (t4 === "objectives" || t4 === "correct_responses")) {
              out = "0";
            } else {
              err.recGetKeyWordError(req.getElement());
              out = "";
            }
          } else {
            throw e;
          }
        }
      }
    } else {
      err.SetCurrentErrorCode("404");
    }
    req.done();
    return out;
  }
}
